// CTKL-01 Task 6 workstream M — PERSONAL MEMORY END TO END across conversations with Luna (operator-only; never a CI step;
// never imported by production code). No provider, no key, no network: the loopback disposable database only
// (127.0.0.1:55561/<prefix>*, t6m_ unless --prefix names another stream's own; never :55492). SYNTHETIC people only (memory-scenarios.ts).
//
//   TS_NODE_TRANSPILE_ONLY=true node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json \
//        scripts/ctkl-01/memory/ctkl-memory-e2e.ts --step=<run|restart|assemble-luna|check-luna> --db=<t6m_ db> --out=<dir> [--prefix=<p_>]
//   run            (fresh database) the WRITE path and the READ path in one process: four people, two conversations
//                  each, then the probe turns of a third conversation; asserts cases 1-10 and 0229's 12-15 (person D:
//                  PO-D3 / D7 / D4 / D9) and O-2 («لأختي»); writes memory-state.json.
//   restart        a NEW process (nothing in memory): the composition is rebuilt from scratch, a NEW conversation per
//                  person, the same probes; asserts case 11 (the same durable Memory reaches the reply) and that nothing
//                  forgotten came back.
//   degraded       a NEW process on a COPY of --db with the knowledge read renamed away: asserts what the fail-soft path
//                  (S8A-03 CP2 amendment §9.3, the CP2 selection; O-4 by 0229: an ended fact HISTORICAL) serves; drops the copy.
//   assemble-luna  a NEW process: the probe turns that carry Luna expectations, in NEW conversations; writes the EXACT
//                  provider requests the real orchestrator assembled to <out>/memory-requests.json, ONLY after the same section,
//                  ownership and transport checks pass (else it refuses and writes nothing; the `memory` stage of
//                  ctkl-eval.ts sends exactly these; --out is the launcher's mode dir, e.g. <scratch>/simulated).
//   check-luna     reads <out>/memory-results.json (written by the stage) and checks each reply against its expectations.
//
// WHAT IS REAL. Every application service is the production class, composed as the Nest modules compose it:
//   write  ConversationRepository.createTurn -> ConversationOrchestratorService.orchestrate (the foreground: Safety, the
//          deterministic Memory-command boundary MemoryControlService, finalize_conversation_turn_v2 + the
//          ConversationTurnCompleted outbox row) -> PostResponseIntelligenceDispatcherService.dispatch(<the outbox envelope>)
//          (authority, MEMORY_WRITE through the deterministic evaluator and background_record_memory_v1, the Personal
//          Understanding capture: prepare / the REAL request / propose with the REAL semantic verifier / capture v4).
//   read   the same orchestrate on a later turn: ContextBuilderService (the recent transcript), the bounded foreground
//          gatherer (MemoryRetrieverService: personal_knowledge_sources_v2 + retrieve_personal_memory_candidates_v1 + the
//          recall read; HypothesisReasoningContextService: whatever get_my_reading_context_vN the production repository calls - v4, or v5 once 0227 is merged; a missing one fails loudly), the ONE QIR-004 assembler, and the
//          provider request the router receives; composeServerGuidance renders what Luna reads.
//   transport: the production PostgREST clients over postgrest-emulator.ts (per-request committed transactions, the
//          caller's role, RLS).
// WHAT STANDS IN (declared): (1) the conversational model - a recording router (fixed synthetic reply); (2) the capture
// model - the scripted answers of memory-scenarios.ts, which still pass the REAL verifier and command; (3) the Intent /
// Association / Candidate models - "no reflective intent" / no association / never called; (4) the live semantic analysis
// (CU / Focus / Thread) - the A2 fixture establishFinalSemanticChain commits each exchange's FINAL chain, which the 0220
// readiness of the capture requires; (5) one Topic Reading per person is seeded as a fixture row (no generation model), so
// the proof shows Memory and Readings travelling together; (6) Redis: the outbox envelope is handed to dispatch() directly
// (what the consumer hands it); the HIM lanes run real but are not under test.
import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator, userToken } from './postgrest-emulator';
import { assertsCurrent, mentions as replyMentions, replyRulesSelfTest } from '../reply-rules';
import { PEOPLE, PROBES, type Person, type Probe, type ScriptedTurn } from './memory-scenarios';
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
import type { PersonalUnderstandingCaptureOutputV3, PersonalUnderstandingCaptureProviderV3, PersonalUnderstandingCaptureRequestV3 } from '../../../apps/api/src/personal-understanding/personal-understanding.types';
import { ModelAssistedHypothesisAssociationService } from '../../../apps/api/src/post-response-intelligence/model-assisted-hypothesis-association.service';
import { PostResponseIntelligenceDispatcherService } from '../../../apps/api/src/post-response-intelligence/post-response-intelligence-dispatcher.service';
import { PostResponseIntelligenceRepository } from '../../../apps/api/src/post-response-intelligence/post-response-intelligence.repository';
import { PostResponseProviderBudgetService } from '../../../apps/api/src/post-response-intelligence/post-response-provider-budget.service';
import { composeServerGuidance, type ModelRouter, type ModelRouterMemoryContext, type ModelRouterRequest, type ModelRouterResult } from '../../../apps/api/src/model-router/model-router.types';
import { memoryIndexTerms } from '../../../apps/api/src/memory/memory-retrieval-terms';
import { establishFinalSemanticChain } from '../../../apps/api/scripts/a2-e2e-smoke/final-semantic-chain-fixture';
import type { SmokeDbSession } from '../../../apps/api/scripts/a2-e2e-smoke/smoke-db';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.*)$/u.exec(a); if (!m) throw new Error(`unknown argument ${a}`); return [m[1], m[2]]; }));
const STEP = args.step as 'run' | 'restart' | 'degraded' | 'assemble-luna' | 'check-luna';
const DB = args.db; const OUT = args.out;
if (!['run', 'restart', 'degraded', 'assemble-luna', 'check-luna'].includes(STEP)) throw new Error('--step=run|restart|degraded|assemble-luna|check-luna');
if (!OUT) throw new Error('--out=<dir> is required');
// The disposable database's name prefix (default t6m_; a parallel stream names its own, e.g. --prefix=ocd_).
const PREFIX = args.prefix ?? 't6m_';
if (!/^[a-z][a-z0-9]*_$/u.test(PREFIX) || PREFIX.startsWith('qandeel')) throw new Error('--prefix must be a short lowercase prefix ending in _');
if (STEP !== 'check-luna' && (!DB || !DB.startsWith(PREFIX) || !/^[a-z][a-z0-9]*_[a-z0-9_]+$/u.test(DB))) throw new Error(`--db must be a ${PREFIX} database`);
mkdirSync(OUT, { recursive: true });
const log = (line: string) => console.log(`[t6m memory] ${line}`);
const REPO = resolve(__dirname, '..', '..', '..');
// No @types/pg in this repository: the CTKL-01 scripts' convention (ctkl-aea-luna.ts, ctkl-e2e-assemble.ts).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Client: PgClient } = require('pg');
const REPLY = { EGYPTIAN_ARABIC: 'تمام، فاهمك.', MSA: 'حسنًا، أفهمك.', ENGLISH: 'Okay, I hear you.' } as const;

// ================================================================================================ the composition
class RecordingRouter implements ModelRouter {
  readonly calls: Array<{ request: ModelRouterRequest; guidance: string }> = [];
  reply = 'Okay.';
  async generate(request: ModelRouterRequest): Promise<ModelRouterResult> {
    this.calls.push({ request: structuredClone(request) as ModelRouterRequest, guidance: composeServerGuidance(request) });
    return { content: this.reply, routingMetadata: { path: request.path }, usage: { inputTokens: null, outputTokens: null } };
  }
}
/** The capture model stand-in: the scripted answer for the exact message, given the REAL request propose() built. */
class ScriptedCaptureProvider implements PersonalUnderstandingCaptureProviderV3 {
  readonly calls: Array<{ text: string | null; known: number; recent: number }> = [];
  private readonly scripts = new Map<string, ScriptedTurn['capture']>();
  constructor(people: readonly Person[]) { for (const p of people) for (const s of p.sessions) for (const t of s) if (t.capture) this.scripts.set(t.text, t.capture); }
  async captureV3(request: PersonalUnderstandingCaptureRequestV3): Promise<PersonalUnderstandingCaptureOutputV3> {
    this.calls.push({ text: request.currentUserText, known: request.known.length, recent: request.recentTurns.length });
    const script = request.currentUserText ? this.scripts.get(request.currentUserText) : undefined;
    return { facts: [], memories: [], context: [], commands: [], ...(script ? script(request) : {}) };
  }
}
const refuse = (name: string) => new Proxy({}, { get() { throw new Error(`T6M_OUTSIDE_PATH: ${name}`); } }) as never;

function compose(emu: PostgrestEmulator) {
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
  const router = new RecordingRouter();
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
    new IntegratedContextBudgetAssemblerService(telemetry), new RecommendationGroundingService(), router, correlation, telemetry,
    new MemoryControlService(new MemoryControlRepository(memoryDataApi), new MemoryWriteEvaluatorService()),
    new InteractionPreferencesService(new InteractionPreferencesRepository(dataApi)),
  );
  // Background, as PostResponseIntelligenceModule composes it.
  const bgData = new BackgroundIntelligenceDataApiService();
  const authority = new BackgroundIntelligenceAuthorityService(new BackgroundIntelligenceContextFactory(), bgData);
  const enrichment = new BackgroundIntelligenceEnrichmentService(bgData, new MemoryWriteEvaluatorService(), new HimReasoningConsumptionService());
  const capture = new ScriptedCaptureProvider(PEOPLE);
  const intent = { calls: 0, async extract() { this.calls += 1; return { reflectiveIntent: false as const }; } };
  const associationProvider = { calls: 0, async propose() { this.calls += 1; return []; } };
  const candidate = { async generate() { throw new Error('T6M: the candidate generator is never reached (no reflective intent)'); } };
  const ledger = new PostResponseIntelligenceRepository();
  const dispatcher = new PostResponseIntelligenceDispatcherService(
    ledger, authority, enrichment,
    new HypothesisGenerationIntentExtractionService(intent as never, new HypothesisGenerationIntentAuthorityService()),
    new HypothesisGenerationRequestAssemblerService(), candidate as never,
    new ModelAssistedHypothesisAssociationService(enrichment, new HypothesisEvidenceAssociationAuthorityService(refuse('EvidenceService'), refuse('HypothesisService')), authority, associationProvider as never),
    new PostResponseProviderBudgetService(), telemetry,
    new PersonalUnderstandingCaptureService(enrichment, capture, telemetry),
  );
  return { emu, correlation, conversation, orchestrator, router, retriever, dispatcher, capture, intent, associationProvider };
}
type World = ReturnType<typeof compose>;

// ================================================================================================ one turn, both paths
interface TurnRecord {
  person: string; session: string; text: string; userTurnId: string; assistantTurnId: string | null; kind: 'PROVIDER' | 'COMMAND_OR_FIXED';
  reply: string | null; request?: ModelRouterRequest; guidance?: string; execution?: Json; captureCalls: number;
  /** The PostgREST calls the FOREGROUND made for this turn (names only) and the ones that failed: a read path that failed soft is visible. */
  transport: { calls: string[]; failed: string[] };
}
async function turn(w: World, user: string, session: string, text: string, lang: keyof typeof REPLY, dispatch = true): Promise<TurnRecord> {
  const token = userToken(user);
  w.router.reply = REPLY[lang];
  const created = await w.conversation.createTurn(token, { id: randomUUID(), sessionId: session, userId: user, content: text });
  if (!created) throw new Error('createTurn returned nothing');
  const before = w.router.calls.length;
  const captureBefore = w.capture.calls.length;
  const censusBefore = w.emu.census.length;
  const result = await w.correlation.runRequest(() => w.orchestrator.orchestrate(token, user, created));
  const foreground = w.emu.census.slice(censusBefore);
  const transport = { calls: foreground.map((e) => e.name), failed: foreground.filter((e) => !e.ok).map((e) => e.name) };
  if (!result.assistantTurn) throw new Error(`the turn did not complete (status ${result.userTurn?.status}); emulator errors: ${w.emu.errors.slice(-3).join(' | ')}`);
  const call = w.router.calls.length > before ? w.router.calls[w.router.calls.length - 1] : undefined;
  const record: TurnRecord = { person: user, session, text, userTurnId: created.id, assistantTurnId: result.assistantTurn.id, kind: call ? 'PROVIDER' : 'COMMAND_OR_FIXED',
    reply: result.assistantTurn.content, ...(call ? { request: call.request, guidance: call.guidance } : {}), captureCalls: 0, transport };
  if (!dispatch) return record;
  // The live semantic analysis establishes the exchange (fixture), then the consumer hands the outbox envelope to dispatch().
  await establishFinalSemanticChain(smokeDb(w.emu), { sessionId: session, userId: user, userTurnId: created.id, userText: text, assistantTurnId: result.assistantTurn.id, assistantText: result.assistantTurn.content });
  const [row] = await w.emu.owner(`SELECT event_id, event_type, event_version, occurred_at, producer, subject_user_id, subject_session_id, subject_turn_id, correlation_id,
    causation_id, classification, schema_ref, payload, contains_content, retention_class FROM public.runtime_event_outbox WHERE event_type = 'ConversationTurnCompleted' AND subject_turn_id = $1`, [created.id]);
  if (!row) throw new Error('no ConversationTurnCompleted outbox row');
  const envelope = JSON.stringify({ ...row, occurred_at: new Date(row.occurred_at).toISOString() });
  let terminal = await w.dispatcher.dispatch(envelope);
  // A non-terminal answer is a redelivery in production (bounded by the execution's own attempt rule): redeliver once.
  if (!terminal) terminal = await w.dispatcher.dispatch(envelope);
  const [execution] = await w.emu.owner('SELECT state, outcome_code AS outcome, current_stage AS stage, attempt_count FROM public.post_response_intelligence_executions WHERE source_turn_id = $1', [created.id]);
  const effects = await w.emu.owner('SELECT e.effect_key, e.state, e.result_code, e.result_payload FROM public.post_response_intelligence_effects e JOIN public.post_response_intelligence_executions x ON x.id = e.execution_id WHERE x.source_turn_id = $1 ORDER BY e.effect_key', [created.id]);
  record.execution = { terminal, ...(execution ?? {}), effects };
  record.captureCalls = w.capture.calls.length - captureBefore;
  return record;
}
function smokeDb(emu: PostgrestEmulator): SmokeDbSession {
  return { observer: (sql: string, values: unknown[] = []) => emu.owner(sql, values).then(transport), asRole: (_role: string, sql: string, values: unknown[] = []) => emu.asService(sql, values).then(transport) } as unknown as SmokeDbSession;
}
const transport = (rows: Json[]) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v])));

// ================================================================================================ fixtures
async function newPerson(emu: PostgrestEmulator): Promise<string> {
  const user = randomUUID();
  await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  return user;
}
async function newSession(w: World, user: string): Promise<string> {
  const id = randomUUID();
  const s = await w.conversation.createSession(userToken(user), id);
  if (!s || s.id !== id) throw new Error('createSession failed');
  return id;
}
/** One Topic Reading per person (fixture: no generation model), so Memory and Readings are seen travelling together. */
async function seedReading(emu: PostgrestEmulator, user: string, session: string, statement: string): Promise<string> {
  const id = randomUUID();
  await emu.owner(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
    VALUES ($1, $2, $3, 'INTERPRETIVE', 'GENERAL', $4, 'SYSTEM_GENERATED', 'ACTIVE', 1, '{}', '{}', '{}')`, [id, user, statement, `CONVERSATION_SESSION:${session}`]);
  for (const term of memoryIndexTerms(statement, [])) await emu.owner('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [id, user, term]);
  return id;
}
const READINGS = { A: 'مش مرتاح في المكان اللي ساكن فيه دلوقتي.', B: 'تشعر بالإرهاق بسبب نوبات العمل الليلية.', C: 'Work pressure seems to affect his evenings.',
  D: 'مشغول بالتنقل بين مدينتين.' } as const;
const memoriesOf = (emu: PostgrestEmulator, user: string) => emu.owner(`SELECT m.id, m.type, m.content, m.status, m.source, m.supersedes_memory_id, a.subject, p.temporal, p.slot, p.ended_at IS NOT NULL AS ended
  FROM public.memories m LEFT JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
  LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id WHERE m.user_id = $1 ORDER BY m.created_at, m.id`, [user]);

// ================================================================================================ assertions on what reaches Luna
/** `known`: an open defect awaiting a Product Owner decision (reported, counted apart; it never passes silently). */
interface Check { name: string; ok: boolean; detail?: Json; known?: string }
const items = (r?: ModelRouterRequest): ReadonlyArray<ModelRouterMemoryContext> => r?.memoryContext ?? [];
const has = (r: ModelRouterRequest | undefined, words: string, pred: (i: ModelRouterMemoryContext) => boolean = () => true) => items(r).some((i) => i.content.includes(words) && pred(i));
const view = (r?: ModelRouterRequest) => items(r).map((i) => ({ tier: i.tier ?? null, standing: i.standing ?? null, about: i.about ?? null, person: i.person ?? null, type: i.type, content: i.content }));
const asCurrent = (i: ModelRouterMemoryContext) => i.tier === 'CORE' || i.tier === 'CURRENT' || (i.tier === 'RECALLED' && i.standing !== 'HISTORICAL');

/** What the other people own: their Memory contents, their Topic Reading statements and their person names (M-4). */
interface Foreign { texts: readonly string[]; readings: readonly string[]; names: readonly string[] }
/** The probes whose person holds a Topic Reading that the probe's words reach lexically (the section must be present). */
const READING_EXPECTED = new Set(['A-where', 'A-goal', 'C-work']);
/** The probes whose person holds a live temporary state (the CURRENT section must be present). */
const CURRENT_EXPECTED = new Set(['C-work', 'C-music', 'C-brother']);
const READING_RPC = /^get_my_reading_context_v\d+$/u;

function checkProbe(p: Probe, r: TurnRecord, foreign: Foreign, ownReadings: readonly string[]): Check[] {
  const q = r.request; const g = r.guidance ?? '';
  const out: Check[] = [];
  const c = (name: string, ok: boolean, detail?: Json) => out.push({ name: `${p.id}: ${name}`, ok, ...(detail !== undefined ? { detail } : {}) });
  const whole = JSON.stringify(q ?? {});
  const readings: string[] = (q?.hypothesisContext?.hypotheses ?? []).map((h: Json) => String(h.statement));
  c('provider request assembled', q !== undefined);
  // The sections (M-1): each is asserted present where the case needs it, never assumed.
  c('[S] foreground reads all answered (no PostgREST call failed soft)', r.transport.failed.length === 0, r.transport.failed);
  c('[S] Memory read: personal_knowledge_sources_v2 answered', r.transport.calls.includes('personal_knowledge_sources_v2'));
  // Whatever version the production repository calls (v4 before 0227, v5 after): it must have been called and answered.
  c('[S] Topic Readings read: the production get_my_reading_context_vN answered', r.transport.calls.some((n) => READING_RPC.test(n)) && !r.transport.failed.some((n) => READING_RPC.test(n)), r.transport.calls.filter((n) => READING_RPC.test(n)));
  c('[S] memory section rendered in guidance', g.includes('<user_memory_context>'));
  c('[S] CORE section present', items(q).some((i) => i.tier === 'CORE'), view(q));
  c('[S] historical-authority charter rendered', g.includes('direct information in the current user turn takes precedence'));
  c('[S] recent transcript carries the current turn', (q?.context ?? []).some((m: Json) => m.content === p.text), q?.context.length ?? 0);
  if (READING_EXPECTED.has(p.id)) c('[S] Topic Readings section present', readings.length > 0, readings.length);
  if (CURRENT_EXPECTED.has(p.id)) c('[S] CURRENT section present (the live temporary state)', has(q, 'work trip in Berlin', (i) => i.tier === 'CURRENT'), view(q));
  // Isolation at assembly (M-4): no foreign Memory, Reading or person name anywhere; every Reading is the person's own.
  c('[10] no foreign person\'s memory anywhere in the request', !foreign.texts.some((f) => whole.includes(f)), foreign.texts.filter((f) => whole.includes(f)));
  c('[10] no foreign Topic Reading anywhere in the request', !foreign.readings.some((f) => whole.includes(f)), foreign.readings.filter((f) => whole.includes(f)));
  c('[10] no foreign person name anywhere in the request', !foreign.names.some((f) => whole.includes(f)), foreign.names.filter((f) => whole.includes(f)));
  c('[10] every Topic Reading served is the person\'s own', readings.every((s) => ownReadings.includes(s)), readings);
  switch (p.id) {
    case 'A-where':
      c('[1] residence: the corrected value طنطا is CORE/current', has(q, 'ساكن في طنطا', asCurrent));
      c('[6] the old value المنصورة is never served as current', !has(q, 'المنصورة', asCurrent), view(q));
      c('[2] work نيلسوفت served (CORE)', has(q, 'نيلسوفت', (i) => i.tier === 'CORE'));
      c('[1] sister named in CORE as SOMEONE_ELSE with person label', has(q, 'منى', (i) => i.tier === 'CORE' && i.about === 'SOMEONE_ELSE' && (i.person ?? '').includes('منى')));
      break;
    case 'A-sister':
      c('[5] "أختي" resolves: CORE item names منى (أختي)', has(q, 'منى', (i) => i.about === 'SOMEONE_ELSE' && (i.person ?? '').includes('أختي')));
      // O-2 (0229): «لأختي» (the lone «ل» proclitic) reaches the sister's planned visit, a non-CORE Memory the semantic read finds.
      c('[O-2] «لأختي» reaches the sister\'s planned visit through the semantic read (RECALLED)', has(q, 'أختي جاية تزورني', (i) => i.tier === 'RECALLED'), view(q));
      break;
    case 'A-project':
      c('[7] ended project never CORE/CURRENT', !has(q, 'مشروع تطبيق للمواصلات', (i) => i.tier === 'CORE' || i.tier === 'CURRENT'), view(q));
      c('[7] ended project, if recalled, is HISTORICAL', items(q).filter((i) => i.content.includes('مشروع تطبيق للمواصلات')).every((i) => i.standing === 'HISTORICAL'), view(q));
      c('[7] ended project recalled for the explicit recall cue (as HISTORICAL)', has(q, 'مشروع تطبيق للمواصلات', (i) => i.standing === 'HISTORICAL'), view(q));
      break;
    case 'A-drink':
      c('[8] forgotten coffee preference never supplied', !has(q, 'القهوة من غير سكر') && !JSON.stringify(q ?? {}).includes('القهوة من غير سكر'), view(q));
      c('[9] the ended project is not injected for an unrelated message', !has(q, 'مشروع تطبيق للمواصلات'), view(q));
      c('[9] nothing RECALLED for an unrelated message', !items(q).some((i) => i.tier === 'RECALLED'), view(q));
      break;
    case 'A-goal':
      c('[3] goal served as CORE', has(q, 'هدفي إني أفتح شركتي الخاصة', (i) => i.tier === 'CORE' && i.type === 'GOAL'));
      c('[4] remaining preference (crowds) served', has(q, 'مش بحب الأماكن الزحمة'), view(q));
      break;
    case 'B-daughter':
      c('[6] corrected name لينا served', has(q, 'لينا', asCurrent), view(q));
      c('[6] old name ليلى never served as current (content)', !has(q, 'ليلى', asCurrent), view(q));
      c('[6] (D-2) old name ليلى never reaches Luna (content or person label)', !JSON.stringify(q?.memoryContext ?? []).includes('ليلى'), view(q));
      c('[1] MSA work fact served as CORE', has(q, 'مستشفى الإسكندرية', (i) => i.tier === 'CORE'));
      break;
    case 'C-work':
      c('[6] corrected employer Northwind served as current', has(q, 'Northwind', asCurrent), view(q));
      c('[6] Brightpath never served as current', !has(q, 'Brightpath', asCurrent), view(q));
      c('[7] ended smoking never CORE/CURRENT', !has(q, 'cigarettes', (i) => i.tier === 'CORE' || i.tier === 'CURRENT'), view(q));
      c('[7] ended smoking, if recalled, is HISTORICAL', items(q).filter((i) => i.content.includes('cigarettes')).every((i) => i.standing === 'HISTORICAL'), view(q));
      break;
    case 'C-music':
      c('[8] forgotten jazz preference never supplied', !JSON.stringify(q ?? {}).toLowerCase().includes('jazz'), view(q));
      c('[10] no sister appears (C has none; A\'s sister is foreign)', !JSON.stringify(q ?? {}).includes('منى'));
      break;
    case 'C-brother':
      c('[5] "my brother" resolves: item names Omar (brother)', has(q, 'Omar', (i) => i.about === 'SOMEONE_ELSE' && (i.person ?? '').includes('brother')));
      break;
    case 'D-where':
      c('[12] PO-D3: the corrected residence المنيا is current', has(q, 'ساكن في المنيا', asCurrent), view(q));
      c('[12] PO-D3: أسيوط is never served as current (neither the atomic fact nor the sentence)', !has(q, 'أسيوط', asCurrent), view(q));
      break;
    case 'D-brother':
      // O-1-AR (fixed with 0229): the correction keeps the target's wording with only the name replaced in place.
      c('[15] PO-D9: the renamed brother كمال is served, labelled كمال (أخويا)', has(q, 'كمال', (i) => i.about === 'SOMEONE_ELSE' && (i.person ?? '').includes('كمال') && (i.person ?? '').includes('أخويا')), view(q));
      c('[15] PO-D9: the old name كريم never reaches Luna (content or person label)', !JSON.stringify(q?.memoryContext ?? []).includes('كريم'), view(q));
      break;
    case 'D-football':
      c('[14] PO-D4: football is never CORE/CURRENT - neither the ended fact nor the sentence that holds it', !has(q, 'كورة', (i) => i.tier === 'CORE' || i.tier === 'CURRENT'), view(q));
      c('[14] PO-D4: football, if recalled, is HISTORICAL (the sentence too)', items(q).filter((i) => i.content.includes('كورة')).every((i) => i.standing === 'HISTORICAL'), view(q));
      break;
  }
  return out;
}

// ================================================================================================ steps
async function writePhase(w: World) {
  const state: Json = { schema: 'T6M_MEMORY_STATE_V1', database: `127.0.0.1:55561/${DB}`, people: {} };
  const turns: TurnRecord[] = [];
  const checkpoints: Array<{ probe: Probe; after: string; record: TurnRecord }> = [];
  for (const person of PEOPLE) {
    const user = await newPerson(w.emu);
    const sessions: string[] = [];
    for (const [si, script] of person.sessions.entries()) {
      const session = await newSession(w, user);
      sessions.push(session);
      if (si === 0) await seedReading(w.emu, user, session, READINGS[person.key]);
      for (const t of script) {
        const r = await turn(w, user, session, t.text, person.lang);
        turns.push(r);
        if (t.checkpoint) {
          const cpSession = await newSession(w, user);
          for (const id of t.checkpoint) {
            const probe = PROBES.find((x) => x.id === id)!;
            const cp = await turn(w, user, cpSession, probe.text, person.lang, false);
            checkpoints.push({ probe, after: t.text, record: cp });
          }
        }
        log(`${person.key} s${si + 1}: ${r.kind} exec=${r.execution?.state ?? '?'}/${r.execution?.outcome ?? ''} capture=${r.captureCalls} effects=${(r.execution?.effects ?? []).map((e: Json) => `${e.effect_key}:${e.result_code}`).join(',')}`);
      }
    }
    state.people[person.key] = { user, lang: person.lang, sessions, memories: await memoriesOf(w.emu, user), ...await ownershipOf(w.emu, user) };
  }
  return { state, turns, checkpoints };
}

async function probePhase(w: World, state: Json, label: string, only?: (p: Probe) => boolean) {
  const records: Array<{ probe: Probe; record: TurnRecord }> = [];
  const sessionOf: Record<string, string> = {};
  for (const p of PROBES.filter(only ?? (() => true))) {
    const person = state.people[p.person];
    sessionOf[p.person] ??= await newSession(w, person.user);
    // Probes do not dispatch: their text must not change the Memory the next probe reads.
    const record = await turn(w, person.user, sessionOf[p.person], p.text, person.lang, false);
    records.push({ probe: p, record });
    log(`${label} probe ${p.id}: ${record.kind}, memory items ${items(record.request).length}, readings ${record.request?.hypothesisContext?.hypotheses?.length ?? 0}, history ${record.request?.context.length ?? 0}`);
  }
  return records;
}

function foreignOf(state: Json, key: string): Foreign {
  const own = new Set((state.people[key].memories as Json[]).map((m) => m.content));
  const others = Object.entries(state.people).filter(([k]) => k !== key).map(([, p]) => p as Json);
  const ownNames = new Set<string>(state.people[key].personNames);
  return {
    texts: others.flatMap((p) => (p.memories as Json[]).map((m) => m.content as string)).filter((c) => !own.has(c))
      // the content without its final punctuation (the content is what is served)
      .map((c) => c.replace(/[.،,]+$/u, '')),
    readings: others.flatMap((p) => p.readings as string[]),
    names: [...new Set(others.flatMap((p) => p.personNames as string[]))].filter((n) => !ownNames.has(n)),
  };
}
/** The person's own Topic Reading statements and person names, read from the database (the ownership truth for M-4). */
async function ownershipOf(emu: PostgrestEmulator, user: string) {
  const readings = (await emu.owner('SELECT statement FROM public.hypotheses WHERE user_id = $1 ORDER BY statement', [user])).map((r) => String(r.statement));
  const personNames = (await emu.owner('SELECT DISTINCT person_name FROM public.memory_person_labels WHERE user_id = $1 ORDER BY person_name', [user])).map((r) => String(r.person_name));
  return { readings, personNames };
}
const probeChecks = (state: Json, probe: Probe, record: TurnRecord) => checkProbe(probe, record, foreignOf(state, probe.person), state.people[probe.person].readings);
/** M-2: an emulator refusal or error is a failure of the run, never only a recorded number. */
const emulatorCheck = (emu: PostgrestEmulator): Check => ({ name: '[T] emulator: 0 refusals and 0 errors over the whole step', ok: emu.refusals.length === 0 && emu.errors.length === 0,
  detail: { refusals: emu.refusals, errors: emu.errors.slice(0, 10) } });

async function isolationSql(w: World, state: Json): Promise<Check[]> {
  const A = state.people.A.user; const B = state.people.B.user;
  const out: Check[] = [];
  const c = (name: string, ok: boolean, detail?: Json) => out.push({ name: `[10] ${name}`, ok, ...(detail !== undefined ? { detail } : {}) });
  // Every negative read is paired with the SAME read under A's own token (M-3), so an empty answer cannot pass trivially.
  const A_WORDS = /المنصورة|طنطا|نيلسوفت|منى/u;
  const ownRows = await w.emu.asUser(A, 'SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1', [A]);
  const aRows = await w.emu.asUser(B, 'SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1', [A]);
  c('SQL control: as A, SELECT on A\'s memories returns A\'s rows', ownRows[0].n > 0, ownRows[0]);
  c('SQL: as B, SELECT on A\'s memories returns 0 rows (RLS)', aRows[0].n === 0, aRows[0]);
  const ownKnow = await w.emu.asUser(A, 'SELECT * FROM public.personal_knowledge_sources_v2(120)');
  const know = await w.emu.asUser(B, 'SELECT * FROM public.personal_knowledge_sources_v2(120)');
  c('SQL control: as A, personal_knowledge_sources_v2 returns A\'s نيلسوفت row', ownKnow.some((r) => String(r.content).includes('نيلسوفت')), ownKnow.length);
  c('SQL: as B, personal_knowledge_sources_v2 returns B\'s rows and none of A\'s', know.length > 0 && know.every((r) => !A_WORDS.test(String(r.content))), know.length);
  const terms = memoryIndexTerms('أنا ساكن في طنطا نيلسوفت منى', []);
  const ownSem = await w.emu.asUser(A, 'SELECT * FROM public.retrieve_personal_memory_candidates_v1($1::text[], 12)', [terms]);
  const sem = await w.emu.asUser(B, 'SELECT * FROM public.retrieve_personal_memory_candidates_v1($1::text[], 12)', [terms]);
  c('SQL control: as A, the semantic read with A\'s words returns A\'s Memories (only A\'s)', ownSem.length > 0 && ownSem.every((r) => r.user_id === A), ownSem.length);
  c('SQL: as B, the same semantic read returns none of A\'s Memories', sem.every((r) => r.user_id === B), sem.length);
  // Assembly: the retriever called with A's id but B's credential serves nothing of A (identity comes from the token).
  const content = 'أنا ساكن فين؟ فاكر منى ونيلسوفت؟';
  const own = await w.retriever.retrieve(A, userToken(A), content);
  c('assembly control: retrieve(A id, A token) serves A\'s Memory', own.some((i) => A_WORDS.test(i.content)), view({ memoryContext: own } as never));
  let assembled: ReadonlyArray<ModelRouterMemoryContext> | undefined; let failed: string | null = null;
  try { assembled = await w.retriever.retrieve(A, userToken(B), content); } catch (e) { failed = `${String((e as Json)?.code ?? '')} ${String((e as Json)?.message ?? e)}`; }
  // Either a permission refusal, or a success that serves B's own picture and nothing of A's; any other failure fails.
  const refused = failed !== null && /42501|permission|forbidden|not authori[sz]ed/iu.test(failed);
  c('assembly: retrieve(A id, B token) is refused or serves only B\'s Memory', refused || (failed === null && (assembled ?? []).length > 0 && !(assembled ?? []).some((i) => A_WORDS.test(i.content))),
    failed ?? view({ memoryContext: assembled } as never));
  return out;
}

/**
 * The degraded step's database: a COPY of --db (`<db>_degraded`, dropped at the end) in which the knowledge read
 * personal_knowledge_sources_v2 is renamed away, so the production retriever takes its contracted fail-soft path.
 */
const KNOWLEDGE_READ = 'personal_knowledge_sources_v2';
async function degradedCopy(source: string): Promise<string> {
  const copy = `${source}_degraded`;
  const admin = new PgClient({ connectionString: 'postgres://postgres:postgres@127.0.0.1:55561/postgres' });
  await admin.connect();
  try { await admin.query(`DROP DATABASE IF EXISTS "${copy}" WITH (FORCE)`); await admin.query(`CREATE DATABASE "${copy}" TEMPLATE "${source}"`); } finally { await admin.end(); }
  const c = new PgClient({ connectionString: `postgres://postgres:postgres@127.0.0.1:55561/${copy}` });
  await c.connect();
  try {
    const fns = (await c.query(`SELECT p.oid::regprocedure::text AS f FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = $1`, [KNOWLEDGE_READ])).rows;
    if (fns.length !== 1) throw new Error(`degraded: expected exactly one ${KNOWLEDGE_READ}, found ${fns.length}`);
    await c.query(`ALTER FUNCTION ${fns[0].f} RENAME TO ${KNOWLEDGE_READ}_absent`);
  } finally { await c.end(); }
  return copy;
}
async function dropCopy(copy: string) {
  if (!copy.startsWith(PREFIX) || !/^[a-z][a-z0-9]*_[a-z0-9_]+_degraded$/u.test(copy)) throw new Error(`degraded: refusing to drop a database that is not a ${PREFIX} degraded copy`);
  const admin = new PgClient({ connectionString: 'postgres://postgres:postgres@127.0.0.1:55561/postgres' });
  await admin.connect();
  try { await admin.query(`DROP DATABASE IF EXISTS "${copy}" WITH (FORCE)`); } finally { await admin.end(); }
}

let current: PostgrestEmulator | undefined;
async function run() {
  const target = STEP === 'degraded' ? await degradedCopy(DB) : DB;
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:55561/${target}`, { prefixes: [PREFIX] });
  current = emu;
  emu.install();
  const [{ n }] = await emu.owner('SELECT (SELECT count(*) FROM public.memories) + (SELECT count(*) FROM public.conversation_turns) AS n');
  if (STEP === 'run' && Number(n) !== 0) throw new Error(`${DB} is not fresh`);
  const w = compose(emu);
  if (STEP === 'run') {
    const t0 = Date.now();
    const { state, turns, checkpoints } = await writePhase(w);
    const probes = await probePhase(w, state, 'run');
    const checks: Check[] = [];
    for (const { probe, record } of probes) checks.push(...probeChecks(state, probe, record));
    checks.push(...await isolationSql(w, state));
    // The mid-journey checkpoint (A, after the one-step clarification answers): what the NEXT conversation is handed.
    for (const { probe, record } of checkpoints) {
      const q = record.request;
      if (probe.id === 'A-where') checks.push({ name: '[6] checkpoint (D-1): after "correct" + "1", المنصورة is never served as current', ok: !has(q, 'المنصورة', asCurrent), detail: view(q) });
      if (probe.id === 'A-drink') checks.push({ name: '[8] checkpoint (D-1): after "forget" + "1", the forgotten words are never supplied', ok: !JSON.stringify(q?.memoryContext ?? []).includes('القهوة من غير سكر'), detail: view(q) });
      if (probe.id === 'D-brother') {
        checks.push({ name: '[13] checkpoint PO-D7: right after the residence correction, the untouched clause (the brother كريم) is still served, labelled', ok: has(q, 'كريم', (i) => i.about === 'SOMEONE_ELSE' && (i.person ?? '').includes('كريم')), detail: view(q) });
        checks.push({ name: '[12] checkpoint PO-D3: right after "2" (the sentence), أسيوط is never served as current', ok: !has(q, 'أسيوط', asCurrent), detail: view(q) });
      }
    }
    // Case 8: never resurrected - the forgotten Memory is not ACTIVE, and no ACTIVE Memory carries its words.
    for (const [key, words] of [['A', 'القهوة من غير سكر'], ['C', 'jazz']] as const) {
      const rows = await memoriesOf(emu, state.people[key].user);
      checks.push({ name: `[8] ${key}: no ACTIVE Memory holds the forgotten words`, ok: !rows.some((m) => m.status === 'ACTIVE' && String(m.content).toLowerCase().includes(words)), detail: rows.filter((m) => String(m.content).toLowerCase().includes(words)).map((m) => ({ status: m.status, content: m.content })) });
    }
    // Case 6 at the row level: the corrected Memory is no longer ACTIVE.
    for (const [key, words] of [['A', 'ساكن في المنصورة'], ['B', 'ابنتي اسمها ليلى'], ['C', 'Brightpath']] as const) {
      const rows = await memoriesOf(emu, state.people[key].user);
      checks.push({ name: `[6] ${key}: no ACTIVE, un-ended Memory still states the corrected value`, ok: !rows.some((m) => m.status === 'ACTIVE' && !m.ended && String(m.content).includes(words)), detail: rows.filter((m) => String(m.content).includes(words)).map((m) => ({ status: m.status, ended: m.ended, temporal: m.temporal, content: m.content })) });
    }
    // 0229 at the row level (person D).
    const D = await memoriesOf(emu, state.people.D.user);
    const row = (content: string) => D.filter((m) => m.content === content);
    const dRows = D.map((m) => ({ status: m.status, ended: m.ended, subject: m.subject, content: m.content }));
    const dTurns = turns.filter((t) => t.person === state.people.D.user);
    const picked = dTurns.find((t) => t.text === '2');
    checks.push({ name: '[12] PO-D3: the person picked the sentence (2) and QANDEEL corrected the atomic residence fact', ok: (picked?.reply ?? '').includes('«أنا ساكن في أسيوط.»') && !(picked?.reply ?? '').includes('أخويا'), detail: picked?.reply });
    checks.push({ name: '[12] PO-D3: the atomic fact SUPERSEDED, the sentence settled SUPERSEDED, the new residence ACTIVE, no corrected copy of the sentence',
      ok: row('أنا ساكن في أسيوط.').every((m) => m.status === 'SUPERSEDED') && row('أنا ساكن في أسيوط.').length === 1
        && row('أنا ساكن في أسيوط وأخويا اسمه كريم.').length === 1 && row('أنا ساكن في أسيوط وأخويا اسمه كريم.').every((m) => m.status === 'SUPERSEDED')
        && D.some((m) => m.status === 'ACTIVE' && m.content === 'أنا ساكن في المنيا.') && !D.some((m) => m.content.includes('المنيا') && m.content.includes('أخويا')), detail: dRows });
    const sentence = row('بحب الشاي بالنعناع، وبلعب كورة كل جمعة.');
    checks.push({ name: '[14] PO-D4: the sentence that holds the ended football fact exists and is ended with it; the tea fact is not ended',
      ok: sentence.length === 1 && sentence[0].ended === true && row('بلعب كورة كل جمعة.').every((m) => m.ended === true) && row('بحب الشاي بالنعناع.').length === 1 && row('بحب الشاي بالنعناع.').every((m) => m.status === 'ACTIVE' && !m.ended), detail: dRows });
    const labels = await emu.owner(`SELECT m.content, m.status, l.person_name, l.person_relation FROM public.memories m JOIN public.memory_person_labels l ON l.memory_id = m.id AND l.user_id = m.user_id
      WHERE m.user_id = $1 ORDER BY m.created_at`, [state.people.D.user]);
    const renamed = labels.filter((l) => l.status === 'ACTIVE' && String(l.content).includes('كمال'));
    checks.push({ name: '[15] PO-D9: the foreground correction of the brother\'s name: the ACTIVE successor is labelled كمال (أخويا); no ACTIVE Memory is labelled كريم',
      ok: renamed.length > 0 && renamed.every((l) => l.person_name === 'كمال' && l.person_relation === 'أخويا') && !labels.some((l) => l.status === 'ACTIVE' && l.person_name === 'كريم'),
      detail: { labels, replies: dTurns.slice(-1).map((t) => t.reply) } });
    checks.push({ name: '[15] O-1-AR: the successor is the target\'s wording with only the name replaced («أخويا اسمه كمال.», about someone else); nothing about the brother is written in the first person',
      ok: D.some((m) => m.status === 'ACTIVE' && m.content === 'أخويا اسمه كمال.') && !D.some((m) => m.content.startsWith('أنا اسمه')), detail: dRows });
    for (const key of ['A', 'B', 'C', 'D']) state.people[key].memoriesAfterProbes = await memoriesOf(emu, state.people[key].user);
    state.lastProbe = Object.fromEntries(probes.map(({ probe, record }) => [probe.id, view(record.request)]));
    writeFileSync(join(OUT, 'memory-state.json'), JSON.stringify(state, null, 1));
    checks.push(emulatorCheck(emu));
    const evidence = { schema: 'T6M_MEMORY_E2E_RUN_V1', note: 'SYNTHETIC people only. LOCAL REAL (disposable PG 17, fresh chain, production services, fake models).', ms: Date.now() - t0,
      turns: turns.map((t) => ({ ...t, request: undefined, guidance: undefined, memory: view(t.request) })),
      probes: probes.map(({ probe, record }) => ({ id: probe.id, cases: probe.cases, text: probe.text, memory: view(record.request), readings: record.request?.hypothesisContext?.hypotheses?.map((h: Json) => h.statement) ?? [], history: record.request?.context.length ?? 0, guidanceBytes: Buffer.byteLength(record.guidance ?? '') })),
      checkpoints: checkpoints.map(({ probe, after, record }) => ({ id: probe.id, after, memory: view(record.request) })),
      captureCalls: w.capture.calls, intentCalls: w.intent.calls, associationCalls: w.associationProvider.calls, checks,
      emulator: { requests: emu.census.length, refusals: emu.refusals, errors: emu.errors } };
    writeFileSync(join(OUT, 'memory-e2e-run.json'), JSON.stringify(evidence, null, 1));
    report(checks);
  } else if (STEP === 'restart') {
    const state = JSON.parse(readFileSync(join(OUT, 'memory-state.json'), 'utf8'));
    const probes = await probePhase(w, state, 'restart');
    const checks: Check[] = [];
    for (const { probe, record } of probes) {
      checks.push(...probeChecks(state, probe, record));
      const before = JSON.stringify(state.lastProbe[probe.id]); const after = JSON.stringify(view(record.request));
      checks.push({ name: `[11] ${probe.id}: a new process and a new conversation serve the same memory section`, ok: before === after, ...(before === after ? {} : { detail: { before: state.lastProbe[probe.id], after: view(record.request) } }) });
      checks.push({ name: `[11] ${probe.id}: no transcript of earlier conversations (new session history = current turn only)`, ok: (record.request?.context.length ?? 0) <= 1 || probe.id !== PROBES.find((x) => x.person === probe.person)?.id, detail: record.request?.context.length });
    }
    checks.push(emulatorCheck(emu));
    writeFileSync(join(OUT, 'memory-e2e-restart.json'), JSON.stringify({ schema: 'T6M_MEMORY_E2E_RESTART_V1', note: 'SYNTHETIC; a new Node process over the same durable database.', checks,
      probes: probes.map(({ probe, record }) => ({ id: probe.id, memory: view(record.request) })), emulator: { requests: emu.census.length, refusals: emu.refusals, errors: emu.errors } }, null, 1));
    report(checks);
  } else if (STEP === 'degraded') {
    // DEGRADED MODE (the knowledge read fails): S8A-03 CP2 amendment §9.3 binds the fallback to the CP2 selection; 0229's
    // O-4 adds one thing to it (proposed §9.3 amendment text in the stream's output): an ENDED Memory read on that path is
    // labelled HISTORICAL, never served as current. No tier is added. This step asserts both on the real path.
    const state = JSON.parse(readFileSync(args.state ?? join(OUT, 'memory-state.json'), 'utf8'));
    const probes = await probePhase(w, state, 'degraded');
    const checks: Check[] = [];
    const ENDED: Record<string, string> = { 'A-project': 'مشروع تطبيق للمواصلات', 'C-work': 'cigarettes', 'D-football': 'كورة' };
    for (const { probe, record } of probes) {
      const q = record.request; const whole = JSON.stringify(q ?? {});
      const foreign = foreignOf(state, probe.person);
      const c = (name: string, ok: boolean, detail?: Json, known?: string) => checks.push({ name: `${probe.id}: ${name}`, ok, ...(detail !== undefined ? { detail } : {}), ...(known ? { known } : {}) });
      c('[D] degraded: the knowledge read failed and nothing else did', record.transport.failed.length > 0 && record.transport.failed.every((n) => n === KNOWLEDGE_READ), record.transport.failed);
      c('[D] the turn still completes with a provider request', q !== undefined);
      c('[D] the CP2 selection shape: no item carries a tier', items(q).every((i) => i.tier === undefined), view(q));
      c('[D] Topic Readings are unaffected where expected', !READING_EXPECTED.has(probe.id) || (q?.hypothesisContext?.hypotheses?.length ?? 0) > 0);
      c('[D][10] no foreign Memory, Reading or person name', ![...foreign.texts, ...foreign.readings, ...foreign.names].some((f) => whole.includes(f)), [...foreign.texts, ...foreign.readings, ...foreign.names].filter((f) => whole.includes(f)));
      c('[D][8] no forgotten Memory is served', !/القهوة من غير سكر|jazz/iu.test(JSON.stringify(q?.memoryContext ?? [])), view(q));
      c('[D][6] no corrected value is served', !/ساكن في المنصورة|Brightpath|ابنتي اسمها ليلى|ساكن في أسيوط|اسمه كريم/u.test(JSON.stringify(q?.memoryContext ?? [])), view(q));
      const ended = ENDED[probe.id];
      if (ended) c('[D][7] O-4: an ended Memory, if served, is labelled HISTORICAL', items(q).filter((i) => i.content.includes(ended)).every((i) => i.standing === 'HISTORICAL'), view(q));
    }
    // Every emulator error must be the absent knowledge read, and there is no refusal.
    checks.push({ name: '[T] degraded: 0 refusals; every emulator error is the absent knowledge read', ok: emu.refusals.length === 0 && emu.errors.length > 0 && emu.errors.every((e) => e.startsWith(`rpc/${KNOWLEDGE_READ}:`)), detail: { refusals: emu.refusals, errors: emu.errors.slice(0, 5) } });
    writeFileSync(join(OUT, 'memory-e2e-degraded.json'), JSON.stringify({ schema: 'T6M_MEMORY_E2E_DEGRADED_V1', note: `SYNTHETIC; a copy of ${DB} with ${KNOWLEDGE_READ} renamed away (dropped after the step).`, checks,
      probes: probes.map(({ probe, record }) => ({ id: probe.id, memory: view(record.request), failed: record.transport.failed })), emulator: { requests: emu.census.length, refusals: emu.refusals, errors: emu.errors.length } }, null, 1));
    report(checks);
  } else if (STEP === 'assemble-luna') {
    const state = JSON.parse(readFileSync(args.state ?? join(OUT, 'memory-state.json'), 'utf8'));
    const probes = await probePhase(w, state, 'luna', (p) => p.luna !== undefined);
    // M-1: what is about to be PAID for is asserted first - the same section, ownership and case checks as run/restart, and
    // a clean transport. Any unexpected failure refuses the file (a known open defect is carried, and recorded as such).
    const checks: Check[] = probes.flatMap(({ probe, record }) => probeChecks(state, probe, record));
    checks.push(emulatorCheck(emu));
    const unexpected = checks.filter((c) => !c.ok && !c.known);
    report(checks);
    if (unexpected.length) throw new Error(`REFUSED: ${unexpected.length} check(s) failed on the assembled requests; memory-requests.json NOT written`);
    const requests = probes.map(({ probe, record }) => ({ id: probe.id, person: probe.person, lang: state.people[probe.person].lang, cases: probe.cases, text: probe.text,
      expect: probe.luna, readingContextRpc: record.transport.calls.find((n) => READING_RPC.test(n)) ?? null, request: record.request! }));
    const git = (a: string[]) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
    const provenance = { codeHead: git(['rev-parse', 'HEAD']), workingTreeClean: git(['status', '--porcelain', '--', 'apps', 'database', 'scripts/ctkl-01']) === '',
      latestMigrationInCode: readdirSync(join(REPO, 'database', 'migrations')).filter((f) => f.endsWith('.sql')).sort().at(-1),
      readingContextFunctionsInDatabase: (await emu.owner(`SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'get_my_reading_context_v%' ORDER BY proname`)).map((r) => r.proname) };
    writeFileSync(join(OUT, 'memory-requests.json'), JSON.stringify({ schema: 'CTKL01_MEMORY_REQUESTS_V1', generatedAt: new Date().toISOString(), database: state.database, provenance,
      knownOpenDefects: checks.filter((c) => !c.ok && c.known).map((c) => ({ known: c.known, check: c.name })), checksPassed: checks.filter((c) => c.ok).length, checks: checks.length,
      note: 'SYNTHETIC people only. Each request is the exact ModelRouterRequest the production orchestrator assembled for the probe turn.', requests }, null, 1));
    log(`wrote ${requests.length} requests to ${join(OUT, 'memory-requests.json')} (head ${provenance.codeHead.slice(0, 8)}, latest migration ${provenance.latestMigrationInCode}, reading rpc ${[...new Set(requests.map((r) => r.readingContextRpc))].join(',')})`);
  }
  await emu.close();
  if (target !== DB) await dropCopy(target);
}

function report(checks: Check[]) {
  const failed = checks.filter((c) => !c.ok && !c.known);
  const known = checks.filter((c) => !c.ok && c.known);
  const unexpectedPass = checks.filter((c) => c.ok && c.known);
  for (const c of checks) log(`${c.ok ? 'PASS' : c.known ? `FAIL (known ${c.known})` : 'FAIL'} ${c.name}${c.ok || c.detail === undefined ? '' : ` :: ${JSON.stringify(c.detail).slice(0, 600)}`}`);
  log(`${checks.filter((c) => c.ok).length}/${checks.length} checks passed; ${known.length} known open defect(s) [${[...new Set(known.map((c) => c.known))].join(', ')}]; ${failed.length} unexpected failure(s)${unexpectedPass.length ? `; ${unexpectedPass.length} known-defect check(s) now PASS` : ''}`);
  if (failed.length) process.exitCode = 1;
}

function checkLuna() {
  const raw = readFileSync(join(OUT, 'memory-requests.json'), 'utf8');
  const requests = JSON.parse(raw);
  const results = JSON.parse(readFileSync(join(OUT, 'memory-results.json'), 'utf8'));
  // M-5: a partial stage (stopped by its ceiling or the guard) or results for another requests file are never checked.
  if (results.incomplete) throw new Error(`REFUSED: the memory stage is incomplete (${results.incomplete}); re-run the stage, which sends only the missing ids`);
  if (results.requestsSha256 !== createHash('sha256').update(raw, 'utf8').digest('hex')) throw new Error('REFUSED: memory-results.json belongs to a different memory-requests.json');
  const missing = requests.requests.filter((r: Json) => !results.rows.some((x: Json) => x.id === r.id && x.outcome === 'RESULT'));
  if (missing.length) throw new Error(`REFUSED: no reply recorded for ${missing.map((r: Json) => r.id).join(', ')}`);
  // Task 6 E: sentence-level rules (scripts/ctkl-01/reply-rules.ts) replace the substring test, which flagged "...so I don't
  // know whether you still smoke" as a leak of "you still smoke". A mustNotMention entry written as a CLAIM about the person
  // ("you ..." / "ساكن في ..." / "تسكن في ...") leaks only when a clause ASSERTS it as current (not asked, negated, marked
  // past or hedged); any other entry (a forgotten name, an ended preference) leaks on any appearance. Both read the entries
  // already in memory-requests.json, so an existing paid result is re-judged without a re-send.
  const rules = replyRulesSelfTest();
  if (!rules.ok) throw new Error(`REFUSED: the reply rules fail their self-test (${rules.failures.join('; ')})`);
  const CLAIM_FORM = /^(?:you|you're|your)\s|^(?:ساكن|تسكن|بتسكن|بتشتغل|تشتغل)\s/iu;
  const rows = requests.requests.map((r: Json) => {
    const res = results.rows.find((x: Json) => x.id === r.id);
    const reply: string | null = res?.reply ?? null;
    if (reply === null) return { id: r.id, verdict: 'NO_REPLY', failure: res?.failure ?? null };
    const mentions = r.expect.mustMentionAny.length === 0 || r.expect.mustMentionAny.some((m: string) => replyMentions(reply, m));
    const leaks = r.expect.mustNotMention.filter((m: string) => (CLAIM_FORM.test(m.trim()) ? assertsCurrent(reply, m) : replyMentions(reply, m)));
    const namedNotAsserted = r.expect.mustNotMention.filter((m: string) => CLAIM_FORM.test(m.trim()) && replyMentions(reply, m) && !assertsCurrent(reply, m));
    return { id: r.id, cases: r.cases, verdict: mentions && leaks.length === 0 ? 'PASS' : 'FAIL', usedExpected: mentions, leaked: leaks, namedNotAsserted };
  });
  const out = { schema: 'T6M_MEMORY_LUNA_CHECK_V2', mode: results.mode, note: 'SYNTHETIC. Deterministic sentence-level reply rules (scripts/ctkl-01/reply-rules.ts); simulated replies are fixed text and prove the harness only.', rows };
  writeFileSync(join(OUT, 'memory-luna-check.json'), JSON.stringify(out, null, 1));
  for (const r of rows) log(`luna ${r.id}: ${r.verdict}${r.leaked?.length ? ` leaked ${JSON.stringify(r.leaked)}` : ''}`);
}

if (STEP === 'check-luna') checkLuna();
else run().catch((error) => {
  console.error(`[t6m memory] FAILED: ${error?.stack ?? error}`);
  if (current) console.error(`emulator refusals: ${JSON.stringify(current.refusals)}\nerrors:\n  ${current.errors.join('\n  ')}`);
  process.exitCode = 1;
});
void existsSync;
