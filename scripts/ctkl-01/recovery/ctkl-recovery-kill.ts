// CTKL-01 Task 6 Outcome Correction, stream A — AUTOMATIC RECOVERY UNDER REAL PROCESS DEATH (operator-only; never a CI step;
// never imported by production code). No provider, no key, no network: the loopback disposable database only
// (127.0.0.1:55561/oca_*; never :55492). Synthetic people and words only.
//
//   TS_NODE_TRANSPILE_ONLY=true node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json \
//        scripts/ctkl-01/recovery/ctkl-recovery-kill.ts --step=suite --db=<oca_ db> --out=<dir> [--cases=K1,K2,...]
//
// WHAT IS REAL. Every delivery is a SEPARATE OS PROCESS (a child of the suite) that composes the production application
// services exactly as stream M's memory proof does (scripts/ctkl-01/memory/ctkl-memory-e2e.ts): the foreground
// ConversationOrchestratorService writes the turn and its ConversationTurnCompleted outbox row; each child hands that
// envelope to the production PostResponseIntelligenceDispatcherService.dispatch() - what the Redis consumer hands it on a
// delivery, and what XAUTOCLAIM hands ANOTHER instance after the holder died - over the production PostgREST clients on the
// in-process PostgREST stand-in (one committed transaction per request). An instance death is a real SIGKILL of that child
// (TerminateProcess on Windows) while its provider request is in flight or right after a database write committed.
// WHAT STANDS IN (declared): the four models (Personal Understanding capture, Intent, Association; the Candidate generator is
// never reached: no reflective intent) - each records every request it receives in <out>/<case>/requests.log BEFORE it
// answers or hangs, so a request a killed instance emitted is counted; Redis (the envelope is handed to dispatch()
// directly); the live semantic analysis (the A2 fixture establishFinalSemanticChain); one seeded Topic Reading (so the
// Association model is asked).
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator, userToken } from '../memory/postgrest-emulator';
import { ConversationOrchestratorService } from '../../../apps/api/src/conversation/conversation-orchestrator.service';
import { ConversationRepository } from '../../../apps/api/src/conversation/conversation.repository';
import { ContextBuilderService } from '../../../apps/api/src/conversation/context-builder.service';
import { SafetyResponseGateService } from '../../../apps/api/src/conversation/safety-response-gate.service';
import { BehavioralResponsePolicyService } from '../../../apps/api/src/conversation/behavioral-response-policy.service';
import { SupabaseDataApiService } from '../../../apps/api/src/conversation/supabase-data-api.service';
import { SupabaseServiceRoleApiService } from '../../../apps/api/src/conversation/supabase-service-role-api.service';
import { BoundedForegroundIntelligenceGathererService } from '../../../apps/api/src/intelligence-runtime/bounded-foreground-intelligence-gatherer.service';
import { IntegratedContextBudgetAssemblerService } from '../../../apps/api/src/intelligence-runtime/integrated-context-budget-assembler.service';
import { QuestionForegroundSelectionService } from '../../../apps/api/src/question/question-foreground-selection.service';
import { MemoryRetrieverService } from '../../../apps/api/src/memory/memory-retriever.service';
import { MemoryRuntimeService } from '../../../apps/api/src/memory/memory-runtime.service';
import { MemoryRepository } from '../../../apps/api/src/memory/memory.repository';
import { MemoryRetrievalIndexRepository } from '../../../apps/api/src/memory/memory-retrieval-index.repository';
import { MemoryDataApiService } from '../../../apps/api/src/memory/memory-data-api.service';
import { EvidenceService } from '../../../apps/api/src/memory/evidence.service';
import { MemoryWriteEvaluatorService } from '../../../apps/api/src/memory/memory-write-evaluator.service';
import { MemoryControlRepository } from '../../../apps/api/src/memory/memory-control.repository';
import { MemoryControlService } from '../../../apps/api/src/memory/memory-control.service';
import { HimTurnContextSelectionService } from '../../../apps/api/src/human-model/him-turn-context-selection.service';
import { HimIntelligenceSnapshotService } from '../../../apps/api/src/human-model/him-intelligence-snapshot.service';
import { HimReasoningConsumptionService } from '../../../apps/api/src/human-model/him-reasoning-consumption.service';
import { HimFastDeepConsumptionService } from '../../../apps/api/src/human-model/him-fast-deep-consumption.service';
import { HimInteractionAdaptationService } from '../../../apps/api/src/human-model/him-interaction-adaptation.service';
import { HimContextualCurrentIntelligenceService } from '../../../apps/api/src/human-model/him-contextual-current-intelligence.service';
import { HimSessionReflectionConsumptionService } from '../../../apps/api/src/human-model/him-session-reflection-consumption.service';
import { HimSituationStressConsumptionService } from '../../../apps/api/src/human-model/him-situation-stress-consumption.service';
import { HimSituationStressRepository } from '../../../apps/api/src/human-model/him-situation-stress.repository';
import { HimDecisionAttentionConsumptionService } from '../../../apps/api/src/human-model/him-decision-attention-consumption.service';
import { HimDecisionAttentionRepository } from '../../../apps/api/src/human-model/him-decision-attention.repository';
import { HimGoalMotivationConsumptionService } from '../../../apps/api/src/human-model/him-goal-motivation-consumption.service';
import { HimGoalMotivationRepository } from '../../../apps/api/src/human-model/him-goal-motivation.repository';
import { HimRelationshipCommunicationConsumptionService } from '../../../apps/api/src/human-model/him-relationship-communication-consumption.service';
import { HimRelationshipCommunicationRepository } from '../../../apps/api/src/human-model/him-relationship-communication.repository';
import { HimCrossContextForegroundAggregationService } from '../../../apps/api/src/human-model/him-cross-context-foreground-aggregation.service';
import { HimCrossContextForegroundRepository } from '../../../apps/api/src/human-model/him-cross-context-foreground.repository';
import { HimBrainContextService } from '../../../apps/api/src/human-model/him-brain-context.service';
import { HimBrainContextRepository } from '../../../apps/api/src/human-model/him-brain-context.repository';
import { HimRepository } from '../../../apps/api/src/human-model/him.repository';
import { HypothesisService } from '../../../apps/api/src/hypothesis/hypothesis.service';
import { HypothesisRepository } from '../../../apps/api/src/hypothesis/hypothesis.repository';
import { HypothesisServiceRoleApiService } from '../../../apps/api/src/hypothesis/hypothesis-service-role-api.service';
import { HypothesisUserSignalRepository } from '../../../apps/api/src/hypothesis/hypothesis-user-signal.repository';
import { ConfidenceRepository } from '../../../apps/api/src/hypothesis/confidence.repository';
import { HypothesisReasoningContextService } from '../../../apps/api/src/hypothesis/hypothesis-reasoning-context.service';
import { HypothesisGenerationIntentAuthorityService } from '../../../apps/api/src/hypothesis/hypothesis-generation-intent-authority.service';
import { HypothesisGenerationIntentExtractionService } from '../../../apps/api/src/hypothesis/hypothesis-generation-intent-extraction.service';
import { HypothesisGenerationRequestAssemblerService } from '../../../apps/api/src/hypothesis/hypothesis-generation-request-assembler.service';
import { HypothesisEvidenceAssociationAuthorityService } from '../../../apps/api/src/hypothesis/hypothesis-evidence-association-authority.service';
import { HypothesisEvidenceAssociationProviderError } from '../../../apps/api/src/hypothesis/hypothesis-evidence-association-provider.types';
import { HypothesisIntentExtractionProviderError } from '../../../apps/api/src/hypothesis/hypothesis-intent-extraction-provider.types';
import { RecommendationGroundingService } from '../../../apps/api/src/recommendation/recommendation-grounding.service';
import { InteractionPreferencesRepository } from '../../../apps/api/src/interaction-preferences/interaction-preferences.repository';
import { InteractionPreferencesService } from '../../../apps/api/src/interaction-preferences/interaction-preferences.service';
import { CorrelationService } from '../../../apps/api/src/observability/correlation.service';
import { TelemetryService } from '../../../apps/api/src/observability/telemetry.service';
import { BackgroundIntelligenceAuthorityService } from '../../../apps/api/src/background-intelligence/background-intelligence-authority.service';
import { BackgroundIntelligenceContextFactory } from '../../../apps/api/src/background-intelligence/background-intelligence-context.factory';
import { BackgroundIntelligenceDataApiService } from '../../../apps/api/src/background-intelligence/background-intelligence-data-api.service';
import { BackgroundIntelligenceEnrichmentService } from '../../../apps/api/src/background-intelligence/background-intelligence-enrichment.service';
import { PersonalUnderstandingCaptureService } from '../../../apps/api/src/personal-understanding/personal-understanding-capture.service';
import { PersonalUnderstandingCaptureProviderError, type PersonalUnderstandingCaptureOutputV3, type PersonalUnderstandingCaptureRequestV3 } from '../../../apps/api/src/personal-understanding/personal-understanding.types';
import { ModelAssistedHypothesisAssociationService } from '../../../apps/api/src/post-response-intelligence/model-assisted-hypothesis-association.service';
import { PostResponseIntelligenceDispatcherService } from '../../../apps/api/src/post-response-intelligence/post-response-intelligence-dispatcher.service';
import { PostResponseIntelligenceRepository } from '../../../apps/api/src/post-response-intelligence/post-response-intelligence.repository';
import { PostResponseProviderBudgetService } from '../../../apps/api/src/post-response-intelligence/post-response-provider-budget.service';
import type { ModelRouter, ModelRouterRequest, ModelRouterResult } from '../../../apps/api/src/model-router/model-router.types';
import { memoryIndexTerms } from '../../../apps/api/src/memory/memory-retrieval-terms';
import { establishFinalSemanticChain } from '../../../apps/api/scripts/a2-e2e-smoke/final-semantic-chain-fixture';
import type { SmokeDbSession } from '../../../apps/api/scripts/a2-e2e-smoke/smoke-db';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.*)$/u.exec(a); if (!m) throw new Error(`unknown argument ${a}`); return [m[1], m[2]]; }));
const STEP = args.step as 'suite' | 'child';
const DB = args.db; const OUT = args.out;
if (!['suite', 'child'].includes(STEP)) throw new Error('--step=suite|child');
if (!DB || !/^oca_[a-z0-9_]+$/u.test(DB)) throw new Error('--db must be an oca_ database');
if (!OUT) throw new Error('--out=<dir> is required');
const REPO = resolve(__dirname, '..', '..', '..');
const URL_OF = (db: string) => `postgres://postgres:postgres@127.0.0.1:55561/${db}`;

// ================================================================================================ the composition (M's)
class FixedRouter implements ModelRouter {
  async generate(request: ModelRouterRequest): Promise<ModelRouterResult> {
    return { content: 'Okay, I hear you.', routingMetadata: { path: request.path }, usage: { inputTokens: null, outputTokens: null } };
  }
}
const refuse = (name: string) => new Proxy({}, { get() { throw new Error(`OCA_OUTSIDE_PATH: ${name}`); } }) as never;
type ModelEffect = 'UNDERSTANDING_CAPTURE_PROVIDER' | 'INTENT_PROVIDER' | 'ASSOCIATION_PROVIDER';
/** How a child's model behaves: answer, hang (the parent kills it), stall then answer, or a typed failure. */
interface Behaviour { hang?: string; stallMs?: number; fail?: string; requestsLog?: string; caseId?: string }

function compose(emu: PostgrestEmulator, behaviour: Behaviour = {}) {
  const correlation = new CorrelationService();
  const telemetry = new TelemetryService(correlation);
  const dataApi = new SupabaseDataApiService();
  const memoryDataApi = new MemoryDataApiService();
  const serviceApi = new SupabaseServiceRoleApiService();
  const conversation = new ConversationRepository(dataApi, serviceApi, correlation);
  const memoryRuntime = new MemoryRuntimeService(new MemoryRepository(memoryDataApi), new MemoryRetrievalIndexRepository(memoryDataApi));
  const retriever = new MemoryRetrieverService(memoryRuntime);
  const evidence = new EvidenceService(memoryRuntime);
  const him = new HimRepository(memoryDataApi);
  const hypotheses = new HypothesisService(new HypothesisRepository(memoryDataApi, new HypothesisServiceRoleApiService()), evidence);
  const reasoning = new HypothesisReasoningContextService(hypotheses, evidence, new ConfidenceRepository(memoryDataApi), new HypothesisUserSignalRepository(memoryDataApi));
  const orchestrator = new ConversationOrchestratorService(
    conversation, new ContextBuilderService(conversation), new SafetyResponseGateService(), new BehavioralResponsePolicyService(),
    new HimTurnContextSelectionService(), new HimIntelligenceSnapshotService(him), new HimReasoningConsumptionService(),
    new HimFastDeepConsumptionService(), new HimInteractionAdaptationService(), new HimContextualCurrentIntelligenceService(him), new HimSessionReflectionConsumptionService(),
    new HimCrossContextForegroundAggregationService(new HimCrossContextForegroundRepository(memoryDataApi),
      new HimSituationStressConsumptionService(new HimSituationStressRepository(memoryDataApi)), new HimDecisionAttentionConsumptionService(new HimDecisionAttentionRepository(memoryDataApi)),
      new HimGoalMotivationConsumptionService(new HimGoalMotivationRepository(memoryDataApi)), new HimRelationshipCommunicationConsumptionService(new HimRelationshipCommunicationRepository(memoryDataApi))),
    new HimBrainContextService(new HimBrainContextRepository(memoryDataApi)),
    new BoundedForegroundIntelligenceGathererService(retriever, reasoning, correlation, telemetry),
    new QuestionForegroundSelectionService(serviceApi, correlation, telemetry),
    new IntegratedContextBudgetAssemblerService(telemetry), new RecommendationGroundingService(), new FixedRouter(), correlation, telemetry,
    new MemoryControlService(new MemoryControlRepository(memoryDataApi), new MemoryWriteEvaluatorService()),
    new InteractionPreferencesService(new InteractionPreferencesRepository(dataApi)),
  );
  // The model stand-ins: each request is logged (durably, before anything else) and then answered / hung / stalled / failed.
  const model = async <T>(effect: ModelEffect, answer: () => T, typedFailure?: () => Error): Promise<T> => {
    if (behaviour.requestsLog) appendFileSync(behaviour.requestsLog, `${behaviour.caseId} ${effect} ${process.pid}\n`);
    if (behaviour.fail === effect && typedFailure) throw typedFailure();
    if (behaviour.hang === effect) {
      console.log(`OCA_HUNG ${effect}`);
      if (behaviour.stallMs) await new Promise((r) => setTimeout(r, behaviour.stallMs));
      else await new Promise(() => undefined);
    }
    return answer();
  };
  const capture = { async captureV3(_request: PersonalUnderstandingCaptureRequestV3): Promise<PersonalUnderstandingCaptureOutputV3> {
    return model('UNDERSTANDING_CAPTURE_PROVIDER', () => ({ facts: [], memories: [], context: [], commands: [] }) as PersonalUnderstandingCaptureOutputV3,
      () => new PersonalUnderstandingCaptureProviderError(behaviour.fail === 'UNDERSTANDING_CAPTURE_PROVIDER' && process.env.OCA_FAIL_CODE ? process.env.OCA_FAIL_CODE as never : 'TIMEOUT'));
  } };
  const intent = { async extract() { return model('INTENT_PROVIDER', () => ({ reflectiveIntent: false as const }), () => new HypothesisIntentExtractionProviderError((process.env.OCA_FAIL_CODE || 'TIMEOUT') as never)); } };
  const associationProvider = { async propose() { return model('ASSOCIATION_PROVIDER', () => [], () => new HypothesisEvidenceAssociationProviderError((process.env.OCA_FAIL_CODE || 'TIMEOUT') as never)); } };
  const candidate = { async generate() { throw new Error('OCA: the candidate generator is never reached (no reflective intent)'); } };
  const bgData = new BackgroundIntelligenceDataApiService();
  const authority = new BackgroundIntelligenceAuthorityService(new BackgroundIntelligenceContextFactory(), bgData);
  const enrichment = new BackgroundIntelligenceEnrichmentService(bgData, new MemoryWriteEvaluatorService(), new HimReasoningConsumptionService());
  const dispatcher = new PostResponseIntelligenceDispatcherService(
    new PostResponseIntelligenceRepository(), authority, enrichment,
    new HypothesisGenerationIntentExtractionService(intent as never, new HypothesisGenerationIntentAuthorityService()),
    new HypothesisGenerationRequestAssemblerService(), candidate as never,
    new ModelAssistedHypothesisAssociationService(enrichment, new HypothesisEvidenceAssociationAuthorityService(refuse('EvidenceService'), refuse('HypothesisService')), authority, associationProvider as never),
    new PostResponseProviderBudgetService(), telemetry,
    new PersonalUnderstandingCaptureService(enrichment, capture as never, telemetry),
  );
  return { emu, correlation, conversation, orchestrator, dispatcher };
}
type World = ReturnType<typeof compose>;

/** The Memory writer as a hang point: before its request (nothing committed) or right after it committed. */
function hookMemoryWriter(behaviour: Behaviour): void {
  if (!behaviour.hang?.startsWith('MEMORY_WRITE')) return;
  const after = behaviour.hang === 'MEMORY_WRITE:after';
  const inner = globalThis.fetch;
  globalThis.fetch = (async (input: unknown, init?: Json) => {
    const url = String(input);
    if (!/\/rpc\/background_record_memory_v\d+$/u.test(url)) return inner(input as never, init);
    if (behaviour.requestsLog) appendFileSync(behaviour.requestsLog, `${behaviour.caseId} MEMORY_WRITER ${process.pid}\n`);
    if (!after) { console.log('OCA_HUNG MEMORY_WRITE before'); await new Promise(() => undefined); }
    const answer = await inner(input as never, init);
    console.log('OCA_HUNG MEMORY_WRITE after-commit');
    await new Promise(() => undefined);
    return answer;
  }) as typeof fetch;
}

const smokeDb = (emu: PostgrestEmulator): SmokeDbSession => ({
  observer: (sql: string, values: unknown[] = []) => emu.owner(sql, values).then(transport),
  asRole: (_role: string, sql: string, values: unknown[] = []) => emu.asService(sql, values).then(transport),
}) as unknown as SmokeDbSession;
const transport = (rows: Json[]) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v])));

// ================================================================================================ fixtures (foreground)
const WRITE_TEXT = 'I decided to train every morning even though I keep skipping my sessions';
async function writeTurn(w: World, user: string, session: string, text: string, establish = true): Promise<{ turn: string; envelope: string }> {
  const token = userToken(user);
  const created = await w.conversation.createTurn(token, { id: randomUUID(), sessionId: session, userId: user, content: text });
  if (!created) throw new Error('createTurn returned nothing');
  const result = await w.correlation.runRequest(() => w.orchestrator.orchestrate(token, user, created));
  if (!result.assistantTurn) throw new Error(`the turn did not complete; emulator errors: ${w.emu.errors.slice(-3).join(' | ')}`);
  if (establish) await establishFinalSemanticChain(smokeDb(w.emu), { sessionId: session, userId: user, userTurnId: created.id, userText: text, assistantTurnId: result.assistantTurn.id, assistantText: result.assistantTurn.content });
  const [row] = await w.emu.owner(`SELECT event_id, event_type, event_version, occurred_at, producer, subject_user_id, subject_session_id, subject_turn_id, correlation_id,
    causation_id, classification, schema_ref, payload, contains_content, retention_class FROM public.runtime_event_outbox WHERE event_type = 'ConversationTurnCompleted' AND subject_turn_id = $1`, [created.id]);
  if (!row) throw new Error('no ConversationTurnCompleted outbox row');
  return { turn: created.id, envelope: JSON.stringify({ ...row, occurred_at: new Date(row.occurred_at).toISOString() }) };
}
async function seedPerson(w: World): Promise<{ user: string; session: string }> {
  const user = randomUUID();
  await w.emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  const session = randomUUID();
  const s = await w.conversation.createSession(userToken(user), session);
  if (!s || s.id !== session) throw new Error('createSession failed');
  const reading = randomUUID();
  const statement = 'Morning training keeps slipping because evenings run late.';
  await w.emu.owner(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
    VALUES ($1, $2, $3, 'INTERPRETIVE', 'GENERAL', $4, 'SYSTEM_GENERATED', 'ACTIVE', 1, '{}', '{}', '{}')`, [reading, user, statement, `CONVERSATION_SESSION:${session}`]);
  for (const term of memoryIndexTerms(statement, [])) await w.emu.owner('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [reading, user, term]);
  return { user, session };
}

// ================================================================================================ one delivery = one process
async function child(): Promise<void> {
  const behaviour: Behaviour = { hang: args.hang || undefined, stallMs: args['stall-ms'] ? Number(args['stall-ms']) : undefined, fail: args.fail || undefined,
    requestsLog: join(OUT, 'requests.log'), caseId: args.case };
  const emu = new PostgrestEmulator(URL_OF(DB), { prefixes: ['oca_'] });
  emu.install();
  hookMemoryWriter(behaviour);
  const w = compose(emu, behaviour);
  const envelope = readFileSync(join(OUT, 'envelope.json'), 'utf8');
  let terminal: boolean | string;
  try { terminal = await w.dispatcher.dispatch(envelope); } catch (error) { terminal = `THREW ${String((error as Error)?.message ?? error).slice(0, 120)}`; }
  console.log(`OCA_DELIVERY ${JSON.stringify({ terminal, errors: emu.errors.slice(-4) })}`);
  await emu.close();
}

// ================================================================================================ the suite
interface Step { hang?: string; kill?: boolean; stallMs?: number; fail?: string; failCode?: string; concurrentWith?: number }
interface Case { id: string; title: string; steps: Step[]; between?: (w: World, ctx: CaseCtx, stepIndex: number) => Promise<void>; check: (r: CaseResult) => string[] }
interface CaseCtx { user: string; session: string; turn: string; out: string }
interface CaseResult {
  execution: { state: string; outcome: string | null; stage: string; attempt_count: number };
  effects: Record<string, { state: string; code: string | null; reference: string | null; claim: number | null; from: number | null; disposition: string | null }>;
  requests: Record<string, number>; memories: Array<{ status: string }>; redrives: Array<{ origin: string; effect: string; honoured: number | null }>;
  deliveries: string[];
}
const K = (n: number) => Array.from({ length: n }, () => ({}) as Step);
const kill = (hang: string): Step => ({ hang, kill: true });
const count = (r: CaseResult, effect: string) => r.requests[effect] ?? 0;
const completed = (r: CaseResult, expect: string[]) => {
  const f: string[] = [];
  // The chain's normal end on this path: no reflective intent ends it SKIPPED / INTENT_NOT_AUTHORIZED at INTENT (0022's own
  // terminal for "nothing to generate"), after every effect before it completed.
  const normal = (r.execution.state === 'COMPLETED' && r.execution.outcome === 'COMPLETED')
    || (r.execution.state === 'SKIPPED' && r.execution.outcome === 'INTENT_NOT_AUTHORIZED' && r.execution.stage === 'INTENT');
  if (!normal) f.push(`execution ${r.execution.state}/${r.execution.outcome}/${r.execution.stage} at attempt ${r.execution.attempt_count} (expected the chain's normal end)`);
  for (const e of expect) if (r.effects[e]?.state !== 'COMPLETED') f.push(`${e} ${r.effects[e]?.state ?? 'absent'} (expected COMPLETED)`);
  return f;
};
const CASES: Case[] = [
  { id: 'K0', title: 'no fault: one delivery completes every effect, one request per model', steps: K(1),
    check: (r) => [...completed(r, ['MEMORY_WRITE', 'UNDERSTANDING_CAPTURE_PROVIDER', 'INTENT_PROVIDER']),
      ...(count(r, 'INTENT_PROVIDER') === 1 && count(r, 'UNDERSTANDING_CAPTURE_PROVIDER') === 1 ? [] : ['one request per model'])] },
  { id: 'K1', title: 'INTENT: the instance dies once during the request; the next instance recovers it once', steps: [kill('INTENT_PROVIDER'), {}],
    check: (r) => [...completed(r, ['INTENT_PROVIDER']), ...(count(r, 'INTENT_PROVIDER') === 2 ? [] : [`INTENT requests ${count(r, 'INTENT_PROVIDER')} (expected 2)`])] },
  { id: 'K2', title: 'INTENT: two consecutive instances die during the request (the recovery itself is interrupted)', steps: [kill('INTENT_PROVIDER'), kill('INTENT_PROVIDER'), {}],
    check: (r) => [...completed(r, ['INTENT_PROVIDER']), ...(count(r, 'INTENT_PROVIDER') === 3 ? [] : [`INTENT requests ${count(r, 'INTENT_PROVIDER')} (expected 3)`]),
      ...(r.redrives.filter((d) => d.origin === 'AUTOMATIC').length === 1 ? [] : [`automatic re-drives ${JSON.stringify(r.redrives)} (expected 1)`])] },
  { id: 'K3', title: 'UNDERSTANDING: two consecutive instances die during the capture request', steps: [kill('UNDERSTANDING_CAPTURE_PROVIDER'), kill('UNDERSTANDING_CAPTURE_PROVIDER'), {}],
    check: (r) => [...completed(r, ['UNDERSTANDING_CAPTURE_PROVIDER', 'INTENT_PROVIDER']), ...(count(r, 'UNDERSTANDING_CAPTURE_PROVIDER') === 3 ? [] : [`capture requests ${count(r, 'UNDERSTANDING_CAPTURE_PROVIDER')} (expected 3)`])] },
  { id: 'K4', title: 'ASSOCIATION: two consecutive instances die during the association request', steps: [kill('ASSOCIATION_PROVIDER'), kill('ASSOCIATION_PROVIDER'), {}],
    check: (r) => [...completed(r, ['ASSOCIATION_PROVIDER', 'INTENT_PROVIDER']), ...(count(r, 'ASSOCIATION_PROVIDER') === 3 ? [] : [`association requests ${count(r, 'ASSOCIATION_PROVIDER')} (expected 3)`])] },
  { id: 'K5', title: 'MEMORY_WRITE: two consecutive instances die before the write committed', steps: [kill('MEMORY_WRITE:before'), kill('MEMORY_WRITE:before'), {}],
    check: (r) => [...completed(r, ['MEMORY_WRITE', 'INTENT_PROVIDER']), ...(r.memories.length === 1 && r.memories[0].status === 'ACTIVE' ? [] : [`memories ${JSON.stringify(r.memories)} (expected one ACTIVE)`]),
      ...(r.effects.MEMORY_WRITE?.code === 'FRESH_EVIDENCE_CREATED' ? [] : ['MEMORY_WRITE fresh evidence'])] },
  { id: 'K6', title: 'MEMORY_WRITE: the instance dies right after the write committed; the person FORGETS it before the recovery',
    steps: [kill('MEMORY_WRITE:after'), {}],
    between: async (w, ctx, i) => { if (i === 0) await writeTurn(w, ctx.user, ctx.session, `Forget that ${WRITE_TEXT.charAt(0).toLowerCase()}${WRITE_TEXT.slice(1)}.`, false); },
    // With no fresh Evidence the chain ends at its eligibility gate (0022's NOT_ELIGIBLE), after MEMORY_WRITE completed.
    check: (r) => [...(r.execution.state === 'SKIPPED' && r.execution.outcome === 'NOT_ELIGIBLE' ? [] : [`execution ${JSON.stringify(r.execution)} (expected SKIPPED / NOT_ELIGIBLE: nothing fresh to reason on)`]),
      ...(r.effects.MEMORY_WRITE?.state === 'COMPLETED' ? [] : ['MEMORY_WRITE completed']),
      ...(r.effects.MEMORY_WRITE?.code === 'NO_FRESH_EVIDENCE' && r.effects.MEMORY_WRITE?.reference === null ? [] : [`MEMORY_WRITE ${JSON.stringify(r.effects.MEMORY_WRITE)} (expected NO_FRESH_EVIDENCE)`]),
      ...(r.memories.every((m) => m.status !== 'ACTIVE') && r.memories.length === 1 ? [] : [`memories ${JSON.stringify(r.memories)} (the forgotten Memory must not come back)`])] },
  { id: 'K7', title: 'two instances race: A stalls in the INTENT request, B (the reclaimed delivery) recovers and completes, A wakes',
    steps: [{ hang: 'INTENT_PROVIDER', stallMs: 25_000 }, { concurrentWith: 0 }],
    check: (r) => [...completed(r, ['INTENT_PROVIDER']), ...(r.execution.attempt_count === 2 ? [] : [`attempt ${r.execution.attempt_count}`]),
      ...(count(r, 'INTENT_PROVIDER') === 2 ? [] : [`INTENT requests ${count(r, 'INTENT_PROVIDER')} (expected 2: A's stalled + B's)`]),
      ...(r.effects.INTENT_PROVIDER?.claim === 2 ? [] : ['the winner is B (attempt 2)'])] },
  { id: 'K8', title: 'INTENT: every instance dies - the bound: the delivery ceiling (0022 attempt 5) ends it, requests bounded', steps: [kill('INTENT_PROVIDER'), kill('INTENT_PROVIDER'), kill('INTENT_PROVIDER'), kill('INTENT_PROVIDER'), {}],
    check: (r) => [...(r.execution.state === 'QUARANTINED' && r.execution.outcome === 'INDETERMINATE_EFFECT' ? [] : [`execution ${JSON.stringify(r.execution)} (expected the ceiling quarantine)`]),
      ...(count(r, 'INTENT_PROVIDER') <= 4 ? [] : [`INTENT requests ${count(r, 'INTENT_PROVIDER')} > 4`]), ...(r.execution.attempt_count === 5 ? [] : ['attempt 5'])] },
  // K9 RE-ANCHORED (PO-A1, 2026-12-06: "a provider timeout or transport error is a recoverable interruption"): the capture
  // no longer settles a typed TIMEOUT (CP2 7.4 R3 amended) - it re-throws it, so 0224 recovers it once and 0230 re-drives it.
  { id: 'K9', title: 'UNDERSTANDING: a typed TIMEOUT twice (no death) - recovered (0224) and re-driven (0230) automatically', steps: [{ fail: 'UNDERSTANDING_CAPTURE_PROVIDER', failCode: 'TIMEOUT' }, { fail: 'UNDERSTANDING_CAPTURE_PROVIDER', failCode: 'TIMEOUT' }, {}],
    check: (r) => [...completed(r, ['UNDERSTANDING_CAPTURE_PROVIDER', 'INTENT_PROVIDER']), ...(count(r, 'UNDERSTANDING_CAPTURE_PROVIDER') === 3 ? [] : [`capture requests ${count(r, 'UNDERSTANDING_CAPTURE_PROVIDER')} (expected 3)`]),
      ...(r.redrives.filter((d) => d.origin === 'AUTOMATIC').length === 1 ? [] : [`automatic re-drives ${JSON.stringify(r.redrives)} (expected 1)`])] },
  { id: 'K10', title: 'ASSOCIATION: a DETERMINISTIC failure (INVALID_STRUCTURED_OUTPUT) quarantines at once; a later delivery changes nothing', steps: [{ fail: 'ASSOCIATION_PROVIDER', failCode: 'INVALID_STRUCTURED_OUTPUT' }, {}],
    check: (r) => [...(r.execution.state === 'QUARANTINED' && r.execution.stage === 'ASSOCIATION_PROVIDER' ? [] : [`execution ${JSON.stringify(r.execution)} (expected QUARANTINED at ASSOCIATION_PROVIDER)`]),
      ...(count(r, 'ASSOCIATION_PROVIDER') === 1 ? [] : [`association requests ${count(r, 'ASSOCIATION_PROVIDER')} (expected 1)`]), ...(r.redrives.length === 0 ? [] : ['no re-drive of a deterministic failure'])] },
  { id: 'K11', title: 'ASSOCIATION: a typed TIMEOUT twice (no death) - recovered automatically at the next delivery', steps: [{ fail: 'ASSOCIATION_PROVIDER', failCode: 'TIMEOUT' }, { fail: 'ASSOCIATION_PROVIDER', failCode: 'TIMEOUT' }, {}],
    check: (r) => [...completed(r, ['ASSOCIATION_PROVIDER', 'INTENT_PROVIDER']), ...(count(r, 'ASSOCIATION_PROVIDER') === 3 ? [] : [`association requests ${count(r, 'ASSOCIATION_PROVIDER')} (expected 3)`])] },  // PO-A1 for the Intent (intent contract section 21 amended): a typed UNAVAILABLE is an interruption, not a NOT_AUTHORIZED.
  { id: 'K12', title: 'INTENT: a typed UNAVAILABLE twice (no death) - recovered and re-driven automatically, never settled NOT_AUTHORIZED', steps: [{ fail: 'INTENT_PROVIDER', failCode: 'UNAVAILABLE' }, { fail: 'INTENT_PROVIDER', failCode: 'UNAVAILABLE' }, {}],
    check: (r) => [...completed(r, ['INTENT_PROVIDER']), ...(count(r, 'INTENT_PROVIDER') === 3 ? [] : [`INTENT requests ${count(r, 'INTENT_PROVIDER')} (expected 3)`]),
      ...(r.redrives.filter((d) => d.origin === 'AUTOMATIC').length === 1 ? [] : [`automatic re-drives ${JSON.stringify(r.redrives)} (expected 1)`])] },
  // The boundary PO-A1 keeps: a deterministic failure still settles at once - one request, no recovery, no re-drive.
  { id: 'K13', title: 'INTENT: a DETERMINISTIC failure (INVALID_STRUCTURED_OUTPUT) settles NOT_AUTHORIZED at once - one request, no recovery', steps: [{ fail: 'INTENT_PROVIDER', failCode: 'INVALID_STRUCTURED_OUTPUT' }, {}],
    check: (r) => [...(r.execution.state === 'SKIPPED' && r.execution.outcome === 'INTENT_NOT_AUTHORIZED' ? [] : [`execution ${JSON.stringify(r.execution)} (expected SKIPPED / INTENT_NOT_AUTHORIZED)`]),
      ...(count(r, 'INTENT_PROVIDER') === 1 ? [] : [`INTENT requests ${count(r, 'INTENT_PROVIDER')} (expected 1)`]), ...(r.redrives.length === 0 ? [] : ['no re-drive of a deterministic failure'])] },
  { id: 'K14', title: 'UNDERSTANDING: a DETERMINISTIC failure (PROVIDER_ERROR) is SETTLED by the capture contract (CP2 7.4 R3) - one request, no recovery', steps: [{ fail: 'UNDERSTANDING_CAPTURE_PROVIDER', failCode: 'PROVIDER_ERROR' }, {}],
    check: (r) => [...completed(r, ['UNDERSTANDING_CAPTURE_PROVIDER', 'INTENT_PROVIDER']), ...(count(r, 'UNDERSTANDING_CAPTURE_PROVIDER') === 1 ? [] : [`capture requests ${count(r, 'UNDERSTANDING_CAPTURE_PROVIDER')} (expected 1: the contract settles the failure)`]), ...(r.redrives.length === 0 ? [] : ['no re-drive'])] },
];

function spawnChild(caseDir: string, caseId: string, step: Step): { done: Promise<string[]>; hung: Promise<void>; kill: () => void } {
  const ts = [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), __filename];
  const argv = [...ts, '--step=child', `--db=${DB}`, `--out=${caseDir}`, `--case=${caseId}`, `--hang=${step.hang ?? ''}`, `--fail=${step.fail ?? ''}`, ...(step.stallMs ? [`--stall-ms=${step.stallMs}`] : [])];
  const proc = spawn(process.execPath, argv, { cwd: REPO, env: { ...process.env, TS_NODE_TRANSPILE_ONLY: 'true', OCA_FAIL_CODE: step.failCode ?? '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const lines: string[] = [];
  let onHung: () => void = () => undefined;
  const hung = new Promise<void>((r) => { onHung = r; });
  let buffer = '';
  proc.stdout.on('data', (d) => { buffer += String(d); let i; while ((i = buffer.indexOf('\n')) >= 0) { const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1); if (line.startsWith('OCA_')) { lines.push(line); if (line.startsWith('OCA_HUNG')) onHung(); } } });
  let err = '';
  proc.stderr.on('data', (d) => { err += String(d); });
  const done = new Promise<string[]>((r) => proc.on('exit', (code, signal) => { if (code && code !== 0 && !signal) lines.push(`OCA_EXIT ${code} ${err.slice(-400).replace(/\s+/gu, ' ')}`); else if (signal || proc.killed) lines.push(`OCA_KILLED ${signal ?? 'SIGKILL'}`); r(lines); }));
  return { done, hung, kill: () => { proc.kill('SIGKILL'); } };
}

async function observe(emu: PostgrestEmulator, ctx: CaseCtx, deliveries: string[]): Promise<CaseResult> {
  const [execution] = await emu.owner('SELECT id, state, outcome_code AS outcome, current_stage AS stage, attempt_count FROM public.post_response_intelligence_executions WHERE source_turn_id = $1', [ctx.turn]);
  const effectRows = execution ? await emu.owner(`SELECT f.effect_key, f.state, f.result_code, f.result_reference, c.claim_attempt, c.recovered_from_attempt, c.recovery_disposition
    FROM public.post_response_intelligence_effects f LEFT JOIN public.post_response_intelligence_effect_claims c USING (execution_id, effect_key) WHERE f.execution_id = $1`, [execution.id]) : [];
  const hasOrigin = (await emu.owner("SELECT 1 FROM information_schema.columns WHERE table_name = 'post_response_intelligence_recovery_redrives' AND column_name = 'origin'")).length > 0;
  const redrives = execution ? await emu.owner(`SELECT ${hasOrigin ? 'origin' : "'OPERATOR'"} AS origin, effect_key AS effect, honoured_attempt AS honoured FROM public.post_response_intelligence_recovery_redrives WHERE execution_id = $1 ORDER BY redriven_at`, [execution.id]) : [];
  const memories = await emu.owner('SELECT status FROM public.memories WHERE user_id = $1 ORDER BY created_at, id', [ctx.user]);
  const requests: Record<string, number> = {};
  const log = join(ctx.out, 'requests.log');
  if (existsSync(log)) for (const line of readFileSync(log, 'utf8').split('\n').filter(Boolean)) { const effect = line.split(' ')[1]; requests[effect] = (requests[effect] ?? 0) + 1; }
  return { execution: execution ? { state: execution.state, outcome: execution.outcome, stage: execution.stage, attempt_count: execution.attempt_count } : { state: 'ABSENT', outcome: null, stage: '', attempt_count: 0 },
    effects: Object.fromEntries(effectRows.map((e: Json) => [e.effect_key, { state: e.state, code: e.result_code, reference: e.result_reference, claim: e.claim_attempt, from: e.recovered_from_attempt, disposition: e.recovery_disposition }])),
    requests, memories, redrives, deliveries };
}

async function suite(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const emu = new PostgrestEmulator(URL_OF(DB), { prefixes: ['oca_'] });
  emu.install();
  const w = compose(emu);
  const only = args.cases ? new Set(String(args.cases).split(',')) : null;
  const report: Json[] = [];
  let failures = 0;
  for (const c of CASES) {
    if (only && !only.has(c.id)) continue;
    const t0 = Date.now();
    const caseDir = join(OUT, c.id);
    mkdirSync(caseDir, { recursive: true });
    writeFileSync(join(caseDir, 'requests.log'), '');
    const { user, session } = await seedPerson(w);
    const { turn, envelope } = await writeTurn(w, user, session, WRITE_TEXT);
    writeFileSync(join(caseDir, 'envelope.json'), envelope);
    const ctx: CaseCtx = { user, session, turn, out: caseDir };
    const deliveries: string[] = [];
    const running: Array<ReturnType<typeof spawnChild>> = [];
    for (let i = 0; i < c.steps.length; i += 1) {
      const step = c.steps[i];
      const proc = spawnChild(caseDir, c.id, step);
      running[i] = proc;
      if (step.kill) {
        await Promise.race([proc.hung, proc.done]);
        proc.kill();
        deliveries.push(`#${i + 1} ${(await proc.done).join(' | ')}`);
      } else if (step.stallMs) {
        await Promise.race([proc.hung, proc.done]); // A is now inside its request; the next step starts beside it
      } else {
        deliveries.push(`#${i + 1} ${(await proc.done).join(' | ')}`);
        if (step.concurrentWith !== undefined) deliveries.push(`#${step.concurrentWith + 1} (woke) ${(await running[step.concurrentWith].done).join(' | ')}`);
      }
      if (c.between) await c.between(w, ctx, i);
    }
    const result = await observe(emu, ctx, deliveries);
    const problems = c.check(result);
    failures += problems.length ? 1 : 0;
    report.push({ id: c.id, title: c.title, pass: problems.length === 0, problems, seconds: Math.round((Date.now() - t0) / 1000), ...result });
    console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${c.id} ${c.title}${problems.length ? `\n      ${problems.join('\n      ')}` : ''}\n      execution ${result.execution.state}/${result.execution.outcome}/${result.execution.stage} attempt ${result.execution.attempt_count}; requests ${JSON.stringify(result.requests)}; re-drives ${JSON.stringify(result.redrives)}`);
    for (const d of deliveries) console.log(`        ${d.slice(0, 260)}`);
  }
  writeFileSync(join(OUT, 'kill-report.json'), JSON.stringify(report, null, 2));
  console.log(`\n${report.length} case(s), ${report.length - failures} passed, ${failures} failed (LOCAL REAL: real processes, real SIGKILL, the disposable PostgreSQL)`);
  await emu.close();
  if (failures) process.exitCode = 1;
}

(STEP === 'suite' ? suite() : child()).catch((error) => { console.error(error); process.exitCode = 1; });
