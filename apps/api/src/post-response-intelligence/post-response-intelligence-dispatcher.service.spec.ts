import { BackgroundIntelligenceAuthorityService } from '../background-intelligence/background-intelligence-authority.service';
import { BackgroundIntelligenceContextFactory } from '../background-intelligence/background-intelligence-context.factory';
import type { BackgroundIntelligenceDataApiService } from '../background-intelligence/background-intelligence-data-api.service';
import type { BackgroundIntelligenceEnrichmentService } from '../background-intelligence/background-intelligence-enrichment.service';
import type { HypothesisGenerationIntentExtractionService } from '../hypothesis/hypothesis-generation-intent-extraction.service';
import type { HypothesisGenerationRequestAssemblerService } from '../hypothesis/hypothesis-generation-request-assembler.service';
import type { BoundHypothesisCandidateGenerator } from '../hypothesis/hypothesis-candidate-generator-provider.types';
import type { RuntimeEventEnvelope } from '../runtime-events/runtime-event.types';
import { recoverDurableIntentProviderResult } from './durable-intent-provider-result';
import type { ModelAssistedHypothesisAssociationService } from './model-assisted-hypothesis-association.service';
import { PostResponseIntelligenceDispatcherService } from './post-response-intelligence-dispatcher.service';
import type { TelemetryService } from '../observability/telemetry.service';
import { POST_RESPONSE_RETRY_POLICY } from './post-response-intelligence-consumer.service';
import { DataApiError } from '../conversation/supabase-data-api.service';
import { POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_OUTCOME, POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_STAGE, POST_RESPONSE_PROVIDER_CALL_BUDGET_V1, POST_RESPONSE_PROVIDER_CALL_BUDGET_V2, POST_RESPONSE_PROVIDER_EFFECTS_V1, POST_RESPONSE_PROVIDER_EFFECTS_V2, PostResponseProviderBudget, reconstructSpentProviderSlots } from './post-response-provider-budget';
import { PostResponseProviderBudgetService } from './post-response-provider-budget.service';
import { PostResponseDatabaseError } from './post-response-database-error';
import { noteCognitionDiscardIdentity } from '../cognition/cognition-discard';
import { HypothesisCandidateGeneratorError } from '../hypothesis/hypothesis-candidate-generator-provider.types';
import { HypothesisEvidenceAssociationProviderError } from '../hypothesis/hypothesis-evidence-association-provider.types';
import { PersonalUnderstandingCaptureProviderError } from '../personal-understanding/personal-understanding.types';
import { HypothesisIntentExtractionProviderError } from '../hypothesis/hypothesis-intent-extraction-provider.types';
// CTKL-01 C-16 (review F1): the REAL throws. A lost Data API round trip is a typed UNAVAILABLE; a provider's transient
// failure is its typed TIMEOUT / UNAVAILABLE; its deterministic failure is INVALID_STRUCTURED_OUTPUT / PROVIDER_ERROR.
const lostRoundTrip=()=>new PostResponseDatabaseError('POST_RESPONSE_DATABASE_UNAVAILABLE','UNAVAILABLE');
const refusedRoundTrip=()=>new PostResponseDatabaseError('POST_RESPONSE_DATABASE_UNAVAILABLE','REFUSED');
import type { PostResponseIntelligenceRepository } from './post-response-intelligence.repository';

const id={event:'10000000-0000-4000-8000-000000000001',user:'10000000-0000-4000-8000-000000000002',session:'10000000-0000-4000-8000-000000000003',turn:'10000000-0000-4000-8000-000000000004',execution:'10000000-0000-4000-8000-000000000005',evidence:'10000000-0000-4000-8000-000000000006'};
const event=(version:'1.0'|'2.0'='2.0',safety:'ALLOW'|'GUIDED'|'BLOCK'='ALLOW'):RuntimeEventEnvelope=>({event_id:id.event,event_type:'ConversationTurnCompleted',event_version:version,occurred_at:'2026-01-01T00:00:00Z',producer:'conversation-service',subject_user_id:id.user,subject_session_id:id.session,subject_turn_id:id.turn,correlation_id:null,causation_id:null,classification:'SENSITIVE',schema_ref:`qandeel.runtime.conversation-turn-completed.v${version==='2.0'?'2':'1'}`,payload:{user_id:id.user,session_id:id.session,source_turn_id:id.turn,terminal_status:'COMPLETED',processing_path:'FAST',routing_reason:'FAST_DEFAULT',orchestration_id:null,...(version==='2.0'?{safety_disposition:safety}:{})},contains_content:false,retention_class:'OPERATIONAL_EVENT_V1'});

// RE-ANCHORED (INTEL-RECOVERY-01, P9): a skipped eligibility names its own reason as the stage (ELIGIBILITY_<reason>,
// ELIGIBILITY_ASR_LOW), so the skips QRE-01 could not explain are readable without content.
describe('PostResponseIntelligenceDispatcherService',()=>{
 // QAN-AUD-06: the managed Confidence-batch command is the ONLY generation
 // Confidence path. The ledger double models its durable side effect - a
 // successful command commits the typed CONFIDENCE_BATCH result the dispatcher
 // then rereads and validates - so no test can pass by trusting an HTTP status.
 const noConfidenceTargets=()=>({effect_key:'CONFIDENCE_BATCH',state:'COMPLETED',result_code:'NO_CONFIDENCE_TARGETS',result_reference:null,result_payload:null});
 // HIM Runtime Consumption v1: the minimized advisory session HIM state the
 // enrichment boundary returns for the fresh generation path.
 const himContext=()=>({contractVersion:1 as const,source:'HIM_STRUCTURED_STATE' as const,contextKind:'CONVERSATION_SESSION' as const,metrics:[{metricKey:'hse.stress' as const,knowledgeState:'KNOWN' as const,ordinalCategory:'HIGH' as const},{metricKey:'hse.energy' as const,knowledgeState:'UNKNOWN' as const,ordinalCategory:null},{metricKey:'hse.attention' as const,knowledgeState:'UNKNOWN' as const,ordinalCategory:null}]});
 const emptyHimContext=()=>({...himContext(),metrics:himContext().metrics.map(metric=>({...metric,knowledgeState:'UNKNOWN' as const,ordinalCategory:null}))});
 const setup=(overrides:{effects?:unknown[];state?:string;confidence?:unknown;telemetry?:TelemetryService;understanding?:unknown}={})=>{const rows:unknown[]=[...(overrides.effects??[])];const durableConfidence='confidence'in overrides?overrides.confidence:noConfidenceTargets();const ledger={acquire:jest.fn().mockResolvedValue({id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:'ALLOW',state:overrides.state??'RUNNING',attempt_count:1}),effects:jest.fn().mockImplementation(async()=>[...rows]),claim:jest.fn().mockResolvedValue(true),completeMemory:jest.fn().mockResolvedValue(true),completeIntent:jest.fn().mockResolvedValue(true),completeAssociation:jest.fn().mockResolvedValue(true),buildSubjectGroundingUniverse:jest.fn().mockResolvedValue({status:'ESTABLISHED',universe:{executionId:id.execution,frontierSp:null,entries:[]}}),completeCandidateProvider:jest.fn().mockResolvedValue(true),persistHypothesisGeneration:jest.fn().mockResolvedValue(true),executeHypothesisUpdateBatch:jest.fn().mockResolvedValue(true),executeConfidenceBatch:jest.fn().mockImplementation(async()=>{if(durableConfidence!==null)rows.push(durableConfidence);return'COMPLETED';}),completeHimBrainContextMaterialization:jest.fn().mockResolvedValue('COMPLETED'),syncInformationGaps:jest.fn().mockResolvedValue({status:'NO_INFORMATION_GAPS',gaps:[]}),finish:jest.fn().mockResolvedValue(true),completeUnderstandingCapture:jest.fn().mockResolvedValue('COMPLETED'),reclaim:jest.fn().mockResolvedValue('RECLAIMED'),recoverMemoryWrite:jest.fn().mockResolvedValue({outcome:'RECLAIMED'}),
  // Task 6 OC (0230): the database's automatic re-drive, modelled faithfully on the in-memory ledger - an effect CLAIMED by an
  // earlier attempt with its recovery used is re-driven (the used recovery cleared) below the 0022 ceiling; otherwise not.
  redriveRecoveryAutomatically:jest.fn().mockImplementation(async(_execution:string,effect:string,attempt:number)=>{if(attempt>=5)return'DELIVERY_CEILING';const row=rows.find(candidate=>(candidate as {effect_key?:string}).effect_key===effect) as {state?:string;claim_attempt?:number;recovered_from_attempt?:number|null;recovery_disposition?:string|null}|undefined;if(!row||row.state!=='CLAIMED'||row.recovered_from_attempt==null||(row.claim_attempt??0)>=attempt)return'NOT_EXHAUSTED';row.recovered_from_attempt=null;row.recovery_disposition=null;return'REDRIVEN';})}as unknown as jest.Mocked<PostResponseIntelligenceRepository>;const ownership={findSession:jest.fn().mockResolvedValue({id:id.session,status:'ACTIVE',channel:'TEXT'}),findSourceTurn:jest.fn().mockResolvedValue({id:id.turn,session_id:id.session,role:'USER',status:'COMPLETED',source_turn_id:null}),findCompletedAssistant:jest.fn().mockResolvedValue({id:'assistant',session_id:id.session,role:'ASSISTANT',status:'COMPLETED',source_turn_id:id.turn})}as unknown as BackgroundIntelligenceDataApiService;const authority=new BackgroundIntelligenceAuthorityService(new BackgroundIntelligenceContextFactory(),ownership);const enrichment={readCanonicalSourceTurn:jest.fn().mockResolvedValue({id:id.turn,session_id:id.session,role:'USER',status:'COMPLETED',source_turn_id:null,content:'Why do I repeat this pattern?',processing_path:'FAST',routing_reason:'FAST_DEFAULT'}),readHimBrainContextMaterialization:jest.fn().mockResolvedValue({code:'NO_HIM_BRAIN_CONTEXT'}),evaluateAndWriteMemory:jest.fn().mockResolvedValue({decision:'SKIP',reason:'NO_SUPPORTED_EXPLICIT_PATTERN'}),evaluateGenerationEligibility:jest.fn().mockResolvedValue({eligibility:{status:'NOT_ELIGIBLE',reason:'NO_TRIGGER'}}),readHimHypothesisGenerationContext:jest.fn().mockResolvedValue(himContext()),generateHypothesisCandidatePlan:jest.fn(),evaluateHypothesisConfidence:jest.fn(),applyAuthorizedHypothesisUpdate:jest.fn()}as unknown as jest.Mocked<BackgroundIntelligenceEnrichmentService>;const extraction={extract:jest.fn()}as unknown as jest.Mocked<HypothesisGenerationIntentExtractionService>;const assembler={assemble:jest.fn()}as unknown as jest.Mocked<HypothesisGenerationRequestAssemblerService>;const generator={generate:jest.fn()}as BoundHypothesisCandidateGenerator;const association={prepare:jest.fn(),proposeAndAuthorize:jest.fn()}as unknown as jest.Mocked<ModelAssistedHypothesisAssociationService>;const budgetTelemetry={recordPostResponseProviderBudget:jest.fn()}as unknown as jest.Mocked<TelemetryService>;const providerBudget=new PostResponseProviderBudgetService(budgetTelemetry);return{ledger,enrichment,association,extraction,assembler,budgetTelemetry,providerBudget,service:new PostResponseIntelligenceDispatcherService(ledger,authority,enrichment,extraction,assembler,generator,association,providerBudget,overrides.telemetry,overrides.understanding as never,(overrides as {cognition?:unknown}).cognition as never)};};
 const intent=()=>({problem:{text:'Why do I repeat this pattern?',source:'CURRENT_USER_TURN' as const,sourceTurnId:id.turn},domain:'GENERAL' as const,scope:{kind:'CONVERSATION_SESSION' as const,sessionId:id.session,serialized:`CONVERSATION_SESSION:${id.session}`},evidenceIds:[`memory:${id.evidence}`]});
 const eligible=()=>({eligibility:{status:'ELIGIBLE',reason:'TRIGGER_AND_EVIDENCE_AVAILABLE'},triggerClassification:{status:'TRIGGERED',reason:'RECURRING_PATTERN'},eligibleEvidence:[{evidenceId:`memory:${id.evidence}`,originatingMemoryId:id.evidence}]});
 const eligibleRun=(s:ReturnType<typeof setup>)=>{s.enrichment.evaluateGenerationEligibility.mockResolvedValue(eligible() as never);s.assembler.assemble.mockReturnValue({status:'READY',request:{problem:intent().problem.text,domain:'GENERAL',scope:intent().scope.serialized,evidenceIds:intent().evidenceIds}} as never);s.enrichment.generateHypothesisCandidatePlan.mockResolvedValue({code:'NO_ACCEPTED_CANDIDATES'} as never);return s;};
 const intentEffect=(overrides:Record<string,unknown>={})=>({effect_key:'INTENT_PROVIDER',state:'COMPLETED',result_code:'INTENT_AUTHORIZED',result_reference:null,result_payload:intent(),...overrides});
 const memorySkipEffect=()=>({effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'NO_FRESH_EVIDENCE',result_reference:null,result_payload:null});
 const durableCandidate=(overrides:Record<string,unknown>={})=>({hypothesisId:'10000000-0000-4000-8000-00000000000a',statement:'I procrastinate when goals feel vague.',type:'CAUSAL' as const,domain:'GENERAL' as const,scope:`CONVERSATION_SESSION:${id.session}`,supportingEvidenceIds:[`memory:${id.evidence}`],contradictingEvidenceIds:[],assumptions:[],disconfirmingConditions:[],...overrides});
 const candidateEffect=(overrides:Record<string,unknown>={})=>({effect_key:'CANDIDATE_PROVIDER',state:'COMPLETED',result_code:'VALIDATED_CANDIDATES',result_reference:null,result_payload:[durableCandidate()],...overrides});
 const persistenceEffect=(overrides:Record<string,unknown>={})=>({effect_key:'HYPOTHESIS_PERSISTENCE',state:'COMPLETED',result_code:'HYPOTHESES_PERSISTED',result_reference:null,result_payload:['10000000-0000-4000-8000-00000000000a'],...overrides});
 const memoryWriteEffect=()=>({effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'FRESH_EVIDENCE_CREATED',result_reference:`memory:${id.execution}`,result_payload:null});
 const updateCommand=(overrides:Record<string,unknown>={})=>({hypothesisId:id.user,expectedVersion:4,evidenceId:`memory:${id.execution}`,evidenceRole:'SUPPORTING' as const,...overrides});
 const associationEffect=(overrides:Record<string,unknown>={})=>({effect_key:'ASSOCIATION_PROVIDER',state:'COMPLETED',result_code:'AUTHORIZED_COMMANDS',result_reference:null,result_payload:[updateCommand()],...overrides});
 const updateReceipt=(overrides:Record<string,unknown>={})=>({commandOrdinal:1,updateId:'10000000-0000-4000-8000-00000000001a',confidenceEvaluationId:'10000000-0000-4000-8000-00000000001b',hypothesisId:id.user,expectedVersion:4,evidenceId:`memory:${id.execution}`,evidenceRole:'SUPPORTING',beforeVersion:4,afterVersion:5,confidenceStatus:'EVALUATED',...overrides});
 const updateBatchEffect=(overrides:Record<string,unknown>={})=>({effect_key:'HYPOTHESIS_UPDATE_BATCH',state:'COMPLETED',result_code:'UPDATES_APPLIED',result_reference:null,result_payload:[updateReceipt()],...overrides});
 const evaluationId={first:'10000000-0000-4000-8000-00000000002a',second:'10000000-0000-4000-8000-00000000002b'};
 const confidenceReceipt=(hypothesisId:string,ordinal:number,confidenceEvaluationId:string,overrides:Record<string,unknown>={})=>({ordinal,hypothesisId,targetVersion:1,confidenceEvaluationId,...overrides});
 const confidenceBatchEffect=(receipts:Record<string,unknown>[],overrides:Record<string,unknown>={})=>({effect_key:'CONFIDENCE_BATCH',state:'COMPLETED',result_code:'CONFIDENCE_BATCH_EVALUATED',result_reference:null,result_payload:receipts,...overrides});
 const singleTargetConfidence=(overrides:Record<string,unknown>={})=>confidenceBatchEffect([confidenceReceipt(durableCandidate().hypothesisId,1,evaluationId.first)],overrides);
 it('ACKs failed/cancelled and poison messages without background effects',async()=>{const s=setup(),failed={...event('1.0'),event_type:'ConversationTurnFailed',schema_ref:'qandeel.runtime.conversation-turn-failed.v1',payload:{...event('1.0').payload,terminal_status:'FAILED'}};await expect(s.service.dispatch(JSON.stringify(failed))).resolves.toBe(true);await expect(s.service.dispatch('{')).resolves.toBe(true);expect(s.ledger.acquire).not.toHaveBeenCalled();});
 it('terminalizes legacy Completed v1 without inferring Safety',async()=>{const s=setup();s.ledger.acquire.mockResolvedValueOnce({id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'1.0',processing_path:'FAST',safety_disposition:null,state:'RUNNING',attempt_count:1});await s.service.dispatch(JSON.stringify(event('1.0')));expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','LEGACY_UNSUPPORTED','VALIDATION',1);expect(s.enrichment.readCanonicalSourceTurn).not.toHaveBeenCalled();});
 // INTEL-SEMANTIC-REVIEW-01 (WP1.0): the cognition gate at the entry of post-response analysis.
 it.each([['not permitted (paused / withdrawn / not granted)',{permitted:false,consentState:'PAUSED',epoch:4},[id.session],'PROCEED'],['the conversation was deleted (suppressed)',{permitted:true,consentState:'GRANTED_CURRENT',epoch:4},[],'PROCEED'],
 // ISR-01 WP1.0 (0236): the source turn's evidence stamp - a paused-period turn, an epoch changed since (no backfill), a barred turn, an unanswerable fence.
 ['the turn was said while paused',{permitted:true,consentState:'GRANTED_CURRENT',epoch:4},[id.session],'DISCARD_NOT_PERMITTED'],['a command changed the epoch since the turn',{permitted:true,consentState:'GRANTED_CURRENT',epoch:4},[id.session],'DISCARD_CONSENT_CHANGED'],['the turn is suppressed',{permitted:true,consentState:'GRANTED_CURRENT',epoch:4},[id.session],'DISCARD_SUPPRESSED'],['the evidence fence cannot answer',{permitted:true,consentState:'GRANTED_CURRENT',epoch:4},[id.session],'UNAVAILABLE']] as const)('skips when %s, before enrichment and every provider',async(_label,permit,usable,outcome)=>{const cognition={begin:jest.fn().mockResolvedValue(permit),usable:jest.fn().mockResolvedValue(usable),evidence:jest.fn().mockResolvedValue(outcome)};const s=setup({cognition} as never);s.ledger.acquire.mockResolvedValueOnce({id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:'ALLOW',state:'RUNNING',attempt_count:1});await s.service.dispatch(JSON.stringify(event('2.0','ALLOW')));expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','ELIGIBILITY_CONSENT_NOT_PERMITTED',1);expect(cognition.begin).toHaveBeenCalledWith(id.user);expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.extraction.extract).not.toHaveBeenCalled();});
 // ISR-01 WP1.0 (0236): a write the fence refused mid-analysis (a deletion / pause / withdrawal since the precheck) is TERMINAL:
 // the discarded outcome is recorded and the delivery acknowledged - never a retry (it would only meet the same refusal).
 describe('ISR-01: the write fence\'s refusal is terminal',()=>{
  // ISR-01 B-6.1 (0258): the gate also answers the stopped present writers (none: every person today is LEGACY).
  const proceed=()=>({begin:jest.fn().mockResolvedValue({permitted:true,consentState:'GRANTED_CURRENT',epoch:4}),usable:jest.fn().mockResolvedValue([id.session]),evidence:jest.fn().mockResolvedValue('PROCEED'),legacyWriterStops:jest.fn().mockResolvedValue(new Set())});
  const running={id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:'ALLOW',state:'RUNNING',attempt_count:1} as const;
  const refusedWrite=async()=>{noteCognitionDiscardIdentity('PT409','COGNITION_KNOWLEDGE_DISCARDED');throw new PostResponseDatabaseError('post-response write refused','REFUSED');};
  it('a refusal that escapes the steps records SKIPPED / NOT_ELIGIBLE / COGNITION_KNOWLEDGE_DISCARDED and ACKs (no retry)',async()=>{const s=setup({cognition:proceed()} as never);s.ledger.acquire.mockResolvedValueOnce(running);s.enrichment.evaluateAndWriteMemory.mockImplementationOnce(refusedWrite as never);await expect(s.service.dispatch(JSON.stringify(event('2.0','ALLOW')))).resolves.toBe(true);expect(s.ledger.finish).toHaveBeenCalledTimes(1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','COGNITION_KNOWLEDGE_DISCARDED',1);expect(s.extraction.extract).not.toHaveBeenCalled();});
  it('control: the same failure without the fence\'s identity is NOT terminalized as discarded',async()=>{const s=setup({cognition:proceed()} as never);s.ledger.acquire.mockResolvedValueOnce(running);s.enrichment.evaluateAndWriteMemory.mockImplementationOnce((async()=>{throw new PostResponseDatabaseError('post-response write refused','REFUSED');}) as never);await s.service.dispatch(JSON.stringify(event('2.0','ALLOW'))).catch(()=>undefined);expect(s.ledger.finish).not.toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','COGNITION_KNOWLEDGE_DISCARDED',1);});
  it('a refusal a step swallowed still turns the execution\'s end into the discarded outcome, never COMPLETED',async()=>{const s=setup({cognition:proceed()} as never);s.ledger.acquire.mockResolvedValueOnce(running);s.enrichment.evaluateAndWriteMemory.mockImplementationOnce((async()=>{noteCognitionDiscardIdentity('PT409','COGNITION_KNOWLEDGE_DISCARDED');return{decision:'SKIP',reason:'NO_SUPPORTED_EXPLICIT_PATTERN'};}) as never);await expect(s.service.dispatch(JSON.stringify(event('2.0','ALLOW')))).resolves.toBe(true);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','COGNITION_KNOWLEDGE_DISCARDED',1);expect(s.ledger.finish).not.toHaveBeenCalledWith(id.execution,'COMPLETED',expect.anything(),expect.anything(),1);});
 });
 // ISR-01 B-6.1 / B-6.2 (migration 0258, DEC-10): a present writer whose responsibility is ACTIVE or HELD for the person does
 // not run - it is stopped BEFORE its provider, so it pays nothing. Memory capture is CONSOLIDATION's; Association, updates,
 // information gaps, Intent, Candidate, persistence and Confidence are READING_FORMATION's.
 describe('ISR-01 B-6.1: the present writers stopped by the modes of the person ask no provider',()=>{
  const gate=(stopped:readonly string[])=>({begin:jest.fn().mockResolvedValue({permitted:true,consentState:'GRANTED_CURRENT',epoch:4}),usable:jest.fn().mockResolvedValue([id.session]),evidence:jest.fn().mockResolvedValue('PROCEED'),legacyWriterStops:jest.fn().mockResolvedValue(new Set(stopped)),mode:jest.fn().mockResolvedValue('HELD')});
  const running={id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:'ALLOW',state:'RUNNING',attempt_count:1} as const;
  const run=async(stopped:readonly string[])=>{const cognition=gate(stopped);const understanding={prepare:jest.fn().mockResolvedValue(null),propose:jest.fn()};const s=setup({cognition,understanding} as never);s.ledger.acquire.mockResolvedValueOnce(running);await expect(s.service.dispatch(JSON.stringify(event('2.0','ALLOW')))).resolves.toBe(true);expect(cognition.legacyWriterStops).toHaveBeenCalledWith(id.user);return{s,understanding};};
  it('CONSOLIDATION stopped: no Memory write and no capture (no claim, no provider); Reading formation, still LEGACY, goes on',async()=>{const{s,understanding}=await run(['CONSOLIDATION']);expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(understanding.prepare).not.toHaveBeenCalled();expect(understanding.propose).not.toHaveBeenCalled();expect(s.ledger.completeMemory).toHaveBeenCalledWith(id.execution,{decision:'SKIP',reason:'LEGACY_WRITER_STOPPED'},1);expect(s.enrichment.evaluateGenerationEligibility).toHaveBeenCalled();});
  it('READING_FORMATION stopped: the execution ends SKIPPED / NOT_ELIGIBLE / LEGACY_WRITER_STOPPED before Association, eligibility and every provider',async()=>{const{s}=await run(['READING_FORMATION']);expect(s.enrichment.evaluateAndWriteMemory).toHaveBeenCalled();expect(s.association.prepare).not.toHaveBeenCalled();expect(s.enrichment.evaluateGenerationEligibility).not.toHaveBeenCalled();expect(s.extraction.extract).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','LEGACY_WRITER_STOPPED',1);});
  it('an unanswerable gate stops every present writer (fail-closed): nothing written, no provider asked',async()=>{const{s,understanding}=await run(['INTERPRETATION','RECONCILIATION','CONSOLIDATION','READING_FORMATION']);expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(understanding.prepare).not.toHaveBeenCalled();expect(s.association.prepare).not.toHaveBeenCalled();expect(s.extraction.extract).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','LEGACY_WRITER_STOPPED',1);});
  it('NEGATIVE CONTROL: nothing stopped (LEGACY) - the Memory writer and the capture run exactly as before',async()=>{const{s,understanding}=await run([]);expect(s.enrichment.evaluateAndWriteMemory).toHaveBeenCalledTimes(1);expect(understanding.prepare).toHaveBeenCalledTimes(1);expect(s.enrichment.evaluateGenerationEligibility).toHaveBeenCalled();expect(s.ledger.finish).not.toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','LEGACY_WRITER_STOPPED',1);});
 });
 // ISR-01 Stage 5 (CA-S5-10, R-9; 0291): a person turn has ONE background reading, the plain capture, whoever writes Readings.
 // READING_FORMATION ACTIVE only rests the legacy hypothesis chain and the explicit-statement Memory writer; Readings are the
 // deeper pass's, outside the turn.
 describe('ISR-01 Stage 5: one capture per turn; READING_FORMATION ACTIVE never changes the turn\'s request',()=>{
  const running={id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:'ALLOW',state:'RUNNING',attempt_count:1} as const;
  const gate=(stopped:readonly string[],mode:string)=>({begin:jest.fn().mockResolvedValue({permitted:true,consentState:'GRANTED_CURRENT',epoch:4}),usable:jest.fn().mockResolvedValue([id.session]),evidence:jest.fn().mockResolvedValue('PROCEED'),legacyWriterStops:jest.fn().mockResolvedValue(new Set(stopped)),mode:jest.fn().mockResolvedValue(mode)});
  const capture={items:[],index:[],reaffirmed:[],ended:[],forget:[],corrections:[],audit:[]};
  const plan={message:'m',backlog:[],settle:[],current:[],known:[],recentTurns:[]};
  const run=async(stopped:readonly string[],mode:string,noOp=false)=>{const cognition=gate(stopped,mode);const understanding={prepare:jest.fn().mockResolvedValue(plan),propose:jest.fn().mockResolvedValue(capture)};const s=setup({cognition,understanding} as never);s.ledger.acquire.mockResolvedValueOnce(running);if(noOp)s.ledger.completeUnderstandingCapture.mockResolvedValueOnce('NO_OP');await expect(s.service.dispatch(JSON.stringify(event('2.0','ALLOW')))).resolves.toBe(true);return{s,understanding};};
  // 0291 (1.7): the message that asked for a deletion is still read for the rest of what it says - by the shared capture alone.
  const forgetting=async(over:{evidence?:string;asked?:boolean;stopped?:string[];complete?:()=>Promise<unknown>;plan?:object}={})=>{
   const asked=jest.fn().mockResolvedValue(over.asked??true);const cognition={...gate(over.stopped??[],'LEGACY'),evidence:jest.fn().mockResolvedValue(over.evidence??'DISCARD_CONSENT_CHANGED'),askedDeletionCapture:asked};
   const understanding={prepare:jest.fn().mockResolvedValue({...plan,forgetHandled:true,...over.plan}),propose:jest.fn().mockResolvedValue(capture)};const s=setup({cognition,understanding} as never);s.ledger.acquire.mockResolvedValueOnce(running);
   if(over.complete)s.ledger.completeUnderstandingCapture.mockImplementationOnce(over.complete as never);const acked=await s.service.dispatch(JSON.stringify(event('2.0','ALLOW')));return{s,understanding,asked,acked};};
  it('a message whose own forget was executed: the capture runs, no other writer or provider begins, the end is not a discard',async()=>{
   const{s,understanding,asked,acked}=await forgetting();
   expect(acked).toBe(true);expect(asked).toHaveBeenCalledWith(id.user,id.turn);expect(understanding.propose).toHaveBeenCalledTimes(1);expect(s.ledger.completeUnderstandingCapture).toHaveBeenCalledTimes(1);
   expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.extraction.extract).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','LEGACY_WRITER_STOPPED',1);
  });
  it.each([[{asked:false}],[{evidence:'DISCARD_NOT_PERMITTED'}],[{evidence:'DISCARD_SUPPRESSED'}],[{evidence:'UNAVAILABLE'}]])('anything else keeps the whole refusal: %j',async(over)=>{
   const{s,understanding}=await forgetting(over);
   expect(understanding.prepare).not.toHaveBeenCalled();expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','ELIGIBILITY_CONSENT_NOT_PERMITTED',1);
  });
  it('a deletion confirmed while its message was being read: what was read is discarded and the message is read again; another message\'s deletion is not',async()=>{
   const refused=async()=>{noteCognitionDiscardIdentity('PT409','COGNITION_KNOWLEDGE_DISCARDED');throw new PostResponseDatabaseError('post-response write refused','REFUSED');};
   const own=await forgetting({evidence:'PROCEED',stopped:['READING_FORMATION'],complete:refused});
   expect(own.acked).toBe(false);expect(own.s.ledger.finish).not.toHaveBeenCalled();
   const other=await forgetting({evidence:'PROCEED',stopped:['READING_FORMATION'],complete:refused,plan:{forgetHandled:false}});
   expect(other.acked).toBe(true);expect(other.s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','COGNITION_KNOWLEDGE_DISCARDED',1);
  });
  it('READING_FORMATION ACTIVE: the plain capture, once, committed by the one capture command; the pattern Memory writer rests and the legacy Reading chain stays stopped',async()=>{
   const{s,understanding}=await run(['READING_FORMATION'],'ACTIVE');
   expect(understanding.prepare).toHaveBeenCalledTimes(1);expect(understanding.propose).toHaveBeenCalledTimes(1);
   expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
   expect(s.ledger.claim).toHaveBeenCalledWith(id.execution,'UNDERSTANDING_CAPTURE_PROVIDER',1);
   expect(s.ledger.completeUnderstandingCapture.mock.calls).toEqual([[id.execution,capture,1]]);
   expect(s.association.prepare).not.toHaveBeenCalled();expect(s.extraction.extract).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','LEGACY_WRITER_STOPPED',1);});
  it.each([[[],'LEGACY'],[['READING_FORMATION'],'HELD']] as const)('stopped %j, mode %s: the same capture, and the present Memory writer as before',async(stopped,mode)=>{
   const{s,understanding}=await run(stopped,mode);
   expect(understanding.propose).toHaveBeenCalledTimes(1);expect(s.enrichment.evaluateAndWriteMemory).toHaveBeenCalledTimes(1);
   expect(s.ledger.completeUnderstandingCapture.mock.calls).toEqual([[id.execution,capture,1]]);});
  it('Memory capture held (CONSOLIDATION stopped): no capture, no provider',async()=>{
   const{understanding}=await run(['CONSOLIDATION','READING_FORMATION'],'ACTIVE');
   expect(understanding.prepare).not.toHaveBeenCalled();expect(understanding.propose).not.toHaveBeenCalled();});
  it('a lost claim (the command answers NO_OP) acknowledges without completing',async()=>{
   const{s}=await run(['READING_FORMATION'],'ACTIVE',true);expect(s.ledger.finish).not.toHaveBeenCalled();});
 });
 it.each(['GUIDED','BLOCK']as const)('skips %s before enrichment',async safety=>{const s=setup();s.ledger.acquire.mockResolvedValueOnce({id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:safety,state:'RUNNING',attempt_count:1});await s.service.dispatch(JSON.stringify(event('2.0',safety)));expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','SAFETY_SKIPPED','SAFETY',1);expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();});
 // RE-ANCHORED by CTKL-01 C-16 (0224): a CLAIMED effect an EARLIER attempt holds is recovered once (see the C-16 block); a
 // claim this attempt cannot have been interrupted on (no earlier holder: the fixture's attempt 1 holds nothing older) stays
 // the integrity quarantine before any work.
 it.each(['MEMORY_WRITE','INTENT_PROVIDER','ASSOCIATION_PROVIDER']as const)('quarantines a redelivery with an indeterminate claimed %s effect',async effectKey=>{const s=setup({effects:[{effect_key:effectKey,state:'CLAIMED'}]});await s.service.dispatch(JSON.stringify(event()));expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','EFFECT_RECOVERY',1);expect(s.enrichment.readCanonicalSourceTurn).not.toHaveBeenCalled();expect(s.ledger.claim).not.toHaveBeenCalled();expect(s.extraction.extract).not.toHaveBeenCalled();expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();});
 it('claims Memory once and durably records SKIP before continuing',async()=>{const s=setup();await s.service.dispatch(JSON.stringify(event()));expect(s.ledger.claim).toHaveBeenCalledWith(id.execution,'MEMORY_WRITE',1);expect(s.ledger.completeMemory).toHaveBeenCalledWith(id.execution,{decision:'SKIP',reason:'NO_SUPPORTED_EXPLICIT_PATTERN'},1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
 it('completes a prepared fresh-Evidence association through the typed durable result and calls the provider once',async()=>{const s=setup(),snapshot={contractVersion:1,freshEvidence:{evidenceId:`memory:${id.execution}`,evidenceKind:'USER_STATED_FACT',statement:'fact',source:'USER_STATED'},candidateHypotheses:[{hypothesisId:id.event,hypothesisVersion:1,statement:'candidate',type:'CAUSAL',domain:'GENERAL',scope:`CONVERSATION_SESSION:${id.session}`,assumptions:[],disconfirmingConditions:[],alreadySupporting:false,alreadyContradicting:false}],maxAssociationCount:4}as const;s.enrichment.evaluateAndWriteMemory.mockResolvedValueOnce({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`});s.association.prepare.mockResolvedValueOnce({status:'PREPARED',snapshot}as never);s.association.proposeAndAuthorize.mockResolvedValueOnce({status:'NO_ASSOCIATION'}as never);await s.service.dispatch(JSON.stringify(event()));expect(s.ledger.claim).toHaveBeenCalledWith(id.execution,'ASSOCIATION_PROVIDER',1);expect(s.association.proposeAndAuthorize).toHaveBeenCalledTimes(1);expect(s.ledger.completeAssociation).toHaveBeenCalledWith(id.execution,{code:'NO_ASSOCIATION'},1);});
 it('persists the exact authorized command batch through the typed durable completion',async()=>{const s=setup(),commands=[{hypothesisId:id.user,expectedVersion:7,evidenceId:`memory:${id.execution}`,evidenceRole:'SUPPORTING' as const},{hypothesisId:id.turn,expectedVersion:2,evidenceId:`memory:${id.execution}`,evidenceRole:'CONTRADICTING' as const}];s.enrichment.evaluateAndWriteMemory.mockResolvedValueOnce({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`});s.association.prepare.mockResolvedValueOnce({status:'PREPARED',snapshot:{} as never});s.association.proposeAndAuthorize.mockResolvedValueOnce({status:'AUTHORIZED',commands}as never);await s.service.dispatch(JSON.stringify(event()));expect(s.association.proposeAndAuthorize).toHaveBeenCalledTimes(1);expect(s.ledger.completeAssociation).toHaveBeenCalledWith(id.execution,{code:'AUTHORIZED_COMMANDS',commands},1);expect(s.enrichment.applyAuthorizedHypothesisUpdate).not.toHaveBeenCalled();});
 it('does not claim or call the provider for EMPTY preparation',async()=>{const s=setup();s.enrichment.evaluateAndWriteMemory.mockResolvedValueOnce({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`});s.association.prepare.mockResolvedValueOnce({status:'EMPTY',reason:'NO_SAME_SESSION_HYPOTHESES'});await s.service.dispatch(JSON.stringify(event()));expect(s.ledger.claim).not.toHaveBeenCalledWith(id.execution,'ASSOCIATION_PROVIDER',1);expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();});
 it('recovers a completed valid durable association result on redelivery without a provider call',async()=>{for(const assoc of[{result_code:'NO_ASSOCIATION',result_reference:null,result_payload:null},{result_code:'AUTHORIZED_COMMANDS',result_reference:null,result_payload:[{hypothesisId:id.user,expectedVersion:4,evidenceId:`memory:${id.execution}`,evidenceRole:'SUPPORTING'}]}]){const s=setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'FRESH_EVIDENCE_CREATED',result_reference:`memory:${id.execution}`,result_payload:null},{effect_key:'ASSOCIATION_PROVIDER',state:'COMPLETED',...assoc}as never]});await s.service.dispatch(JSON.stringify(event()));expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.association.prepare).not.toHaveBeenCalled();expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();
  // A2.3c consumes recovered AUTHORIZED_COMMANDS only through the ONE managed
  // database command - the process-level update boundary is never dispatched.
  expect(s.enrichment.applyAuthorizedHypothesisUpdate).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);}});
 it('quarantines a legacy completed association effect that has no durable result instead of continuing',async()=>{const s=setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'FRESH_EVIDENCE_CREATED',result_reference:`memory:${id.execution}`,result_payload:null},{effect_key:'ASSOCIATION_PROVIDER',state:'COMPLETED',result_code:null,result_reference:null,result_payload:null}]});await s.service.dispatch(JSON.stringify(event()));expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.association.prepare).not.toHaveBeenCalled();expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_RECOVERY',1);});
 it('quarantines a completed association effect when no durable fresh Memory evidence exists',async()=>{const s=setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'NO_FRESH_EVIDENCE',result_reference:null,result_payload:null},{effect_key:'ASSOCIATION_PROVIDER',state:'COMPLETED',result_code:'NO_ASSOCIATION',result_reference:null,result_payload:null}]});await s.service.dispatch(JSON.stringify(event()));expect(s.association.prepare).not.toHaveBeenCalled();expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_RECOVERY',1);});
 it.each([{result_code:'AUTHORIZED_COMMANDS',result_reference:null,result_payload:[]},{result_code:'AUTHORIZED_COMMANDS',result_reference:null,result_payload:[{hypothesisId:id.user,expectedVersion:1,evidenceId:`memory:${id.session}`,evidenceRole:'SUPPORTING'}]},{result_code:'AUTHORIZED_COMMANDS',result_reference:null,result_payload:[{hypothesisId:'not-a-uuid',expectedVersion:1,evidenceId:`memory:${id.execution}`,evidenceRole:'SUPPORTING'}]},{result_code:'AUTHORIZED_COMMANDS',result_reference:`memory:${id.execution}`,result_payload:[{hypothesisId:id.user,expectedVersion:1,evidenceId:`memory:${id.execution}`,evidenceRole:'SUPPORTING'}]},{result_code:'NO_ASSOCIATION',result_reference:null,result_payload:[{hypothesisId:id.user,expectedVersion:1,evidenceId:`memory:${id.execution}`,evidenceRole:'SUPPORTING'}]}])('quarantines an invalid completed association durable result without provider replay: %o',async assoc=>{const s=setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'FRESH_EVIDENCE_CREATED',result_reference:`memory:${id.execution}`,result_payload:null},{effect_key:'ASSOCIATION_PROVIDER',state:'COMPLETED',...assoc}as never]});await s.service.dispatch(JSON.stringify(event()));expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_RECOVERY',1);});
 it('recovers durable Memory SKIP after crash without false quarantine or provider call',async()=>{const s=setup();s.enrichment.evaluateGenerationEligibility.mockRejectedValueOnce(new Error('simulated crash'));await expect(s.service.dispatch(JSON.stringify(event()))).rejects.toThrow('simulated crash');expect(s.ledger.completeMemory).toHaveBeenCalledWith(id.execution,{decision:'SKIP',reason:'NO_SUPPORTED_EXPLICIT_PATTERN'},1);s.ledger.effects.mockResolvedValueOnce([{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'NO_FRESH_EVIDENCE',result_reference:null}] as never);s.enrichment.evaluateAndWriteMemory.mockClear();s.ledger.finish.mockClear();await s.service.dispatch(JSON.stringify(event()));expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.association.prepare).not.toHaveBeenCalled();expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
 it('recovers the exact durable Evidence reference after crash without replaying Memory',async()=>{const s=setup();s.enrichment.evaluateAndWriteMemory.mockResolvedValueOnce({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`});s.association.prepare.mockRejectedValueOnce(new Error('simulated crash before Association claim'));await expect(s.service.dispatch(JSON.stringify(event()))).rejects.toThrow('simulated crash before Association claim');expect(s.ledger.completeMemory).toHaveBeenCalledWith(id.execution,expect.objectContaining({evidenceId:`memory:${id.execution}`}),1);s.ledger.effects.mockResolvedValueOnce([{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'FRESH_EVIDENCE_CREATED',result_reference:`memory:${id.execution}`}] as never);s.enrichment.evaluateAndWriteMemory.mockClear();s.association.prepare.mockResolvedValueOnce({status:'PREPARED',snapshot:{} as never});s.association.proposeAndAuthorize.mockResolvedValueOnce({status:'AUTHORIZED',commands:[{hypothesisId:id.user,expectedVersion:3,evidenceId:`memory:${id.execution}`,evidenceRole:'SUPPORTING'}]}as never);await s.service.dispatch(JSON.stringify(event()));expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.association.prepare).toHaveBeenLastCalledWith(expect.anything(),`memory:${id.execution}`);expect(s.association.proposeAndAuthorize).toHaveBeenCalledTimes(1);expect(s.ledger.completeAssociation).toHaveBeenCalledWith(id.execution,{code:'AUTHORIZED_COMMANDS',commands:[{hypothesisId:id.user,expectedVersion:3,evidenceId:`memory:${id.execution}`,evidenceRole:'SUPPORTING'}]},1);});
 it('safely reruns EMPTY preparation after crash without calling the provider',async()=>{const s=setup();s.enrichment.evaluateAndWriteMemory.mockResolvedValueOnce({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`});s.association.prepare.mockResolvedValueOnce({status:'EMPTY',reason:'NO_SAME_SESSION_HYPOTHESES'});s.enrichment.evaluateGenerationEligibility.mockRejectedValueOnce(new Error('simulated crash'));await expect(s.service.dispatch(JSON.stringify(event()))).rejects.toThrow('simulated crash');s.ledger.effects.mockResolvedValueOnce([{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'FRESH_EVIDENCE_CREATED',result_reference:`memory:${id.execution}`}] as never);s.enrichment.evaluateAndWriteMemory.mockClear();s.association.prepare.mockResolvedValueOnce({status:'EMPTY',reason:'NO_SAME_SESSION_HYPOTHESES'});s.ledger.finish.mockClear();await s.service.dispatch(JSON.stringify(event()));expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.association.prepare).toHaveBeenCalledTimes(2);expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
 it.each([{result_code:null,result_reference:null},{result_code:'FRESH_EVIDENCE_CREATED',result_reference:null},{result_code:'NO_FRESH_EVIDENCE',result_reference:`memory:${id.execution}`},{result_code:'FRESH_EVIDENCE_CREATED',result_reference:'memory:invalid'}])('quarantines a legacy or invalid completed Memory result without inference: %o',async result=>{const s=setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',...result}]});await s.service.dispatch(JSON.stringify(event()));expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.association.prepare).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_RECOVERY',1);});
 it('fails closed before provider when recovered Evidence is no longer eligible',async()=>{const s=setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'FRESH_EVIDENCE_CREATED',result_reference:`memory:${id.execution}`}]});s.association.prepare.mockResolvedValueOnce({status:'NOT_AUTHORIZED',reason:'FRESH_EVIDENCE_NOT_ELIGIBLE'});await s.service.dispatch(JSON.stringify(event()));expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','AUTHORITY_REJECTED','ASSOCIATION_PREPARATION',1);});
 // RE-ANCHORED by CTKL-01 C-16: an interrupted provider round trip leaves the claim for the ONE bounded recovery of the next
 // delivery (non-ACK) instead of quarantining every later effect; nothing downstream runs.
 it('an interrupted association provider is left for the bounded recovery before downstream generation or mutation',async()=>{const s=setup();s.enrichment.evaluateAndWriteMemory.mockResolvedValueOnce({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`});s.association.prepare.mockResolvedValueOnce({status:'PREPARED',snapshot:{} as never});s.association.proposeAndAuthorize.mockRejectedValueOnce(new HypothesisEvidenceAssociationProviderError('TIMEOUT'));await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);expect(s.ledger.finish).not.toHaveBeenCalled();expect(s.ledger.completeAssociation).not.toHaveBeenCalled();expect(s.enrichment.evaluateGenerationEligibility).not.toHaveBeenCalled();expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();});
 it('persists the exact canonical authorized intent atomically with completion and only then consumes it',async()=>{const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);await s.service.dispatch(JSON.stringify(event()));expect(s.extraction.extract).toHaveBeenCalledTimes(1);expect(s.ledger.claim).toHaveBeenCalledWith(id.execution,'INTENT_PROVIDER',1);expect(s.ledger.completeIntent).toHaveBeenCalledTimes(1);expect(s.ledger.completeIntent).toHaveBeenCalledWith(id.execution,{status:'AUTHORIZED',intent:intent()},1);expect(s.assembler.assemble).toHaveBeenCalledWith(intent());expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
 it('persists a durable NOT_AUTHORIZED before skipping and carries no provider detail',async()=>{const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'NOT_AUTHORIZED',reason:'PROVIDER_FAILED'} as never);await s.service.dispatch(JSON.stringify(event()));expect(s.extraction.extract).toHaveBeenCalledTimes(1);expect(s.ledger.completeIntent).toHaveBeenCalledWith(id.execution,{status:'NOT_AUTHORIZED',reason:'PROVIDER_FAILED'},1);expect(s.ledger.completeIntent.mock.invocationCallOrder[0]).toBeLessThan(s.ledger.finish.mock.invocationCallOrder[0]);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','INTENT_NOT_AUTHORIZED','INTENT',1);expect(s.assembler.assemble).not.toHaveBeenCalled();});
 it('recovers a durably completed AUTHORIZED intent on redelivery without recalling the provider or false-skipping',async()=>{const s=eligibleRun(setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'NO_FRESH_EVIDENCE',result_reference:null,result_payload:null},intentEffect()]}));await s.service.dispatch(JSON.stringify(event()));expect(s.extraction.extract).not.toHaveBeenCalled();expect(s.ledger.claim).not.toHaveBeenCalledWith(id.execution,'INTENT_PROVIDER',1);expect(s.ledger.completeIntent).not.toHaveBeenCalled();expect(s.assembler.assemble).toHaveBeenCalledWith(intent());expect(s.ledger.finish).not.toHaveBeenCalledWith(id.execution,'SKIPPED','INTENT_NOT_AUTHORIZED','INTENT',1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
 it('replays a durably completed NOT_AUTHORIZED as a deterministic skip without recalling the provider',async()=>{const s=eligibleRun(setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'NO_FRESH_EVIDENCE',result_reference:null,result_payload:null},intentEffect({result_code:'INTENT_NOT_AUTHORIZED',result_payload:null})]}));await s.service.dispatch(JSON.stringify(event()));expect(s.extraction.extract).not.toHaveBeenCalled();expect(s.assembler.assemble).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','INTENT_NOT_AUTHORIZED','INTENT',1);});
 it.each([['a legacy pre-0029 null result',{result_code:null,result_payload:null}],['a malformed authorized payload',{result_payload:{problem:'nope'}}],['a payload recorded for another turn',{result_payload:{...intent(),problem:{...intent().problem,sourceTurnId:'20000000-0000-4000-8000-000000000004'}}}],['an impossible code/payload pairing',{result_code:'INTENT_NOT_AUTHORIZED'}]])('quarantines %s as indeterminate instead of skipping',async(_label,overrides)=>{const s=eligibleRun(setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'NO_FRESH_EVIDENCE',result_reference:null,result_payload:null},intentEffect(overrides as Record<string,unknown>)]}));await s.service.dispatch(JSON.stringify(event()));expect(s.extraction.extract).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','INTENT_RECOVERY',1);expect(s.ledger.finish).not.toHaveBeenCalledWith(id.execution,'SKIPPED','INTENT_NOT_AUTHORIZED','INTENT',1);});
 it('reproduces the pre-0029 false skip and refuses to repeat it',async()=>{const legacy={effect_key:'INTENT_PROVIDER' as const,state:'COMPLETED' as const,result_code:null,result_reference:null,result_payload:null};
  // Pre-0029 the generic result-less RPC completed INTENT_PROVIDER, so a redelivery saw a COMPLETED effect, correctly skipped the provider, and found its local intent gone - the exact durable state below yielded a false SKIPPED / INTENT_NOT_AUTHORIZED.
  const preFixOutcome=(localIntent:{status:string}|undefined)=>!localIntent||localIntent.status!=='AUTHORIZED'?'INTENT_NOT_AUTHORIZED':'COMPLETED';
  expect(preFixOutcome({status:'AUTHORIZED'})).toBe('COMPLETED');expect(preFixOutcome(undefined)).toBe('INTENT_NOT_AUTHORIZED');
  expect(recoverDurableIntentProviderResult(legacy,{session_id:id.session,source_turn_id:id.turn})).toEqual({status:'INDETERMINATE'});
  const s=eligibleRun(setup({effects:[{effect_key:'MEMORY_WRITE',state:'COMPLETED',result_code:'NO_FRESH_EVIDENCE',result_reference:null,result_payload:null},legacy]}));await s.service.dispatch(JSON.stringify(event()));
  expect(s.extraction.extract).not.toHaveBeenCalled();expect(s.ledger.finish).not.toHaveBeenCalledWith(id.execution,'SKIPPED','INTENT_NOT_AUTHORIZED','INTENT',1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','INTENT_RECOVERY',1);});
 it('an interrupted intent provider writes no durable result and is left for the bounded recovery (non-ACK)',async()=>{const s=eligibleRun(setup());s.extraction.extract.mockRejectedValue(lostRoundTrip());await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);expect(s.ledger.completeIntent).not.toHaveBeenCalled();expect(s.ledger.finish).not.toHaveBeenCalled();});
 it('quarantines failed post-provider reauthorization before downstream generation or mutation',async()=>{const s=setup();s.enrichment.evaluateAndWriteMemory.mockResolvedValueOnce({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`});s.association.prepare.mockResolvedValueOnce({status:'PREPARED',snapshot:{} as never});s.association.proposeAndAuthorize.mockResolvedValueOnce({status:'NOT_AUTHORIZED',reason:'TARGET_OUT_OF_UNIVERSE'}as never);await s.service.dispatch(JSON.stringify(event()));expect(s.ledger.completeAssociation).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_PROVIDER',1);expect(s.enrichment.evaluateGenerationEligibility).not.toHaveBeenCalled();expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();});

 describe('Finding 08 - durable sequential generation',()=>{
  const secondId='10000000-0000-4000-8000-00000000000b';
  // T-03C R2: the server-built subject-grounding universe is read BEFORE the
 // Candidate claim and handed to the one provider stage; a universe failure
 // claims nothing, calls no provider and returns non-terminal.
 it('builds the subject-grounding universe before the Candidate claim, passes it to the provider stage, and claims nothing when it fails',async()=>{
  const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
  const universe={executionId:id.execution,frontierSp:5,entries:[{handle:'22d3c5d1-02cc-55e5-97c8-7b5563e5332f',subjectText:'أحمد',startedSp:3,lastAttentionSp:5}]};
  s.ledger.buildSubjectGroundingUniverse.mockResolvedValue({status:'ESTABLISHED',universe} as never);
  await s.service.dispatch(JSON.stringify(event()));
  expect(s.ledger.buildSubjectGroundingUniverse).toHaveBeenCalledWith(id.execution);
  const candidateClaim=(s.ledger.claim as jest.Mock).mock.calls.findIndex(call=>call[1]==='CANDIDATE_PROVIDER');
  expect(candidateClaim).toBeGreaterThanOrEqual(0);
  expect(s.ledger.buildSubjectGroundingUniverse.mock.invocationCallOrder[0]).toBeLessThan((s.ledger.claim as jest.Mock).mock.invocationCallOrder[candidateClaim]);
  expect(s.enrichment.generateHypothesisCandidatePlan.mock.calls[0][4]).toEqual(universe);
  const failing=eligibleRun(setup());failing.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
  failing.ledger.buildSubjectGroundingUniverse.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
  await expect(failing.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
  expect((failing.ledger.claim as jest.Mock).mock.calls.some(call=>call[1]==='CANDIDATE_PROVIDER')).toBe(false);
  expect(failing.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();
  expect(failing.ledger.finish).not.toHaveBeenCalled();
 });
 // T-03C R3 (CF-01): a worker that arrives before its source finalized
 // exchange finished FINAL semantic establishment has no causal frontier. The
 // stable technical condition is NOT collapsed into an empty universe and NOT
 // into a database failure: nothing is claimed, no provider budget slot is
 // spent, no provider is called, no execution is finished, and the dispatch
 // returns non-terminal so the existing bounded delivery policy retries.
 it('spends no provider budget and calls no provider while the source causal semantic frontier is not established',async()=>{
  const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
  s.ledger.buildSubjectGroundingUniverse.mockResolvedValue({status:'SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED'} as never);
  await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
  expect(s.ledger.buildSubjectGroundingUniverse).toHaveBeenCalledWith(id.execution);
  expect((s.ledger.claim as jest.Mock).mock.calls.some(call=>call[1]==='CANDIDATE_PROVIDER')).toBe(false);
  expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();
  expect(s.ledger.completeCandidateProvider).not.toHaveBeenCalled();
  expect(s.ledger.finish).not.toHaveBeenCalled();
  expect((s.budgetTelemetry.recordPostResponseProviderBudget as jest.Mock).mock.calls.some(call=>call[0]==='CANDIDATE_PROVIDER')).toBe(false);
 });
 // CTKL-01 AEA Addendum A-4: the same check is the safety net when the consumer dispatches with the frontier FINAL
 // (readiness answered NEVER, the permanent failure): every frontier-independent stage has run as today, and the execution
 // ends SKIPPED with the honest FRONTIER_NOT_ESTABLISHED at stage FRONTIER_NEVER - no provider, no claim.
 it.each(['FRONTIER_NEVER'] as const)('with the frontier final (%s) a still-unestablished frontier ends the execution SKIPPED / FRONTIER_NOT_ESTABLISHED after the frontier-independent stages',async stage=>{
  const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
  s.ledger.buildSubjectGroundingUniverse.mockResolvedValue({status:'SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED'} as never);
  await expect(s.service.dispatch(JSON.stringify(event()),{frontierFinal:stage})).resolves.toBe(true);
  expect(s.ledger.finish).toHaveBeenCalledTimes(1);
  expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','FRONTIER_NOT_ESTABLISHED',stage,1);
  expect(s.extraction.extract).toHaveBeenCalledTimes(1);
  expect(s.ledger.buildSubjectGroundingUniverse).toHaveBeenCalledWith(id.execution);
  expect((s.ledger.claim as jest.Mock).mock.calls.some(call=>call[1]==='CANDIDATE_PROVIDER')).toBe(false);
  expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();
  expect((s.budgetTelemetry.recordPostResponseProviderBudget as jest.Mock).mock.calls.some(call=>call[0]==='CANDIDATE_PROVIDER')).toBe(false);
 });
 it('with the frontier final, a frontier the builder finds ESTABLISHED by then proceeds normally (no SKIPPED)',async()=>{
  const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
  await s.service.dispatch(JSON.stringify(event()),{frontierFinal:'FRONTIER_NEVER'});
  expect(s.enrichment.generateHypothesisCandidatePlan).toHaveBeenCalledTimes(1);
  expect((s.ledger.finish as jest.Mock).mock.calls.some(call=>call[2]==='FRONTIER_NOT_ESTABLISHED')).toBe(false);
 });
 // The Product Owner's clarification of 2026-12-05: a NOT_ESTABLISHED wait at its ceiling is recoverable, never final -
 // FRONTIER_WAIT_CEILING (or any other value) is not a flag, and the unestablished frontier stays non-terminal.
 it.each(['FRONTIER_WAIT_CEILING','FRONTIER_SOMETIME'])('%s is not a frontier-final flag: the unestablished frontier stays non-terminal, as without it',async value=>{
  const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
  s.ledger.buildSubjectGroundingUniverse.mockResolvedValue({status:'SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED'} as never);
  await expect(s.service.dispatch(JSON.stringify(event()),{frontierFinal:value as never})).resolves.toBe(false);
  expect(s.ledger.finish).not.toHaveBeenCalled();
 });
 it('persists the exact typed candidate plan, runs the one atomic persistence command, and hands generation Confidence to the managed batch',async()=>{const s=eligibleRun(setup({confidence:confidenceBatchEffect([confidenceReceipt(durableCandidate().hypothesisId,1,evaluationId.first),confidenceReceipt(secondId,2,evaluationId.second)])}));s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);const plan={code:'VALIDATED_CANDIDATES' as const,candidates:[durableCandidate(),durableCandidate({hypothesisId:secondId,statement:'A second distinct statement.'})],subjectGroundings:[{hypothesisId:durableCandidate().hypothesisId,handles:[]},{hypothesisId:secondId,handles:[]}]};s.enrichment.generateHypothesisCandidatePlan.mockResolvedValue(plan as never);await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.generateHypothesisCandidatePlan).toHaveBeenCalledTimes(1);expect(s.ledger.claim).toHaveBeenCalledWith(id.execution,'CANDIDATE_PROVIDER',1);expect(s.ledger.completeCandidateProvider).toHaveBeenCalledWith(id.execution,plan,1);expect(s.ledger.claim).toHaveBeenCalledWith(id.execution,'HYPOTHESIS_PERSISTENCE',1);expect(s.ledger.persistHypothesisGeneration).toHaveBeenCalledTimes(1);expect(s.ledger.persistHypothesisGeneration).toHaveBeenCalledWith(id.execution,1);
   // Generation Confidence is ONE managed database command carrying only the
   // execution identity: no application per-target loop, no generic claim and
   // no generic completion exist any more.
   expect(s.ledger.executeConfidenceBatch).toHaveBeenCalledTimes(1);expect(s.ledger.executeConfidenceBatch).toHaveBeenCalledWith(id.execution,1);expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();expect(s.ledger.claim).not.toHaveBeenCalledWith(id.execution,'CONFIDENCE_BATCH',1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('completes a NO_ACCEPTED_CANDIDATES plan through the typed command and still runs the durable no-op persistence',async()=>{const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.completeCandidateProvider).toHaveBeenCalledWith(id.execution,{code:'NO_ACCEPTED_CANDIDATES'},1);expect(s.ledger.persistHypothesisGeneration).toHaveBeenCalledWith(id.execution,1);expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('an interrupted candidate provider fabricates no result and is left for the bounded recovery (non-ACK)',async()=>{const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);s.enrichment.generateHypothesisCandidatePlan.mockRejectedValue(new HypothesisCandidateGeneratorError('TIMEOUT'));await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.completeCandidateProvider).not.toHaveBeenCalled();expect(s.ledger.persistHypothesisGeneration).not.toHaveBeenCalled();expect(s.ledger.finish).not.toHaveBeenCalled();});
  it('recovers a completed typed candidate plan and continues to atomic persistence with zero provider calls',async()=>{const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateEffect()],confidence:singleTargetConfidence()}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.ledger.completeCandidateProvider).not.toHaveBeenCalled();expect(s.ledger.claim).toHaveBeenCalledWith(id.execution,'HYPOTHESIS_PERSISTENCE',1);expect(s.ledger.persistHypothesisGeneration).toHaveBeenCalledWith(id.execution,1);expect(s.ledger.executeConfidenceBatch).toHaveBeenCalledWith(id.execution,1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('recovers a durable NO_ACCEPTED_CANDIDATES without a provider call or a Hypothesis write',async()=>{const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateEffect({result_code:'NO_ACCEPTED_CANDIDATES',result_payload:null})]}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.ledger.persistHypothesisGeneration).toHaveBeenCalledWith(id.execution,1);expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it.each([['a legacy pre-0033 null candidate result',{result_code:null,result_payload:null}],['a non-array payload',{result_payload:{}}],['a plan bound to another domain',{result_payload:[durableCandidate({domain:'WORK'})]}],['a plan bound to another scope',{result_payload:[durableCandidate({scope:'CONVERSATION_SESSION:20000000-0000-4000-8000-000000000003'})]}],['Evidence outside the durable Intent set',{result_payload:[durableCandidate({supportingEvidenceIds:[`memory:${id.user}`]})]}],['an impossible code/payload pairing',{result_code:'NO_ACCEPTED_CANDIDATES'}]])('quarantines %s as indeterminate without provider replay',async(_label,overrides)=>{const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateEffect(overrides as Record<string,unknown>)]}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.ledger.persistHypothesisGeneration).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','CANDIDATE_RECOVERY',1);});
  it('reproduces the pre-0033 lost accepted set and refuses to repeat it',async()=>{
   // Pre-0033 both generation effects completed generically with no result, so a redelivery saw them COMPLETED, correctly refused to replay, and found its local accepted IDs gone - Confidence silently received accepted=[].
   const preFixAccepted=(local:readonly{id:string}[]|undefined)=>local??[];
   expect(preFixAccepted(undefined)).toEqual([]);expect(preFixAccepted([{id:secondId}])).toEqual([{id:secondId}]);
   const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateEffect({result_code:null,result_payload:null}),persistenceEffect({result_code:null,result_payload:null})]}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();expect(s.ledger.finish).not.toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','CANDIDATE_RECOVERY',1);});
  it('recovers the exact persisted Hypothesis IDs on redelivery with zero writes and zero provider calls',async()=>{const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateEffect(),persistenceEffect()],confidence:singleTargetConfidence()}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.ledger.claim).not.toHaveBeenCalledWith(id.execution,'CANDIDATE_PROVIDER',1);expect(s.ledger.claim).not.toHaveBeenCalledWith(id.execution,'HYPOTHESIS_PERSISTENCE',1);expect(s.ledger.persistHypothesisGeneration).not.toHaveBeenCalled();
   // The recovered accepted set is the exact durable persisted-ID list, never an empty fallback, and the managed batch is what consumes it.
   expect(s.ledger.executeConfidenceBatch).toHaveBeenCalledWith(id.execution,1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it.each([['a legacy null persistence result',candidateEffect(),{result_code:null,result_payload:null}],['an ID list from another plan',candidateEffect(),{result_payload:[secondId]}],['a reordered ID list',candidateEffect({result_payload:[durableCandidate(),durableCandidate({hypothesisId:secondId,statement:'A second distinct statement.'})]}),{result_payload:[secondId,durableCandidate().hypothesisId]}],['NO_HYPOTHESES_PERSISTED paired with a validated plan',candidateEffect(),{result_code:'NO_HYPOTHESES_PERSISTED',result_payload:null}],['HYPOTHESES_PERSISTED paired with an empty plan',candidateEffect({result_code:'NO_ACCEPTED_CANDIDATES',result_payload:null}),{}]])('quarantines %s as a candidate/persistence mismatch',async(_label,candidateRow,persistenceOverrides)=>{const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateRow as never,persistenceEffect(persistenceOverrides as Record<string,unknown>)]}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_PERSISTENCE_RECOVERY',1);});
  it('quarantines a completed persistence whose candidate effect never completed',async()=>{const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),persistenceEffect()]}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.ledger.persistHypothesisGeneration).not.toHaveBeenCalled();expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_PERSISTENCE_RECOVERY',1);});
  it('an interrupted atomic persistence leaves the rollback to the database and the claim to the bounded recovery',async()=>{const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateEffect()]}));s.ledger.persistHypothesisGeneration.mockRejectedValue(lostRoundTrip());await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();expect(s.ledger.finish).not.toHaveBeenCalled();});
 });

 describe('HIM Runtime Consumption v1 - fresh-path HIM before Candidate claim',()=>{
  const claimOrder=(s:ReturnType<typeof setup>,key:string)=>{const index=(s.ledger.claim as jest.Mock).mock.calls.findIndex(call=>call[1]===key);return index===-1?undefined:(s.ledger.claim as jest.Mock).mock.invocationCallOrder[index];};
  it('reads canonical HIM BEFORE claiming CANDIDATE_PROVIDER and passes the minimized context into the one provider call',async()=>{
   const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.readHimHypothesisGenerationContext).toHaveBeenCalledTimes(1);
   const himOrder=(s.enrichment.readHimHypothesisGenerationContext as jest.Mock).mock.invocationCallOrder[0];
   expect(himOrder).toBeLessThan(claimOrder(s,'CANDIDATE_PROVIDER')!);
   expect(himOrder).toBeLessThan((s.enrichment.generateHypothesisCandidatePlan as jest.Mock).mock.invocationCallOrder[0]);
   expect(s.enrichment.generateHypothesisCandidatePlan).toHaveBeenCalledTimes(1);
   expect(s.enrichment.generateHypothesisCandidatePlan).toHaveBeenCalledWith(expect.anything(),expect.anything(),expect.anything(),himContext(),expect.objectContaining({executionId:id.execution}));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('returns non-terminal on HIM read failure with zero Candidate claim, zero provider call, and zero fabricated state',async()=>{
   const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
   (s.enrichment.readHimHypothesisGenerationContext as jest.Mock).mockRejectedValue(new Error('BACKGROUND_INTELLIGENCE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(claimOrder(s,'CANDIDATE_PROVIDER')).toBeUndefined();
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();
   expect(s.ledger.completeCandidateProvider).not.toHaveBeenCalled();
   expect(s.ledger.finish).not.toHaveBeenCalled();});
  it('proceeds through a valid EMPTY HIM snapshot as three explicit UNKNOWN metrics with exactly one provider call',async()=>{
   const s=eligibleRun(setup());s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
   (s.enrichment.readHimHypothesisGenerationContext as jest.Mock).mockResolvedValue(emptyHimContext());
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.generateHypothesisCandidatePlan).toHaveBeenCalledTimes(1);
   const passed=(s.enrichment.generateHypothesisCandidatePlan as jest.Mock).mock.calls[0][3];
   expect(passed.metrics).toHaveLength(3);
   expect(passed.metrics.every((metric:{knowledgeState:string;ordinalCategory:null})=>metric.knowledgeState==='UNKNOWN'&&metric.ordinalCategory===null)).toBe(true);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('recovers a durably completed Candidate with ZERO HIM read and ZERO provider replay',async()=>{
   const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateEffect()],confidence:singleTargetConfidence()}));
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.readHimHypothesisGenerationContext).not.toHaveBeenCalled();
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('performs ZERO HIM reads on the post-persistence Confidence resume',async()=>{
   const s=eligibleRun(setup({effects:[intentEffect(),candidateEffect(),persistenceEffect()],confidence:singleTargetConfidence()}));
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.readHimHypothesisGenerationContext).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('performs ZERO HIM reads on duplicate delivery of a terminal execution',async()=>{
   const s=setup({state:'COMPLETED',effects:[intentEffect(),candidateEffect(),persistenceEffect(),singleTargetConfidence()]});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.enrichment.readHimHypothesisGenerationContext).not.toHaveBeenCalled();});
 });

 describe('A2.3c - automatic hypothesis update batch',()=>{
  it('consumes recovered AUTHORIZED_COMMANDS exactly once through the ONE managed command with generated identities only',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect()]});await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeHypothesisUpdateBatch).toHaveBeenCalledTimes(1);
   const[executionId,invocationIds]=(s.ledger.executeHypothesisUpdateBatch as jest.Mock).mock.calls[0];
   expect(executionId).toBe(id.execution);
   expect(invocationIds).toHaveLength(1);
   expect(invocationIds[0].updateId).toMatch(/^[0-9a-f-]{36}$/);
   expect(invocationIds[0].confidenceEvaluationId).toMatch(/^[0-9a-f-]{36}$/);
   expect(invocationIds[0].updateId).not.toBe(invocationIds[0].confidenceEvaluationId);
   // The managed effect is never ordinary-claimed, no process-level update
   // boundary runs, no provider is replayed, and no token path exists.
   expect(s.ledger.claim).not.toHaveBeenCalledWith(id.execution,'HYPOTHESIS_UPDATE_BATCH',1);
   expect(s.enrichment.applyAuthorizedHypothesisUpdate).not.toHaveBeenCalled();
   expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
  it('runs the automatic update batch BEFORE the generation candidate provider',async()=>{const s=eligibleRun(setup({effects:[memoryWriteEffect(),associationEffect()]}));s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeHypothesisUpdateBatch).toHaveBeenCalledTimes(1);
   expect((s.ledger.executeHypothesisUpdateBatch as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan((s.enrichment.generateHypothesisCandidatePlan as jest.Mock).mock.invocationCallOrder[0]);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('recovers a completed valid UPDATES_APPLIED batch with zero mutation, Confidence or provider calls',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect(),updateBatchEffect()]});await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeHypothesisUpdateBatch).not.toHaveBeenCalled();
   expect(s.enrichment.applyAuthorizedHypothesisUpdate).not.toHaveBeenCalled();
   expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();
   expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
  it('quarantines a completed UPDATES_REJECTED batch with zero replay',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect(),updateBatchEffect({result_code:'UPDATES_REJECTED',result_payload:null})]});await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeHypothesisUpdateBatch).not.toHaveBeenCalled();expect(s.enrichment.applyAuthorizedHypothesisUpdate).not.toHaveBeenCalled();expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_UPDATE_BATCH_RECOVERY',1);});
  it.each([['a legacy null result',{result_code:null,result_payload:null}],['a receipt for another command',{result_payload:[updateReceipt({hypothesisId:id.turn})]}],['a reordered/short receipt list',{result_payload:[]}],['a wrong after version',{result_payload:[updateReceipt({afterVersion:6})]}],['an invalid confidence status',{result_payload:[updateReceipt({confidenceStatus:'DONE'})]}]])('quarantines %s as an indeterminate batch without replay',async(_label,overrides)=>{const s=setup({effects:[memoryWriteEffect(),associationEffect(),updateBatchEffect(overrides as Record<string,unknown>)]});await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeHypothesisUpdateBatch).not.toHaveBeenCalled();expect(s.enrichment.applyAuthorizedHypothesisUpdate).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_UPDATE_BATCH_RECOVERY',1);});
  it('performs zero mutations for NO_ASSOCIATION and continues to generation',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect({result_code:'NO_ASSOCIATION',result_payload:null})]});await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeHypothesisUpdateBatch).not.toHaveBeenCalled();expect(s.enrichment.applyAuthorizedHypothesisUpdate).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
  it('quarantines a completed update batch that coexists with NO_ASSOCIATION',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect({result_code:'NO_ASSOCIATION',result_payload:null}),updateBatchEffect()]});await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeHypothesisUpdateBatch).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_UPDATE_BATCH_RECOVERY',1);});
  it('reconciles an ambiguous managed-RPC outcome from durable state: committed UPDATES_APPLIED continues',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect()]});s.ledger.executeHypothesisUpdateBatch.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   (s.ledger.effects as jest.Mock).mockResolvedValueOnce([memoryWriteEffect(),associationEffect()]).mockResolvedValueOnce([memoryWriteEffect(),associationEffect(),updateBatchEffect()]);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.executeHypothesisUpdateBatch).toHaveBeenCalledTimes(1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
  it('reconciles an ambiguous outcome into quarantine when the durable batch is UPDATES_REJECTED',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect()]});s.ledger.executeHypothesisUpdateBatch.mockResolvedValue(false);
   (s.ledger.effects as jest.Mock).mockResolvedValueOnce([memoryWriteEffect(),associationEffect()]).mockResolvedValueOnce([memoryWriteEffect(),associationEffect(),updateBatchEffect({result_code:'UPDATES_REJECTED',result_payload:null})]);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_UPDATE_BATCH_RECOVERY',1);});
  it('quarantines an impossible persisted CLAIMED managed effect found on reconciliation',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect()]});s.ledger.executeHypothesisUpdateBatch.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   (s.ledger.effects as jest.Mock).mockResolvedValueOnce([memoryWriteEffect(),associationEffect()]).mockResolvedValueOnce([memoryWriteEffect(),associationEffect(),{effect_key:'HYPOTHESIS_UPDATE_BATCH',state:'CLAIMED',result_code:null,result_reference:null,result_payload:null}]);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_UPDATE_BATCH',1);});
  it('returns false for an unresolved transport outcome with no durable batch, allowing redelivery',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect()]});s.ledger.executeHypothesisUpdateBatch.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.finish).not.toHaveBeenCalled();});
  it('returns false when the ledger reread itself is unavailable',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect()]});s.ledger.executeHypothesisUpdateBatch.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   (s.ledger.effects as jest.Mock).mockResolvedValueOnce([memoryWriteEffect(),associationEffect()]).mockRejectedValueOnce(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.finish).not.toHaveBeenCalled();});
 });

 describe('QAN-AUD-06 - managed generation Confidence batch',()=>{
  const otherId='10000000-0000-4000-8000-00000000000b';
  const generatedId=durableCandidate().hypothesisId;
  // A still-RUNNING redelivery whose generation persistence is already durably
  // complete. There is deliberately NO Memory effect in this fixture: if the
  // resume path ever re-entered the upstream stages the Memory write would run.
  const resumed=()=>[intentEffect(),candidateEffect(),persistenceEffect()];
  const legacyConfidence=()=>({effect_key:'CONFIDENCE_BATCH',state:'COMPLETED',result_code:null,result_reference:null,result_payload:null});

  it('reproduces the pre-0035 swallowed per-target failure and refuses to repeat it',async()=>{
   // Pre-0035 the dispatcher looped the accepted IDs with an empty catch, so a
   // failed target still resolved the work callback, the generic effect became
   // COMPLETED and the execution terminalized COMPLETED - durable success for a
   // Hypothesis that never got its Confidence snapshot.
   const preFixBatchCompleted=async(targets:readonly string[],failing:string)=>{for(const target of targets){try{if(target===failing)throw new Error('confidence failed');}catch{/* swallowed */}}return true;};
   expect(await preFixBatchCompleted([generatedId,otherId],otherId)).toBe(true);
   const s=eligibleRun(setup({effects:resumed(),confidence:null}));s.ledger.executeConfidenceBatch.mockResolvedValue('RETRY_PENDING' as never);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.finish).not.toHaveBeenCalled();});

  it('terminalizes normally on a typed CONFIDENCE_BATCH_EVALUATED result',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:singleTargetConfidence()}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeConfidenceBatch).toHaveBeenCalledTimes(1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  it('terminalizes normally on a typed NO_CONFIDENCE_TARGETS result',async()=>{const s=eligibleRun(setup({effects:[intentEffect(),candidateEffect({result_code:'NO_ACCEPTED_CANDIDATES',result_payload:null}),persistenceEffect({result_code:'NO_HYPOTHESES_PERSISTED',result_payload:null})]}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeConfidenceBatch).toHaveBeenCalledWith(id.execution,1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  it('quarantines fail-closed on a QUARANTINED command status',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:null}));s.ledger.executeConfidenceBatch.mockResolvedValue('QUARANTINED' as never);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','CONFIDENCE_BATCH',1);});

  it('recovers a durably completed typed batch with zero Confidence replay',async()=>{const s=eligibleRun(setup({effects:[...resumed(),singleTargetConfidence()]}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeConfidenceBatch).not.toHaveBeenCalled();expect(s.enrichment.evaluateHypothesisConfidence).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  it('quarantines a legacy pre-0035 completed Confidence result instead of inferring success',async()=>{const s=eligibleRun(setup({effects:[...resumed(),legacyConfidence()]}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeConfidenceBatch).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','CONFIDENCE_BATCH_RECOVERY',1);});

  it.each([
   ['a receipt for a Hypothesis outside the durable persistence list',confidenceBatchEffect([confidenceReceipt(otherId,1,evaluationId.first)])],
   ['a receipt count that does not match the persisted targets',confidenceBatchEffect([confidenceReceipt(generatedId,1,evaluationId.first),confidenceReceipt(otherId,2,evaluationId.second)])],
   ['a non-sequential ordinal',confidenceBatchEffect([confidenceReceipt(generatedId,2,evaluationId.first)])],
   ['a non-canonical evaluation identity',confidenceBatchEffect([confidenceReceipt(generatedId,1,'not-a-uuid')])],
   ['a non-positive target version',confidenceBatchEffect([confidenceReceipt(generatedId,1,evaluationId.first,{targetVersion:0})])],
   ['an extra receipt key',confidenceBatchEffect([{...confidenceReceipt(generatedId,1,evaluationId.first),extra:true}])],
   ['a reference-bearing result',singleTargetConfidence({result_reference:`memory:${id.evidence}`})],
   ['NO_CONFIDENCE_TARGETS paired with a persisted target',{effect_key:'CONFIDENCE_BATCH',state:'COMPLETED',result_code:'NO_CONFIDENCE_TARGETS',result_reference:null,result_payload:null}],
  ])('quarantines %s as an indeterminate durable batch',async(_label,confidenceRow)=>{const s=eligibleRun(setup({effects:[...resumed(),confidenceRow as never]}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeConfidenceBatch).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','CONFIDENCE_BATCH_RECOVERY',1);});

  it('reconciles a lost response from durable state: a committed typed result continues',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:null}));s.ledger.executeConfidenceBatch.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   (s.ledger.effects as jest.Mock).mockResolvedValueOnce(resumed()).mockResolvedValueOnce([...resumed(),singleTargetConfidence()]);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  it('reconciles a lost response into quarantine when the committed result is malformed',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:null}));s.ledger.executeConfidenceBatch.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   (s.ledger.effects as jest.Mock).mockResolvedValueOnce(resumed()).mockResolvedValueOnce([...resumed(),legacyConfidence()]);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','CONFIDENCE_BATCH_RECOVERY',1);});

  it('returns false for a lost response with no completed Confidence effect, leaving the Redis entry pending',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:null}));s.ledger.executeConfidenceBatch.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.finish).not.toHaveBeenCalled();});

  it('returns false when the ledger reread itself is unavailable',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:null}));s.ledger.executeConfidenceBatch.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   (s.ledger.effects as jest.Mock).mockResolvedValueOnce(resumed()).mockRejectedValueOnce(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.finish).not.toHaveBeenCalled();});

  it('returns false for a NO_OP command status with no durable result rather than fabricating success',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:null}));s.ledger.executeConfidenceBatch.mockResolvedValue('NO_OP' as never);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.finish).not.toHaveBeenCalled();});

  it('resumes directly at Confidence after durable persistence, replaying no upstream stage',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:singleTargetConfidence()}));await s.service.dispatch(JSON.stringify(event()));
   // Envelope validation, execution acquisition, the CLAIMED check, the
   // max-attempt gate, authority, Safety and the canonical source-turn reread
   // still run; everything between them and Confidence does not.
   expect(s.enrichment.readCanonicalSourceTurn).toHaveBeenCalledTimes(1);
   expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.ledger.completeMemory).not.toHaveBeenCalled();
   expect(s.association.prepare).not.toHaveBeenCalled();expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();expect(s.ledger.completeAssociation).not.toHaveBeenCalled();
   expect(s.ledger.executeHypothesisUpdateBatch).not.toHaveBeenCalled();expect(s.enrichment.applyAuthorizedHypothesisUpdate).not.toHaveBeenCalled();
   expect(s.enrichment.evaluateGenerationEligibility).not.toHaveBeenCalled();expect(s.assembler.assemble).not.toHaveBeenCalled();
   expect(s.extraction.extract).not.toHaveBeenCalled();expect(s.ledger.completeIntent).not.toHaveBeenCalled();
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.ledger.completeCandidateProvider).not.toHaveBeenCalled();
   expect(s.ledger.persistHypothesisGeneration).not.toHaveBeenCalled();expect(s.ledger.claim).not.toHaveBeenCalled();
   expect(s.ledger.executeConfidenceBatch).toHaveBeenCalledWith(id.execution,1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  it('resumes even when current-world eligibility would now skip the execution',async()=>{const s=setup({effects:resumed(),confidence:singleTargetConfidence()});
   s.enrichment.evaluateGenerationEligibility.mockResolvedValue({eligibility:{status:'NOT_ELIGIBLE',reason:'NO_TRIGGER'}} as never);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.evaluateGenerationEligibility).not.toHaveBeenCalled();
   expect(s.ledger.finish).not.toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  it.each([
   ['a missing durable Intent',[candidateEffect(),persistenceEffect()],'INTENT_RECOVERY'],
   ['a legacy null durable Intent',[intentEffect({result_code:null,result_payload:null}),candidateEffect(),persistenceEffect()],'INTENT_RECOVERY'],
   ['a durable NOT_AUTHORIZED Intent',[intentEffect({result_code:'INTENT_NOT_AUTHORIZED',result_payload:null}),candidateEffect(),persistenceEffect()],'INTENT_RECOVERY'],
   ['a malformed durable Candidate plan',[intentEffect(),candidateEffect({result_payload:{}}),persistenceEffect()],'CANDIDATE_RECOVERY'],
   ['a missing durable Candidate effect',[intentEffect(),persistenceEffect()],'HYPOTHESIS_PERSISTENCE_RECOVERY'],
   ['a reordered durable persistence list',[intentEffect(),candidateEffect({result_payload:[durableCandidate(),durableCandidate({hypothesisId:otherId,statement:'A second distinct statement.'})]}),persistenceEffect({result_payload:[otherId,generatedId]})],'HYPOTHESIS_PERSISTENCE_RECOVERY'],
  ])('quarantines %s instead of resuming, repairing or inferring',async(_label,effects,stage)=>{const s=eligibleRun(setup({effects:effects as never[],confidence:null}));await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeConfidenceBatch).not.toHaveBeenCalled();
   expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();expect(s.ledger.persistHypothesisGeneration).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT',stage,1);});

  it('keeps the fresh execution ordering Memory -> Association -> Update -> Eligibility -> Intent -> Candidate -> Persistence -> managed Confidence -> terminal',async()=>{
   const s=setup({confidence:singleTargetConfidence()});const commands=[updateCommand()];
   s.enrichment.evaluateAndWriteMemory.mockResolvedValue({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`} as never);
   s.association.prepare.mockResolvedValue({status:'PREPARED',snapshot:{} as never} as never);
   s.association.proposeAndAuthorize.mockResolvedValue({status:'AUTHORIZED',commands} as never);
   s.enrichment.evaluateGenerationEligibility.mockResolvedValue(eligible() as never);
   s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
   s.assembler.assemble.mockReturnValue({status:'READY',request:{problem:intent().problem.text,domain:'GENERAL',scope:intent().scope.serialized,evidenceIds:intent().evidenceIds}} as never);
   s.enrichment.generateHypothesisCandidatePlan.mockResolvedValue({code:'VALIDATED_CANDIDATES',candidates:[durableCandidate()],subjectGroundings:[{hypothesisId:durableCandidate().hypothesisId,handles:[]}]} as never);
   await s.service.dispatch(JSON.stringify(event()));
   const order=(mock:unknown)=>(mock as jest.Mock).mock.invocationCallOrder[0];
   const sequence=[order(s.enrichment.evaluateAndWriteMemory),order(s.association.proposeAndAuthorize),order(s.ledger.executeHypothesisUpdateBatch),order(s.enrichment.evaluateGenerationEligibility),order(s.extraction.extract),order(s.enrichment.generateHypothesisCandidatePlan),order(s.ledger.persistHypothesisGeneration),order(s.ledger.executeConfidenceBatch),order(s.ledger.finish)];
   expect(sequence).toEqual([...sequence].sort((a,b)=>a-b));
   expect(s.ledger.claim).not.toHaveBeenCalledWith(id.execution,'CONFIDENCE_BATCH',1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  it('treats duplicate delivery of a terminal execution as a no-op',async()=>{const s=setup({state:'COMPLETED',effects:[...resumed(),singleTargetConfidence()]});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.effects).not.toHaveBeenCalled();expect(s.ledger.executeConfidenceBatch).not.toHaveBeenCalled();expect(s.ledger.finish).not.toHaveBeenCalled();});
 });

 describe('Information Gap / Question Integration v1 - idempotent gap sync',()=>{
  const resumed=()=>[intentEffect(),candidateEffect(),persistenceEffect()];
  const order=(mock:unknown)=>(mock as jest.Mock).mock.invocationCallOrder[0];
  const gapsAvailable=()=>({status:'INFORMATION_GAPS_AVAILABLE' as const,gaps:[{ordinal:1,informationGapId:'40000000-0000-4000-8000-000000000001',hypothesisId:id.user,targetVersion:5,missingInformationCode:'UNVERIFIED_ASSUMPTIONS' as const}]});
  it('syncs gaps with only the execution identity after a fresh UPDATES_APPLIED batch, BEFORE generation eligibility',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect()]});await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.syncInformationGaps).toHaveBeenCalledTimes(1);
   expect(s.ledger.syncInformationGaps).toHaveBeenCalledWith(id.execution);
   expect(order(s.ledger.executeHypothesisUpdateBatch)).toBeLessThan(order(s.ledger.syncInformationGaps));
   expect(order(s.ledger.syncInformationGaps)).toBeLessThan(order(s.enrichment.evaluateGenerationEligibility));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
  it('syncs gaps after a recovered UPDATES_APPLIED batch with zero batch replay',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect(),updateBatchEffect()]});await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.executeHypothesisUpdateBatch).not.toHaveBeenCalled();
   expect(s.ledger.syncInformationGaps).toHaveBeenCalledTimes(1);
   expect(s.ledger.syncInformationGaps).toHaveBeenCalledWith(id.execution);
   expect(order(s.ledger.syncInformationGaps)).toBeLessThan(order(s.enrichment.evaluateGenerationEligibility));});
  it('never fabricates a gap from a PENDING_RETRY receipt in app code: the sync call carries only the execution identity',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect(),updateBatchEffect({result_payload:[updateReceipt({confidenceStatus:'PENDING_RETRY'})]})]});await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.syncInformationGaps).toHaveBeenCalledTimes(1);
   expect((s.ledger.syncInformationGaps as jest.Mock).mock.calls[0]).toEqual([id.execution]);});
  it('returns false on a post-update sync transport failure with ZERO downstream eligibility, Intent or Candidate provider work',async()=>{const s=eligibleRun(setup({effects:[memoryWriteEffect(),associationEffect()]}));(s.ledger.syncInformationGaps as jest.Mock).mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.enrichment.evaluateGenerationEligibility).not.toHaveBeenCalled();
   expect(s.extraction.extract).not.toHaveBeenCalled();
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();
   expect(s.ledger.executeConfidenceBatch).not.toHaveBeenCalled();
   expect(s.ledger.finish).not.toHaveBeenCalled();});
  it('quarantines a post-update QUARANTINED sync result before any downstream provider work',async()=>{const s=eligibleRun(setup({effects:[memoryWriteEffect(),associationEffect()]}));(s.ledger.syncInformationGaps as jest.Mock).mockResolvedValue({status:'QUARANTINED',reason:'SOURCE_INTEGRITY_FAILURE'});
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.enrichment.evaluateGenerationEligibility).not.toHaveBeenCalled();
   expect(s.extraction.extract).not.toHaveBeenCalled();
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','INFORMATION_GAP_SYNC',1);});
  it('continues normally on a successful no-gap post-update sync',async()=>{const s=setup({effects:[memoryWriteEffect(),associationEffect(),updateBatchEffect()]});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
  it('performs zero update-stage syncs when no authorized command batch exists',async()=>{const s=setup();await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.syncInformationGaps).not.toHaveBeenCalled();});
  it('orders generation Confidence -> sync -> terminal exactly, and gap availability does not change the terminal outcome',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:singleTargetConfidence()}));(s.ledger.syncInformationGaps as jest.Mock).mockResolvedValue(gapsAvailable());
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.syncInformationGaps).toHaveBeenCalledTimes(1);
   expect(s.ledger.syncInformationGaps).toHaveBeenCalledWith(id.execution);
   expect(order(s.ledger.executeConfidenceBatch)).toBeLessThan(order(s.ledger.syncInformationGaps));
   expect(order(s.ledger.syncInformationGaps)).toBeLessThan(order(s.ledger.finish));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('returns false when the sync fails after durable generation Confidence: no terminal success, no ACK, zero Confidence replay on retry',async()=>{const s=eligibleRun(setup({effects:[...resumed(),singleTargetConfidence()]}));(s.ledger.syncInformationGaps as jest.Mock).mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.executeConfidenceBatch).not.toHaveBeenCalled();
   expect(s.ledger.finish).not.toHaveBeenCalled();});
  it('quarantines a QUARANTINED sync result after generation Confidence instead of terminalizing',async()=>{const s=eligibleRun(setup({effects:resumed(),confidence:singleTargetConfidence()}));(s.ledger.syncInformationGaps as jest.Mock).mockResolvedValue({status:'QUARANTINED',reason:'SOURCE_INTEGRITY_FAILURE'});
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.finish).not.toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','INFORMATION_GAP_SYNC',1);});
  it('redelivery with a durably completed Confidence batch runs ONLY the idempotent sync before terminal: zero upstream replay',async()=>{const s=eligibleRun(setup({effects:[...resumed(),singleTargetConfidence()]}));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.executeConfidenceBatch).not.toHaveBeenCalled();
   expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
   expect(s.association.prepare).not.toHaveBeenCalled();expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();
   expect(s.ledger.executeHypothesisUpdateBatch).not.toHaveBeenCalled();
   expect(s.enrichment.evaluateGenerationEligibility).not.toHaveBeenCalled();
   expect(s.extraction.extract).not.toHaveBeenCalled();
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();
   expect(s.enrichment.readHimHypothesisGenerationContext).not.toHaveBeenCalled();
   expect(s.ledger.persistHypothesisGeneration).not.toHaveBeenCalled();
   expect(s.ledger.syncInformationGaps).toHaveBeenCalledTimes(1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('runs the sync exactly twice on the full fresh path: once post-update before eligibility, once post-Confidence before terminal',async()=>{const s=setup({confidence:singleTargetConfidence()});
   s.enrichment.evaluateAndWriteMemory.mockResolvedValue({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`} as never);
   s.association.prepare.mockResolvedValue({status:'PREPARED',snapshot:{} as never} as never);
   s.association.proposeAndAuthorize.mockResolvedValue({status:'AUTHORIZED',commands:[updateCommand()]} as never);
   s.enrichment.evaluateGenerationEligibility.mockResolvedValue(eligible() as never);
   s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
   s.assembler.assemble.mockReturnValue({status:'READY',request:{problem:intent().problem.text,domain:'GENERAL',scope:intent().scope.serialized,evidenceIds:intent().evidenceIds}} as never);
   s.enrichment.generateHypothesisCandidatePlan.mockResolvedValue({code:'VALIDATED_CANDIDATES',candidates:[durableCandidate()],subjectGroundings:[{hypothesisId:durableCandidate().hypothesisId,handles:[]}]} as never);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.syncInformationGaps).toHaveBeenCalledTimes(2);
   const[firstSync,secondSync]=(s.ledger.syncInformationGaps as jest.Mock).mock.invocationCallOrder;
   expect(firstSync).toBeLessThan(order(s.enrichment.evaluateGenerationEligibility));
   expect(order(s.ledger.executeConfidenceBatch)).toBeLessThan(secondSync);
   expect(secondSync).toBeLessThan(order(s.ledger.finish));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});
  it('performs zero syncs on duplicate delivery of a terminal execution',async()=>{const s=setup({state:'COMPLETED',effects:[...resumed(),singleTargetConfidence()]});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.syncInformationGaps).not.toHaveBeenCalled();expect(s.ledger.finish).not.toHaveBeenCalled();});
 });

 // QHIA-012 managed Brain Context materialization: ordering, recovery and
 // idempotency. It is the FIRST piece of work after the safety gate, so it can
 // never be lost to a later legitimate SKIP - and it is MANAGED, so it is never
 // claimed and can never strand a CLAIMED effect.
 describe('QHIA-012 Brain Context materialization',()=>{
  const order=(mock:unknown)=>(mock as jest.Mock).mock.invocationCallOrder[0];
  const resumed=()=>[intentEffect(),candidateEffect(),persistenceEffect()];
  const brainSignal=()=>({slotOrder:5,slot:'GOAL_CONSISTENCY',contextKind:'GOAL',contextId:'10000000-0000-4000-8000-0000000000c1',numericValue:2,semanticMappingStatus:'UNRESOLVED',semanticType:null,freshnessState:'UNASSESSED',confidenceState:'UNASSESSED'});
  const brainPayload=()=>({contractVersion:1,source:'QANDEEL_HIM_BRAIN_CONTEXT_MATERIALIZATION_V1',sourceTurnId:id.turn,signals:[brainSignal()]});
  const brainEffect=(overrides:Record<string,unknown>={})=>({effect_key:'HIM_BRAIN_CONTEXT_MATERIALIZATION',state:'COMPLETED',result_code:'HIM_BRAIN_CONTEXT_MATERIALIZED',result_reference:null,result_payload:brainPayload(),...overrides});
  const materialized=()=>({code:'HIM_BRAIN_CONTEXT_MATERIALIZED',payload:brainPayload()});

  it('materializes BEFORE every piece of work that can legitimately end the execution early',async()=>{
   const s=setup();
   s.enrichment.readHimBrainContextMaterialization.mockResolvedValue(materialized() as never);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   // The turn is NOT eligible for generation, so the execution terminates
   // SKIPPED - and the Brain Context was still materialized first.
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);
   expect(s.enrichment.readHimBrainContextMaterialization).toHaveBeenCalledTimes(1);
   expect(s.enrichment.readHimBrainContextMaterialization).toHaveBeenCalledWith(expect.anything(),id.execution);
   expect(s.ledger.completeHimBrainContextMaterialization).toHaveBeenCalledTimes(1);
   expect(s.ledger.completeHimBrainContextMaterialization).toHaveBeenCalledWith(id.execution,materialized(),1);
   expect(order(s.ledger.completeHimBrainContextMaterialization)).toBeLessThan(order(s.enrichment.evaluateAndWriteMemory));
   expect(order(s.ledger.completeHimBrainContextMaterialization)).toBeLessThan(order(s.enrichment.evaluateGenerationEligibility));
   // It is MANAGED: the ordinary claim path is never used for it.
   expect((s.ledger.claim as jest.Mock).mock.calls.map(call=>call[1])).not.toContain('HIM_BRAIN_CONTEXT_MATERIALIZATION');
  });

  it('runs after event validation, execution authority, canonical source-turn verification and a confirmed ALLOW safety disposition',async()=>{
   for(const [label,envelope] of [['legacy v1',event('1.0')],['GUIDED',event('2.0','GUIDED')],['BLOCK',event('2.0','BLOCK')]] as const){
    const s=setup();
    if(label!=='legacy v1')(s.ledger.acquire as jest.Mock).mockResolvedValue({id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:label,state:'RUNNING',attempt_count:1});
    await expect(s.service.dispatch(JSON.stringify(envelope))).resolves.toBe(true);
    expect(s.enrichment.readHimBrainContextMaterialization).not.toHaveBeenCalled();
    expect(s.ledger.completeHimBrainContextMaterialization).not.toHaveBeenCalled();
   }
   // A canonical source-turn mismatch also stops before materialization.
   const drifted=setup();
   drifted.enrichment.readCanonicalSourceTurn.mockResolvedValue({id:id.turn,session_id:id.session,role:'USER',status:'COMPLETED',source_turn_id:null,content:'x',processing_path:'DEEP',routing_reason:'FAST_DEFAULT'} as never);
   await expect(drifted.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(drifted.enrichment.readHimBrainContextMaterialization).not.toHaveBeenCalled();
  });

  it('reuses an already-valid durable materialization with ZERO source rereads and never overwrites it',async()=>{
   const s=setup({effects:[brainEffect()]});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.enrichment.readHimBrainContextMaterialization).not.toHaveBeenCalled();
   expect(s.ledger.completeHimBrainContextMaterialization).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);
  });

  it('reuses an already-valid NO_HIM_BRAIN_CONTEXT result exactly as it reuses a materialized one',async()=>{
   const s=setup({effects:[brainEffect({result_code:'NO_HIM_BRAIN_CONTEXT',result_payload:null})]});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.enrichment.readHimBrainContextMaterialization).not.toHaveBeenCalled();
   expect(s.ledger.completeHimBrainContextMaterialization).not.toHaveBeenCalled();
  });

  it('also materializes on the post-persistence Confidence resume path: a redelivery still owes the next turn its Brain Context',async()=>{
   const s=setup({effects:[...resumed(),brainEffect()],confidence:singleTargetConfidence()});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   // The already-completed materialization is reused, and the resume still runs.
   expect(s.enrichment.readHimBrainContextMaterialization).not.toHaveBeenCalled();
   expect(s.ledger.executeConfidenceBatch).toHaveBeenCalledTimes(1);
   const fresh=setup({effects:resumed(),confidence:singleTargetConfidence()});
   fresh.enrichment.readHimBrainContextMaterialization.mockResolvedValue(materialized() as never);
   await expect(fresh.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(fresh.enrichment.readHimBrainContextMaterialization).toHaveBeenCalledTimes(1);
   expect(order(fresh.ledger.completeHimBrainContextMaterialization)).toBeLessThan(order(fresh.ledger.executeConfidenceBatch));
  });

  it('quarantines a malformed completed materialization instead of guessing or repairing it',async()=>{
   for(const malformed of [
    brainEffect({result_payload:{...brainPayload(),sourceTurnId:'10000000-0000-4000-8000-0000000000ff'}}),
    brainEffect({result_code:'HIM_BRAIN_CONTEXT_PARTIAL'}),
    brainEffect({result_payload:null}),
    brainEffect({result_code:'NO_HIM_BRAIN_CONTEXT'}),
    brainEffect({result_code:null,result_payload:null}),
   ]){
    const s=setup({effects:[malformed]});
    await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
    expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HIM_BRAIN_CONTEXT_MATERIALIZATION',1);
    expect(s.enrichment.readHimBrainContextMaterialization).not.toHaveBeenCalled();
   }
  });

  it('leaves NO effect row and stays retryable when the source read fails before completion',async()=>{
   const s=setup();
   s.enrichment.readHimBrainContextMaterialization.mockRejectedValue(new Error('BACKGROUND_INTELLIGENCE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.completeHimBrainContextMaterialization).not.toHaveBeenCalled();
   expect(s.ledger.finish).not.toHaveBeenCalled();
   // Zero downstream work happened, so nothing is half-done for the retry.
   expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
   expect(s.ledger.claim).not.toHaveBeenCalled();
  });

  it('reconciles an AMBIGUOUS completion from durable state rather than fabricating success or failure',async()=>{
   // Committed but the response was lost: the durable reread finds the valid
   // typed result and the execution proceeds normally.
   const committed=setup();
   let effectReads=0;
   (committed.ledger.completeHimBrainContextMaterialization as jest.Mock).mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   (committed.ledger.effects as jest.Mock).mockImplementation(async()=>{effectReads+=1;return effectReads===1?[]:[brainEffect()];});
   committed.enrichment.readHimBrainContextMaterialization.mockResolvedValue(materialized() as never);
   await expect(committed.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(committed.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);
   // Nothing committed: no effect row exists, so the delivery stays pending for
   // the existing bounded redelivery path.
   const uncommitted=setup();
   (uncommitted.ledger.completeHimBrainContextMaterialization as jest.Mock).mockResolvedValue('NO_OP');
   uncommitted.enrichment.readHimBrainContextMaterialization.mockResolvedValue(materialized() as never);
   await expect(uncommitted.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(uncommitted.ledger.finish).not.toHaveBeenCalled();
  });

  it('quarantines a QUARANTINED command outcome and treats ALREADY_COMPLETED as materialized',async()=>{
   const quarantined=setup();
   (quarantined.ledger.completeHimBrainContextMaterialization as jest.Mock).mockResolvedValue('QUARANTINED');
   quarantined.enrichment.readHimBrainContextMaterialization.mockResolvedValue(materialized() as never);
   await expect(quarantined.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(quarantined.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HIM_BRAIN_CONTEXT_MATERIALIZATION',1);
   const already=setup();
   (already.ledger.completeHimBrainContextMaterialization as jest.Mock).mockResolvedValue('ALREADY_COMPLETED');
   already.enrichment.readHimBrainContextMaterialization.mockResolvedValue(materialized() as never);
   await expect(already.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(already.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);
  });

  it('invokes no provider and parses no user text while materializing',async()=>{
   const s=setup();
   s.enrichment.readHimBrainContextMaterialization.mockResolvedValue(materialized() as never);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.association.proposeAndAuthorize).not.toHaveBeenCalled();
   expect(s.extraction.extract).not.toHaveBeenCalled();
   expect(s.enrichment.generateHypothesisCandidatePlan).not.toHaveBeenCalled();
   expect(s.enrichment.readHimHypothesisGenerationContext).not.toHaveBeenCalled();
   // The materializer receives ONLY the issued execution context and the
   // execution identity: no turn content of any kind is passed to it.
   expect((s.enrichment.readHimBrainContextMaterialization as jest.Mock).mock.calls[0]).toHaveLength(2);
   expect((s.enrichment.readHimBrainContextMaterialization as jest.Mock).mock.calls[0][1]).toBe(id.execution);
  });

  // RE-ANCHORED by CTKL-01 C-16: the integrity quarantine (a claim no earlier attempt holds) still precedes materialization.
  it('a global CLAIMED effect still quarantines before any materialization work',async()=>{
   const s=setup({effects:[{effect_key:'MEMORY_WRITE',state:'CLAIMED',result_code:null,result_reference:null,result_payload:null}]});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','EFFECT_RECOVERY',1);
   expect(s.enrichment.readHimBrainContextMaterialization).not.toHaveBeenCalled();
  });
 });

 // QIR-005 Post-Response Intelligence Scheduler & Provider Budget v1.
 //
 // The hard lifecycle budget is THREE provider slots - one each for
 // ASSOCIATION_PROVIDER, INTENT_PROVIDER and CANDIDATE_PROVIDER - reconstructed
 // from the durable effect ledger, spent only after a successful durable claim,
 // never refunded, never replayed from indeterminate state and never reset per
 // delivery, reclaim, redispatch or process.
 describe('QIR-005 provider budget',()=>{
  const decisionsFor=(s:ReturnType<typeof setup>,decision:string)=>
   (s.budgetTelemetry.recordPostResponseProviderBudget as jest.Mock).mock.calls
    .filter(call=>call[1]===decision).map(call=>call[0]);
  const claimsFor=(s:ReturnType<typeof setup>,key:string)=>
   (s.ledger.claim as jest.Mock).mock.calls.filter(call=>call[1]===key).length;
  const providerCalls=(s:ReturnType<typeof setup>)=>({
   association:(s.association.proposeAndAuthorize as jest.Mock).mock.calls.length,
   intent:(s.extraction.extract as jest.Mock).mock.calls.length,
   candidate:(s.enrichment.generateHypothesisCandidatePlan as jest.Mock).mock.calls.length,
  });
  const durableGeneration=()=>[memoryWriteEffect(),associationEffect(),updateBatchEffect(),intentEffect(),candidateEffect()];
  // The single maximal legitimate execution: fresh Evidence -> Association ->
  // managed Update batch -> Information Gap sync -> eligibility -> Intent ->
  // READY assembly -> HIM generation context -> Candidate -> persistence ->
  // managed Confidence.
  const maximalRun=(s:ReturnType<typeof setup>)=>{
   s.enrichment.evaluateAndWriteMemory.mockResolvedValue({decision:'WRITE',type:'GOAL',memoryId:id.execution,evidenceId:`memory:${id.execution}`} as never);
   s.association.prepare.mockResolvedValue({status:'PREPARED',snapshot:{}} as never);
   s.association.proposeAndAuthorize.mockResolvedValue({status:'AUTHORIZED',commands:[updateCommand()]} as never);
   s.enrichment.evaluateGenerationEligibility.mockResolvedValue(eligible() as never);
   s.extraction.extract.mockResolvedValue({status:'AUTHORIZED',intent:intent()} as never);
   s.assembler.assemble.mockReturnValue({status:'READY',request:{problem:intent().problem.text,domain:'GENERAL',scope:intent().scope.serialized,evidenceIds:intent().evidenceIds}} as never);
   s.enrichment.generateHypothesisCandidatePlan.mockResolvedValue({code:'VALIDATED_CANDIDATES',candidates:[durableCandidate()],subjectGroundings:[{hypothesisId:durableCandidate().hypothesisId,handles:[]}]} as never);
   return s;};
  const exhaustAllSlots=(s:ReturnType<typeof setup>)=>{
   // The deterministic synthetic case required by the contract: all three slots
   // are already spent when fresh provider work is requested. No fourth
   // production provider effect is invented to reach it.
   jest.spyOn(s.providerBudget,'open').mockImplementation(()=>new PostResponseProviderBudget(
    new Set(POST_RESPONSE_PROVIDER_EFFECTS_V1),
    (effect,decision)=>s.budgetTelemetry.recordPostResponseProviderBudget(effect,decision,'FAST')));
   return s;};

  it('freezes exactly three provider-backed effects and a hard budget of three',()=>{
   expect(POST_RESPONSE_PROVIDER_EFFECTS_V1).toEqual(['ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER']);
   expect(POST_RESPONSE_PROVIDER_CALL_BUDGET_V1).toBe(3);
   expect(POST_RESPONSE_PROVIDER_CALL_BUDGET_V1).toBe(POST_RESPONSE_PROVIDER_EFFECTS_V1.length);
   for(const effect of ['MEMORY_WRITE','HYPOTHESIS_UPDATE_BATCH','HYPOTHESIS_PERSISTENCE','CONFIDENCE_BATCH','HIM_BRAIN_CONTEXT_MATERIALIZATION'])
    expect(POST_RESPONSE_PROVIDER_EFFECTS_V1 as readonly string[]).not.toContain(effect);});

  it('15.1 - the maximal legitimate execution spends exactly three slots and never a fourth',async()=>{
   const s=maximalRun(setup({confidence:singleTargetConfidence()}));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);
   expect(providerCalls(s)).toEqual({association:1,intent:1,candidate:1});
   expect(decisionsFor(s,'AUTHORIZED')).toEqual(['ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER']);
   expect(decisionsFor(s,'AUTHORIZED')).toHaveLength(POST_RESPONSE_PROVIDER_CALL_BUDGET_V1);
   expect(decisionsFor(s,'EXHAUSTED')).toEqual([]);
   for(const effect of POST_RESPONSE_PROVIDER_EFFECTS_V1) expect(claimsFor(s,effect)).toBe(1);
   // The non-provider effects consume no slot at all.
   expect(claimsFor(s,'MEMORY_WRITE')).toBe(1);expect(claimsFor(s,'HYPOTHESIS_PERSISTENCE')).toBe(1);
   expect(claimsFor(s,'HYPOTHESIS_UPDATE_BATCH')).toBe(0);expect(claimsFor(s,'CONFIDENCE_BATCH')).toBe(0);
   expect(claimsFor(s,'HIM_BRAIN_CONTEXT_MATERIALIZATION')).toBe(0);});

  it('15.8 - the maximal path preserves Association -> Intent -> Candidate -> Persistence -> Confidence ordering',async()=>{
   const s=maximalRun(setup({confidence:singleTargetConfidence()}));
   await s.service.dispatch(JSON.stringify(event()));
   const order=(mock:jest.Mock)=>mock.mock.invocationCallOrder[0];
   const association=order(s.association.proposeAndAuthorize as jest.Mock);
   const intentProvider=order(s.extraction.extract as jest.Mock);
   const candidate=order(s.enrichment.generateHypothesisCandidatePlan as jest.Mock);
   const updateBatch=order(s.ledger.executeHypothesisUpdateBatch as jest.Mock);
   const gapSync=order(s.ledger.syncInformationGaps as jest.Mock);
   const eligibility=order(s.enrichment.evaluateGenerationEligibility as jest.Mock);
   const assembly=order(s.assembler.assemble as jest.Mock);
   const himRead=order(s.enrichment.readHimHypothesisGenerationContext as jest.Mock);
   const persistence=order(s.ledger.persistHypothesisGeneration as jest.Mock);
   const confidence=order(s.ledger.executeConfidenceBatch as jest.Mock);
   expect(association).toBeLessThan(updateBatch);
   expect(updateBatch).toBeLessThan(gapSync);
   expect(gapSync).toBeLessThan(eligibility);
   expect(eligibility).toBeLessThan(intentProvider);
   expect(association).toBeLessThan(intentProvider);
   expect(intentProvider).toBeLessThan(assembly);
   expect(assembly).toBeLessThan(himRead);
   expect(himRead).toBeLessThan(candidate);
   expect(intentProvider).toBeLessThan(candidate);
   expect(candidate).toBeLessThan(persistence);
   expect(persistence).toBeLessThan(confidence);});

  it.each([
   ['0 - a Safety skip before any provider work',(s:ReturnType<typeof setup>)=>{
    s.ledger.acquire.mockResolvedValueOnce({id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:'GUIDED',state:'RUNNING',attempt_count:1});return s;},0],
   ['0 - a legitimate NOT_ELIGIBLE exit with no fresh Evidence',(s:ReturnType<typeof setup>)=>s,0],
   ['1 - eligible generation whose durable Intent is NOT_AUTHORIZED',(s:ReturnType<typeof setup>)=>{
    const run=eligibleRun(s);run.extraction.extract.mockResolvedValue({status:'NOT_AUTHORIZED',reason:'PROVIDER_FAILED'} as never);return run;},1],
   ['2 - Association plus Intent, stopped by a NOT_READY assembly',(s:ReturnType<typeof setup>)=>{
    const run=maximalRun(s);run.assembler.assemble.mockReturnValue({status:'NOT_READY',reason:'MISSING_EVIDENCE'} as never);return run;},2],
  ])('15.2 - a legal conditional path spends %s provider slots',async(_label,arrange,expected)=>{
   const s=arrange(setup({confidence:singleTargetConfidence()}));
   await s.service.dispatch(JSON.stringify(event()));
   expect(decisionsFor(s,'AUTHORIZED')).toHaveLength(expected as number);
   const calls=providerCalls(s);
   expect(calls.association+calls.intent+calls.candidate).toBe(expected as number);
   expect(decisionsFor(s,'EXHAUSTED')).toEqual([]);});

  it('15.3 - duplicate delivery, redispatch and reclaim never replay a completed provider effect',async()=>{
   const s=maximalRun(setup({confidence:singleTargetConfidence()}));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(providerCalls(s)).toEqual({association:1,intent:1,candidate:1});
   // The durable ledger now carries the whole completed chain. Every further
   // delivery of the SAME execution - duplicate, redispatch, reclaim - re-reads
   // it and must issue zero provider transport.
   (s.ledger.effects as jest.Mock).mockImplementation(async()=>[...durableGeneration(),persistenceEffect(),singleTargetConfidence()]);
   for(const _delivery of ['duplicate','redispatch','reclaim']){
    await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
    expect(providerCalls(s)).toEqual({association:1,intent:1,candidate:1});
   }
   // Cumulative across the entire durable lifecycle: at most one transport per
   // provider effect, and never a fourth authorization.
   expect(decisionsFor(s,'AUTHORIZED')).toHaveLength(POST_RESPONSE_PROVIDER_CALL_BUDGET_V1);
   expect(decisionsFor(s,'EXHAUSTED')).toEqual([]);
   for(const effect of POST_RESPONSE_PROVIDER_EFFECTS_V1) expect(claimsFor(s,effect)).toBe(1);});

  it('15.3 - a redelivery that recovers the full provider chain re-derives the same spent budget without resetting it',async()=>{
   const s=eligibleRun(setup({effects:durableGeneration(),confidence:singleTargetConfidence()}));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(providerCalls(s)).toEqual({association:0,intent:0,candidate:0});
   expect(decisionsFor(s,'RECOVERED')).toEqual(['ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER']);
   expect(decisionsFor(s,'AUTHORIZED')).toEqual([]);
   expect(decisionsFor(s,'EXHAUSTED')).toEqual([]);
   expect(s.ledger.persistHypothesisGeneration).toHaveBeenCalledWith(id.execution,1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  // RE-ANCHORED by CTKL-01 C-16: a CLAIMED provider effect no EARLIER attempt holds is the integrity quarantine; one an
  // earlier attempt holds is recovered once through the separate recovery slot (the C-16 block) - never through a refund.
  it('15.5 - a pre-existing CLAIMED provider effect quarantines with zero new provider work and no refund',async()=>{
   for(const effect of POST_RESPONSE_PROVIDER_EFFECTS_V1){
    const s=maximalRun(setup({effects:[{effect_key:effect,state:'CLAIMED',result_code:null,result_reference:null,result_payload:null}]}));
    await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
    expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','EFFECT_RECOVERY',1);
    expect(providerCalls(s)).toEqual({association:0,intent:0,candidate:0});
    expect(s.ledger.claim).not.toHaveBeenCalled();
    // The slot stays spent: it is neither refunded nor replayed.
    expect(reconstructSpentProviderSlots([{effect_key:effect,state:'CLAIMED'}]).has(effect)).toBe(true);
   }});

  it.each(POST_RESPONSE_PROVIDER_EFFECTS_V1)('15.6 - a failed durable %s claim invokes no provider and consumes no slot',async effect=>{
   const s=maximalRun(setup({confidence:singleTargetConfidence()}));
   (s.ledger.claim as jest.Mock).mockImplementation(async(_execution:string,key:string)=>key!==effect);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(claimsFor(s,effect)).toBe(1);
   expect(decisionsFor(s,'AUTHORIZED')).not.toContain(effect);
   expect(decisionsFor(s,'EXHAUSTED')).toEqual([]);
   const calls=providerCalls(s);
   const invoked={ASSOCIATION_PROVIDER:calls.association,INTENT_PROVIDER:calls.intent,CANDIDATE_PROVIDER:calls.candidate}[effect];
   expect(invoked).toBe(0);
   // The existing non-terminal claim-loss semantics are unchanged.
   expect(s.ledger.finish).not.toHaveBeenCalled();});

  // Each case arranges a legitimate execution whose NEXT step is fresh work for
  // that provider effect, then meets a synthetically exhausted budget.
  const exhaustionCases=Object.freeze({
   ASSOCIATION_PROVIDER:{
    arrange:()=>maximalRun(setup({confidence:singleTargetConfidence()})),
    provider:(s:ReturnType<typeof setup>)=>s.association.proposeAndAuthorize},
   INTENT_PROVIDER:{
    arrange:()=>eligibleRun(setup({effects:[memorySkipEffect()],confidence:singleTargetConfidence()})),
    provider:(s:ReturnType<typeof setup>)=>s.extraction.extract},
   CANDIDATE_PROVIDER:{
    arrange:()=>eligibleRun(setup({effects:[memorySkipEffect(),intentEffect()],confidence:singleTargetConfidence()})),
    provider:(s:ReturnType<typeof setup>)=>s.enrichment.generateHypothesisCandidatePlan},
  });
  it.each(POST_RESPONSE_PROVIDER_EFFECTS_V1)('15.7 - an exhausted budget blocks fresh %s before any transport and quarantines',async effect=>{
   const {arrange,provider}=exhaustionCases[effect];
   const s=exhaustAllSlots(arrange());
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(decisionsFor(s,'EXHAUSTED')).toContain(effect);
   expect(provider(s)).not.toHaveBeenCalled();
   expect(claimsFor(s,effect)).toBe(0);
   expect(decisionsFor(s,'AUTHORIZED')).toEqual([]);
   expect(s.ledger.finish).toHaveBeenCalledWith(
    id.execution,'QUARANTINED',POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_OUTCOME,POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_STAGE,1);
   // No result is fabricated and no stale value is substituted for the refused work.
   expect(s.ledger.completeAssociation).not.toHaveBeenCalled();
   expect(s.ledger.completeIntent).not.toHaveBeenCalled();
   expect(s.ledger.completeCandidateProvider).not.toHaveBeenCalled();});

  it('15.9 - Candidate cannot run before an authorized Intent, a READY assembly and a successful HIM context read',async()=>{
   const notAuthorized=eligibleRun(setup());
   notAuthorized.extraction.extract.mockResolvedValue({status:'NOT_AUTHORIZED',reason:'PROVIDER_FAILED'} as never);
   await notAuthorized.service.dispatch(JSON.stringify(event()));
   expect(providerCalls(notAuthorized).candidate).toBe(0);
   expect(claimsFor(notAuthorized,'CANDIDATE_PROVIDER')).toBe(0);
   expect(notAuthorized.enrichment.readHimHypothesisGenerationContext).not.toHaveBeenCalled();

   const notReady=maximalRun(setup({confidence:singleTargetConfidence()}));
   notReady.assembler.assemble.mockReturnValue({status:'NOT_READY',reason:'MISSING_EVIDENCE'} as never);
   await notReady.service.dispatch(JSON.stringify(event()));
   expect(providerCalls(notReady).candidate).toBe(0);
   expect(claimsFor(notReady,'CANDIDATE_PROVIDER')).toBe(0);
   expect(decisionsFor(notReady,'AUTHORIZED')).toEqual(['ASSOCIATION_PROVIDER','INTENT_PROVIDER']);

   const himFailure=maximalRun(setup({confidence:singleTargetConfidence()}));
   (himFailure.enrichment.readHimHypothesisGenerationContext as jest.Mock).mockRejectedValue(new Error('BACKGROUND_INTELLIGENCE_DATABASE_UNAVAILABLE'));
   await expect(himFailure.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(providerCalls(himFailure).candidate).toBe(0);
   expect(claimsFor(himFailure,'CANDIDATE_PROVIDER')).toBe(0);
   expect(decisionsFor(himFailure,'AUTHORIZED')).not.toContain('CANDIDATE_PROVIDER');
   expect(decisionsFor(himFailure,'EXHAUSTED')).toEqual([]);
   expect(himFailure.ledger.finish).not.toHaveBeenCalled();});

  it('15.10 - a durable persistence redelivery resumes Confidence with zero upstream provider replay',async()=>{
   const s=maximalRun(setup({effects:[...durableGeneration(),persistenceEffect()],confidence:singleTargetConfidence()}));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(providerCalls(s)).toEqual({association:0,intent:0,candidate:0});
   expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
   expect(s.association.prepare).not.toHaveBeenCalled();
   expect(s.ledger.persistHypothesisGeneration).not.toHaveBeenCalled();
   expect(s.ledger.executeConfidenceBatch).toHaveBeenCalledWith(id.execution,1);
   expect(decisionsFor(s,'AUTHORIZED')).toEqual([]);
   expect(decisionsFor(s,'RECOVERED')).toEqual(['INTENT_PROVIDER','CANDIDATE_PROVIDER']);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  it('15.11 - a transient Information Gap sync failure blocks downstream provider work for that attempt',async()=>{
   const s=maximalRun(setup({confidence:singleTargetConfidence()}));
   (s.ledger.syncInformationGaps as jest.Mock).mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(providerCalls(s)).toEqual({association:1,intent:0,candidate:0});
   expect(claimsFor(s,'INTENT_PROVIDER')).toBe(0);expect(claimsFor(s,'CANDIDATE_PROVIDER')).toBe(0);
   expect(decisionsFor(s,'AUTHORIZED')).toEqual(['ASSOCIATION_PROVIDER']);
   expect(s.ledger.finish).not.toHaveBeenCalled();
   // The redelivery recovers the durable Association result with zero upstream
   // replay and continues from the idempotent sync.
   const redelivery=maximalRun(setup({effects:[memoryWriteEffect(),associationEffect(),updateBatchEffect()],confidence:singleTargetConfidence()}));
   await expect(redelivery.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(providerCalls(redelivery)).toEqual({association:0,intent:1,candidate:1});
   expect(decisionsFor(redelivery,'RECOVERED')).toEqual(['ASSOCIATION_PROVIDER']);
   expect(decisionsFor(redelivery,'AUTHORIZED')).toEqual(['INTENT_PROVIDER','CANDIDATE_PROVIDER']);});

  it('15.12 - each provider-backed effect performs at most one transport attempt for its claim',async()=>{
   for(const [label,arrange] of [
    ['provider failure',(s:ReturnType<typeof setup>)=>{s.association.proposeAndAuthorize.mockRejectedValue(new HypothesisEvidenceAssociationProviderError('TIMEOUT'));return s;}],
    // The REAL invalid-output path: the provider THROWS its typed INVALID_STRUCTURED_OUTPUT (review F1).
    ['invalid provider output',(s:ReturnType<typeof setup>)=>{s.association.proposeAndAuthorize.mockRejectedValue(new HypothesisEvidenceAssociationProviderError('INVALID_STRUCTURED_OUTPUT'));return s;}],
    ['unauthorized proposal',(s:ReturnType<typeof setup>)=>{s.association.proposeAndAuthorize.mockResolvedValue({status:'NOT_AUTHORIZED',reason:'TARGET_OUT_OF_UNIVERSE'} as never);return s;}],
   ] as const){
    const s=arrange(maximalRun(setup({confidence:singleTargetConfidence()})));
    await s.service.dispatch(JSON.stringify(event()));
    expect(providerCalls(s).association).toBe(1);
    expect(claimsFor(s,'ASSOCIATION_PROVIDER')).toBe(1);
    // The failed slot is spent and NEVER refunded, so nothing retries it in this delivery. CTKL-01 C-16: an interrupted
    // round trip is left for the next delivery's ONE bounded recovery (non-ACK, no terminal); an invalid output is a
    // deterministic answer and still quarantines.
    expect(decisionsFor(s,'AUTHORIZED')).toEqual(['ASSOCIATION_PROVIDER']);
    if(label!=='provider failure')expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_PROVIDER',1);
    else expect(s.ledger.finish).not.toHaveBeenCalled();
   }
   for(const [providerKey,arrange] of [
    ['intent',(s:ReturnType<typeof setup>)=>{s.extraction.extract.mockRejectedValue(lostRoundTrip());return s;}],
    ['candidate',(s:ReturnType<typeof setup>)=>{s.enrichment.generateHypothesisCandidatePlan.mockRejectedValue(new HypothesisCandidateGeneratorError('TIMEOUT'));return s;}],
   ] as const){
    const s=arrange(maximalRun(setup({confidence:singleTargetConfidence()})));
    await s.service.dispatch(JSON.stringify(event()));
    expect(providerCalls(s)[providerKey]).toBe(1);
   }});

  it('telemetry stays bounded and fail-soft: a throwing recorder never changes the execution',async()=>{
   const s=maximalRun(setup({confidence:singleTargetConfidence()}));
   (s.budgetTelemetry.recordPostResponseProviderBudget as jest.Mock).mockImplementation(()=>{throw new Error('telemetry exporter down');});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(providerCalls(s)).toEqual({association:1,intent:1,candidate:1});
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);});

  it('emits only bounded provider-budget dimensions and never an identifier or payload',async()=>{
   const s=maximalRun(setup({confidence:singleTargetConfidence()}));
   await s.service.dispatch(JSON.stringify(event()));
   const calls=(s.budgetTelemetry.recordPostResponseProviderBudget as jest.Mock).mock.calls;
   expect(calls.length).toBeGreaterThan(0);
   const forbidden=[id.execution,id.user,id.session,id.turn,id.event,id.evidence,durableCandidate().statement,intent().problem.text];
   for(const call of calls){
    expect(POST_RESPONSE_PROVIDER_EFFECTS_V1 as readonly string[]).toContain(call[0]);
    expect(['AUTHORIZED','RECOVERED','EXHAUSTED']).toContain(call[1]);
    expect(['FAST','DEEP']).toContain(call[2]);
    expect(call).toHaveLength(3);
    for(const secret of forbidden) expect(JSON.stringify(call)).not.toContain(secret);
   }});

  // S8A-03 CP2 (QIR-005 v2): the background Personal Understanding capture is the fourth provider effect. It runs after
  // the deterministic MEMORY_WRITE and before Association, under the same durable claim / recovery / budget rules.
  const capturePlan={message:'أنا ساكن في المعادي',backlog:[],current:[]};
  const captureCommand={items:[],index:[]};
  const withCapture=(plan:unknown=capturePlan,effects:unknown[]=[])=>{
   const understanding={prepare:jest.fn().mockResolvedValue(plan),propose:jest.fn().mockResolvedValue(captureCommand)};
   return{...setup({understanding,effects,confidence:singleTargetConfidence()}),understanding};};
  const recordedCapture=(overrides:Record<string,unknown>={})=>({effect_key:'UNDERSTANDING_CAPTURE_PROVIDER',state:'COMPLETED',result_code:'UNDERSTANDING_RECORDED',result_reference:null,result_payload:{memoryIds:[id.evidence],indexedMemoryIds:[]},...overrides});

  it('S8A-03 v2 - the maximal execution spends exactly four slots: capture, then the three v1 effects, never a fifth',async()=>{
   const s=withCapture();maximalRun(s);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);
   expect(decisionsFor(s,'AUTHORIZED')).toEqual(['UNDERSTANDING_CAPTURE_PROVIDER','ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER']);
   expect(decisionsFor(s,'AUTHORIZED')).toHaveLength(POST_RESPONSE_PROVIDER_CALL_BUDGET_V2);
   expect(decisionsFor(s,'EXHAUSTED')).toEqual([]);
   for(const effect of POST_RESPONSE_PROVIDER_EFFECTS_V2) expect(claimsFor(s,effect)).toBe(1);
   expect(s.understanding.propose).toHaveBeenCalledTimes(1);
   expect(s.ledger.completeUnderstandingCapture).toHaveBeenCalledWith(id.execution,captureCommand,1);
   const order=(mock:jest.Mock)=>mock.mock.invocationCallOrder[0];
   // After the unchanged deterministic MEMORY_WRITE (its fresh Evidence still drives Association), before Association.
   expect(order(s.enrichment.evaluateAndWriteMemory as jest.Mock)).toBeLessThan(order(s.understanding.prepare));
   expect(order(s.understanding.prepare)).toBeLessThan(order(s.understanding.propose));
   expect(order(s.ledger.completeUnderstandingCapture as jest.Mock)).toBeLessThan(order(s.association.prepare as jest.Mock));
   expect(s.understanding.prepare).toHaveBeenCalledWith(expect.objectContaining({userId:id.user}),'Why do I repeat this pattern?');});

  it('S8A-03 v2 - nothing to capture means no claim, no slot and no provider call',async()=>{
   const s=withCapture(null);maximalRun(s);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(claimsFor(s,'UNDERSTANDING_CAPTURE_PROVIDER')).toBe(0);
   expect(s.understanding.propose).not.toHaveBeenCalled();
   expect(decisionsFor(s,'AUTHORIZED')).toEqual(['ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER']);});

  it('S8A-03 v2 - a read failure before the claim leaves the execution retryable and claims nothing',async()=>{
   const s=withCapture();s.understanding.prepare.mockRejectedValueOnce(new Error('read failed'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(claimsFor(s,'UNDERSTANDING_CAPTURE_PROVIDER')).toBe(0);
   expect(s.association.prepare).not.toHaveBeenCalled();
   expect(s.ledger.finish).not.toHaveBeenCalled();});

  it('S8A-03 v2 - a lost claim or a lost completion stops without a provider replay or a later stage',async()=>{
   const lostClaim=withCapture();lostClaim.ledger.claim.mockImplementation(async(_execution,key)=>key!=='UNDERSTANDING_CAPTURE_PROVIDER');
   await expect(lostClaim.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(lostClaim.understanding.propose).not.toHaveBeenCalled();
   expect(lostClaim.association.prepare).not.toHaveBeenCalled();
   const lostCompletion=withCapture();lostCompletion.ledger.completeUnderstandingCapture.mockResolvedValueOnce('NO_OP');
   await expect(lostCompletion.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(lostCompletion.understanding.propose).toHaveBeenCalledTimes(1);
   expect(lostCompletion.association.prepare).not.toHaveBeenCalled();
   expect(lostCompletion.ledger.finish).not.toHaveBeenCalled();});

  // RE-ANCHORED by CTKL-01 C-16: the interrupted capture is left CLAIMED for the next delivery's one bounded recovery.
  it('S8A-03 v2 - a failure after the claim leaves the capture for the bounded recovery; the slot stays spent',async()=>{
   const s=withCapture();s.ledger.completeUnderstandingCapture.mockRejectedValueOnce(lostRoundTrip());
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.ledger.finish).not.toHaveBeenCalled();
   expect(decisionsFor(s,'AUTHORIZED')).toEqual(['UNDERSTANDING_CAPTURE_PROVIDER']);
   expect(s.association.prepare).not.toHaveBeenCalled();});

  it('S8A-03 v2 - redelivery recovers a valid durable capture result without a second call or claim',async()=>{
   // S8A-03 Living Personal Memory (0172): the payload may also name the existing Memories restated or ended.
   for(const durable of[recordedCapture(),recordedCapture({result_code:'NO_UNDERSTANDING_RECORDED',result_payload:null}),
    recordedCapture({result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:[id.evidence]}}),
    // S8A-03 Open Understanding (0173): the payload may also name the Memories forgotten or replaced by a correction.
    recordedCapture({result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:[],retiredMemoryIds:[id.evidence]}}),
    // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0223): a proposed operation that did not apply is counted, content-free.
    recordedCapture({result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:[],retiredMemoryIds:[id.evidence],skippedOperations:2}}),
    recordedCapture({result_code:'NO_UNDERSTANDING_RECORDED',result_payload:{skippedOperations:25}})]){
    const s=withCapture(capturePlan,[memoryWriteEffect(),durable]);maximalRun(s);
    await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
    expect(s.understanding.prepare).not.toHaveBeenCalled();
    expect(s.understanding.propose).not.toHaveBeenCalled();
    expect(claimsFor(s,'UNDERSTANDING_CAPTURE_PROVIDER')).toBe(0);
    expect(decisionsFor(s,'RECOVERED')).toContain('UNDERSTANDING_CAPTURE_PROVIDER');
    expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',1);}});

  it.each([
   // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0223): the skipped count is a positive integer, only beside the v3 lists or alone (0291: payload sanity bounds).
   {result_code:'NO_UNDERSTANDING_RECORDED',result_payload:{skippedOperations:0}},
   {result_code:'NO_UNDERSTANDING_RECORDED',result_payload:{skippedOperations:10_000}},
   {result_code:'NO_UNDERSTANDING_RECORDED',result_payload:{skippedOperations:1.5}},
   {result_code:'NO_UNDERSTANDING_RECORDED',result_payload:{skippedOperations:'1'}},
   {result_code:'NO_UNDERSTANDING_RECORDED',result_payload:{skippedOperations:1,memoryIds:[]}},
   {result_code:'NO_UNDERSTANDING_RECORDED',result_payload:[]},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{skippedOperations:1}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[id.evidence],indexedMemoryIds:[],skippedOperations:1}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:[],retiredMemoryIds:[],skippedOperations:1}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:[],retiredMemoryIds:[id.evidence],skippedOperations:0}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[],indexedMemoryIds:[]}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:['not-a-uuid'],indexedMemoryIds:[]}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[id.evidence],indexedMemoryIds:[],content:'x'}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:[]}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:['not-a-uuid']}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:Array.from({length:14},(_,n)=>id.evidence.slice(0,-2)+String(n).padStart(2,'0'))}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:[],retiredMemoryIds:[]}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:[],retiredMemoryIds:['not-a-uuid']}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:[],indexedMemoryIds:[],updatedMemoryIds:[],retiredMemoryIds:Array.from({length:1_025},(_,n)=>id.evidence.slice(0,-4)+String(n).padStart(4,'0'))}},
   {result_code:'UNDERSTANDING_RECORDED',result_payload:{memoryIds:Array.from({length:1_025},(_,n)=>id.evidence.slice(0,-4)+String(n).padStart(4,'0')),indexedMemoryIds:[],updatedMemoryIds:[],retiredMemoryIds:[]}},
   {result_code:'NO_UNDERSTANDING_RECORDED',result_payload:{memoryIds:[id.evidence],indexedMemoryIds:[]}},
   {result_code:'UNDERSTANDING_RECORDED',result_reference:`memory:${id.evidence}`},
   {result_code:null,result_payload:null},
  ])('S8A-03 v2 - quarantines an invalid durable capture result without a provider replay: %o',async overrides=>{
   const s=withCapture(capturePlan,[memoryWriteEffect(),recordedCapture(overrides)]);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.understanding.propose).not.toHaveBeenCalled();
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','UNDERSTANDING_CAPTURE_PROVIDER',1);});

  // RE-ANCHORED by CTKL-01 C-16: a claim no earlier attempt holds (the fixture's attempt 1) is the integrity quarantine.
  it('S8A-03 v2 - a claimed capture on redelivery is indeterminate and quarantined before any work',async()=>{
   const s=withCapture(capturePlan,[{effect_key:'UNDERSTANDING_CAPTURE_PROVIDER',state:'CLAIMED',result_code:null,result_reference:null,result_payload:null}]);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','EFFECT_RECOVERY',1);
   expect(s.understanding.prepare).not.toHaveBeenCalled();
   expect(s.understanding.propose).not.toHaveBeenCalled();});

  // ------------------------------------------------------------------------------------------------------------------------
  // CTKL-01 C-16 (QAN-BL-INTEL-13, migration 0224): the fenced, bounded recovery of an interrupted effect. FAKE providers.
  // The delivery is the execution's attempt N (its fence epoch); an effect attempt N-1 left CLAIMED is recovered ONCE.
  const asAttempt=<T extends ReturnType<typeof setup>>(s:T,attempt:number):T=>{(s.ledger.acquire as jest.Mock).mockResolvedValue({id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:'ALLOW',state:'RUNNING',attempt_count:attempt});return s;};
  const interruptedBy=(effect:string,claimAttempt:number,recoveredFrom:number|null=null)=>({effect_key:effect,state:'CLAIMED',result_code:null,result_reference:null,result_payload:null,claim_attempt:claimAttempt,recovered_from_attempt:recoveredFrom,recovery_disposition:recoveredFrom===null?null:'RECLAIMED'});
  const before={ASSOCIATION_PROVIDER:()=>[memoryWriteEffect()],INTENT_PROVIDER:()=>[memoryWriteEffect(),associationEffect(),updateBatchEffect()],
   CANDIDATE_PROVIDER:()=>[memoryWriteEffect(),associationEffect(),updateBatchEffect(),intentEffect()]};
  const callsOf=(s:ReturnType<typeof setup>&{understanding?:{propose:jest.Mock}})=>({...providerCalls(s),capture:s.understanding?.propose.mock.calls.length??0});
  const providerKey={ASSOCIATION_PROVIDER:'association',INTENT_PROVIDER:'intent',CANDIDATE_PROVIDER:'candidate',UNDERSTANDING_CAPTURE_PROVIDER:'capture'} as const;
  const arrangeInterrupted=(effect:keyof typeof providerKey,attempt:number,recoveredFrom:number|null=null)=>{
   const claimed=interruptedBy(effect,attempt-1,recoveredFrom);
   const s=effect==='UNDERSTANDING_CAPTURE_PROVIDER'?withCapture(capturePlan,[memoryWriteEffect(),claimed]):setup({effects:[...before[effect](),claimed],confidence:singleTargetConfidence()});
   return asAttempt(maximalRun(s),attempt) as ReturnType<typeof withCapture>;};

  it.each(['UNDERSTANDING_CAPTURE_PROVIDER','ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER'] as const)('C-16 - an interrupted %s is re-run exactly once through the recovery slot and the execution completes, without a new user message',async effect=>{
   const s=arrangeInterrupted(effect,2);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   // ONE bounded extra provider request for the interrupted effect; zero for the durable ones before it.
   expect(callsOf(s)[providerKey[effect]]).toBe(1);
   expect(s.ledger.reclaim).toHaveBeenCalledTimes(1);
   expect(s.ledger.reclaim).toHaveBeenCalledWith(id.execution,effect,2);
   expect(claimsFor(s,effect)).toBe(0);
   // The recovery slot is spent (recorded AUTHORIZED) only after the durable re-claim, never a refund of the primary slot.
   expect(decisionsFor(s,'AUTHORIZED').filter(key=>key===effect)).toEqual([effect]);
   expect(decisionsFor(s,'EXHAUSTED')).toEqual([]);
   expect(s.ledger.finish).toHaveBeenCalledTimes(1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',2);
   // Every command this delivery issued carried ITS attempt (the fence epoch).
   for(const mock of [s.ledger.claim,s.ledger.completeAssociation,s.ledger.completeIntent,s.ledger.completeCandidateProvider,s.ledger.persistHypothesisGeneration,s.ledger.executeConfidenceBatch,s.ledger.completeUnderstandingCapture])
    for(const call of (mock as jest.Mock).mock.calls)expect(call[call.length-1]).toBe(2);});

  // Task 6 OC (0230) supersedes "there is no third request": an exhausted effect is RE-DRIVEN automatically by the current
  // owner's delivery - the database clears the used recovery under the fence - and recovered ONCE more through the same
  // re-claim and the same QIR-005 recovery slot, reconstructed from the re-read durable ledger.
  it.each(['UNDERSTANDING_CAPTURE_PROVIDER','ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER'] as const)('Task 6 OC - a recovered %s interrupted AGAIN is re-driven automatically: exactly one more request, and the execution completes',async effect=>{
   const s=arrangeInterrupted(effect,3,1);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.redriveRecoveryAutomatically).toHaveBeenCalledTimes(1);
   expect(s.ledger.redriveRecoveryAutomatically).toHaveBeenCalledWith(id.execution,effect,3);
   // The re-drive is decided BEFORE the budget is rebuilt: the effects are re-read once more.
   expect((s.ledger.effects as jest.Mock).mock.calls.length).toBeGreaterThanOrEqual(2);
   expect(callsOf(s)[providerKey[effect]]).toBe(1);
   expect(s.ledger.reclaim).toHaveBeenCalledTimes(1);
   expect(s.ledger.reclaim).toHaveBeenCalledWith(id.execution,effect,3);
   expect(decisionsFor(s,'AUTHORIZED').filter(key=>key===effect)).toEqual([effect]);
   expect(decisionsFor(s,'EXHAUSTED')).toEqual([]);
   expect(s.ledger.finish).toHaveBeenCalledTimes(1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',3);});

  it.each([['DELIVERY_CEILING',true],['NOT_EXHAUSTED',true],['FENCED',false]] as const)('Task 6 OC - the database answers the automatic re-drive %s: no provider request; exhausted durably unless fenced',async(answer,terminal)=>{
   const s=arrangeInterrupted('INTENT_PROVIDER',3,1);(s.ledger.redriveRecoveryAutomatically as jest.Mock).mockResolvedValue(answer);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(providerCalls(s).intent).toBe(0);
   expect(s.ledger.reclaim).not.toHaveBeenCalled();
   expect(s.enrichment.readCanonicalSourceTurn).not.toHaveBeenCalled();
   if(terminal)expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','INTENT_PROVIDER_RECOVERY_EXHAUSTED',3);
   else expect(s.ledger.finish).not.toHaveBeenCalled();});

  it('Task 6 OC - a database failure of the automatic re-drive is not swallowed (the delivery is retried, nothing is finished)',async()=>{
   const s=arrangeInterrupted('INTENT_PROVIDER',3,1);(s.ledger.redriveRecoveryAutomatically as jest.Mock).mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
   expect(providerCalls(s).intent).toBe(0);
   expect(s.ledger.finish).not.toHaveBeenCalled();});

  const interruptDuringRecovery=(s:ReturnType<typeof withCapture>,effect:keyof typeof providerKey)=>{
   if(effect==='UNDERSTANDING_CAPTURE_PROVIDER')s.ledger.completeUnderstandingCapture.mockRejectedValue(lostRoundTrip());
   else if(effect==='ASSOCIATION_PROVIDER')s.association.proposeAndAuthorize.mockRejectedValue(new HypothesisEvidenceAssociationProviderError('UNAVAILABLE'));
   else if(effect==='INTENT_PROVIDER')s.extraction.extract.mockRejectedValue(lostRoundTrip());
   else s.enrichment.generateHypothesisCandidatePlan.mockRejectedValue(new HypothesisCandidateGeneratorError('UNAVAILABLE'));};
  // Task 6 OC (0230): an interruption DURING the recovery is left recoverable (non-ACK, the existing delivery cadence) - the
  // next delivery re-drives it automatically. Only where that next delivery would be 0022's last (attempt 5) does it end now.
  it.each(['UNDERSTANDING_CAPTURE_PROVIDER','ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER'] as const)('Task 6 OC - an interruption DURING the recovery of %s is left for the next delivery (one extra call, nothing finished)',async effect=>{
   const s=arrangeInterrupted(effect,2);interruptDuringRecovery(s,effect);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(callsOf(s)[providerKey[effect]]).toBe(1);
   expect(s.ledger.redriveRecoveryAutomatically).not.toHaveBeenCalled();
   expect(s.ledger.finish).not.toHaveBeenCalled();});

  it.each(['UNDERSTANDING_CAPTURE_PROVIDER','ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER'] as const)('C-16 / Task 6 OC - an interruption DURING the recovery of %s at attempt 4 ends the execution durably at once: no delivery below the ceiling remains',async effect=>{
   const s=arrangeInterrupted(effect,4);
   if(effect==='UNDERSTANDING_CAPTURE_PROVIDER')s.ledger.completeUnderstandingCapture.mockRejectedValue(lostRoundTrip());
   else if(effect==='ASSOCIATION_PROVIDER')s.association.proposeAndAuthorize.mockRejectedValue(new HypothesisEvidenceAssociationProviderError('UNAVAILABLE'));
   else if(effect==='INTENT_PROVIDER')s.extraction.extract.mockRejectedValue(lostRoundTrip());
   else s.enrichment.generateHypothesisCandidatePlan.mockRejectedValue(new HypothesisCandidateGeneratorError('UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(callsOf(s)[providerKey[effect]]).toBe(1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT',`${effect}_RECOVERY_EXHAUSTED`,4);});

  // Review F1: only a GENUINE interruption reaches the recovery. A typed deterministic failure - the provider's
  // INVALID_STRUCTURED_OUTPUT / PROVIDER_ERROR, a database refusal, an untyped error - quarantines at once at the effect's
  // own stage, ACKs, and makes NO second request: nothing is left CLAIMED for a later delivery to re-run.
  type Deterministic='INVALID_STRUCTURED_OUTPUT'|'PROVIDER_ERROR';
  const failDeterministically=(s:ReturnType<typeof withCapture>,effect:'ASSOCIATION_PROVIDER'|'CANDIDATE_PROVIDER'|'UNDERSTANDING_CAPTURE_PROVIDER',code:Deterministic)=>{
   if(effect==='ASSOCIATION_PROVIDER')s.association.proposeAndAuthorize.mockRejectedValue(new HypothesisEvidenceAssociationProviderError(code));
   else if(effect==='CANDIDATE_PROVIDER')s.enrichment.generateHypothesisCandidatePlan.mockRejectedValue(new HypothesisCandidateGeneratorError(code));
   else s.understanding.propose.mockRejectedValue(new PersonalUnderstandingCaptureProviderError(code));};
  const arrangeFresh=(effect:'ASSOCIATION_PROVIDER'|'CANDIDATE_PROVIDER'|'UNDERSTANDING_CAPTURE_PROVIDER')=>
   maximalRun(effect==='UNDERSTANDING_CAPTURE_PROVIDER'?withCapture(capturePlan,[memoryWriteEffect()]):setup({effects:before[effect](),confidence:singleTargetConfidence()})) as ReturnType<typeof withCapture>;
  for(const recovering of [false,true]){
   it.each([
    ['ASSOCIATION_PROVIDER','INVALID_STRUCTURED_OUTPUT'],['ASSOCIATION_PROVIDER','PROVIDER_ERROR'],
    ['CANDIDATE_PROVIDER','INVALID_STRUCTURED_OUTPUT'],['CANDIDATE_PROVIDER','PROVIDER_ERROR'],
    ['UNDERSTANDING_CAPTURE_PROVIDER','INVALID_STRUCTURED_OUTPUT'],['UNDERSTANDING_CAPTURE_PROVIDER','PROVIDER_ERROR'],
   ] as const)(`C-16 F1 - ${recovering?'a recovering':'a first'} %s that fails with its typed %s quarantines at once at the effect stage: ACK, one request, nothing left to recover`,async(effect,code)=>{
    const s=recovering?arrangeInterrupted(effect,2):arrangeFresh(effect);
    failDeterministically(s,effect,code);
    await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
    expect(callsOf(s)[providerKey[effect]]).toBe(1);
    expect(s.ledger.finish).toHaveBeenCalledTimes(1);
    expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT',effect,recovering?2:1);});
  }
  it.each(['HYPOTHESIS_PERSISTENCE','UNDERSTANDING_CAPTURE_PROVIDER'] as const)('C-16 F1 - a database REFUSAL inside %s is deterministic: it quarantines at once and is never re-run',async effect=>{
   const s=effect==='HYPOTHESIS_PERSISTENCE'?eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateEffect()]})):arrangeFresh('UNDERSTANDING_CAPTURE_PROVIDER');
   if(effect==='HYPOTHESIS_PERSISTENCE')s.ledger.persistHypothesisGeneration.mockRejectedValue(refusedRoundTrip());
   else s.ledger.completeUnderstandingCapture.mockRejectedValue(refusedRoundTrip());
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT',effect,1);});
  // CTKL-01 Task 6 (PO-A1, 2026-12-06): the Intent extraction and the Personal Understanding capture now SURFACE a typed
  // transport failure (TIMEOUT / UNAVAILABLE) instead of settling it (NOT_AUTHORIZED / NO_UNDERSTANDING_RECORDED). The
  // dispatcher reads it as a genuine interruption: non-ACK, nothing durable written, the claim left for the bounded recovery.
  it.each(['TIMEOUT','UNAVAILABLE'] as const)('Task 6 PO-A1 - a first Intent request that fails with its typed %s is an interruption: non-ACK, no NOT_AUTHORIZED settled',async code=>{
   const s=eligibleRun(setup());s.extraction.extract.mockRejectedValue(new HypothesisIntentExtractionProviderError(code));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.extraction.extract).toHaveBeenCalledTimes(1);
   expect(s.ledger.completeIntent).not.toHaveBeenCalled();
   expect(s.ledger.finish).not.toHaveBeenCalled();});
  it.each(['TIMEOUT','UNAVAILABLE'] as const)('Task 6 PO-A1 - a first capture request that fails with its typed %s is an interruption: non-ACK, nothing completed',async code=>{
   const s=arrangeFresh('UNDERSTANDING_CAPTURE_PROVIDER');s.understanding.propose.mockRejectedValue(new PersonalUnderstandingCaptureProviderError(code));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(false);
   expect(s.understanding.propose).toHaveBeenCalledTimes(1);
   expect(s.ledger.completeUnderstandingCapture).not.toHaveBeenCalled();
   expect(s.ledger.finish).not.toHaveBeenCalled();});
  // ISR-01 Stage 2 (P-1, Product Owner 2026-12-18, corrected): a capture that keeps failing transiently is recovered AUTOMATICALLY
  // and BOUNDED by the existing 0224 / 0230 machinery - never by a person. The database half (claim, the one re-claim, the
  // automatic re-drive) is modelled faithfully on one in-memory ledger that lives across the deliveries of ONE execution.
  const captureLifecycle=(telemetry?:TelemetryService)=>{
   const base=withCapture(capturePlan,[memoryWriteEffect()]);const s=maximalRun(telemetry?{...setup({understanding:base.understanding,effects:[memoryWriteEffect()],confidence:singleTargetConfidence(),telemetry}),understanding:base.understanding}:base) as ReturnType<typeof withCapture>;
   type Row={effect_key:string;state:string;result_code:null;result_reference:null;result_payload:null;claim_attempt:number;recovered_from_attempt:number|null;recovery_disposition:string|null};
   const rows:unknown[]=[memoryWriteEffect()];const capture=()=>rows.find(row=>(row as Row).effect_key==='UNDERSTANDING_CAPTURE_PROVIDER') as Row|undefined;
   (s.ledger.effects as jest.Mock).mockImplementation(async()=>rows.map(row=>({...(row as object)})));
   (s.ledger.claim as jest.Mock).mockImplementation(async(_execution:string,effect:string,attempt:number)=>{if(effect!=='UNDERSTANDING_CAPTURE_PROVIDER')return true;if(capture())return false;rows.push({effect_key:effect,state:'CLAIMED',result_code:null,result_reference:null,result_payload:null,claim_attempt:attempt,recovered_from_attempt:null,recovery_disposition:null});return true;});
   (s.ledger.reclaim as jest.Mock).mockImplementation(async(_execution:string,_effect:string,attempt:number)=>{const row=capture();if(!row||row.state!=='CLAIMED'||row.claim_attempt>=attempt)return'NO_OP';if(row.recovered_from_attempt!==null)return'RECOVERY_EXHAUSTED';row.recovered_from_attempt=row.claim_attempt;row.claim_attempt=attempt;row.recovery_disposition='RECLAIMED';return'RECLAIMED';});
   (s.ledger.redriveRecoveryAutomatically as jest.Mock).mockImplementation(async(_execution:string,_effect:string,attempt:number)=>{if(attempt>=5)return'DELIVERY_CEILING';const row=capture();if(!row||row.state!=='CLAIMED'||row.recovered_from_attempt===null||row.claim_attempt>=attempt)return'NOT_EXHAUSTED';row.recovered_from_attempt=null;row.recovery_disposition=null;return'REDRIVEN';});
   (s.ledger.executeConfidenceBatch as jest.Mock).mockImplementation(async()=>{rows.push(singleTargetConfidence());return'COMPLETED';});
   const deliver=(attempt:number)=>asAttempt(s,attempt).service.dispatch(JSON.stringify(event()));
   return{s,deliver,capture};};
  it.each(['TIMEOUT','UNAVAILABLE'] as const)('P-1 - a capture that fails with %s at EVERY delivery is re-sent automatically three times and no more: four requests, then the durable visible quarantine',async code=>{
   const telemetry={recordOperationalOutcome:jest.fn()} as unknown as TelemetryService;
   const{s,deliver,capture}=captureLifecycle(telemetry);s.understanding.propose.mockRejectedValue(new PersonalUnderstandingCaptureProviderError(code));
   // Attempts 1 - 3 are NOT acknowledged and finish nothing: the consumer re-delivers each after its fixed retry delay.
   for(const attempt of [1,2,3]){await expect(deliver(attempt)).resolves.toBe(false);expect(s.understanding.propose).toHaveBeenCalledTimes(attempt);expect(s.ledger.finish).not.toHaveBeenCalled();}
   // Attempt 4 is the last delivery below 0022's ceiling: its interruption ends the execution, acknowledged, durably.
   await expect(deliver(4)).resolves.toBe(true);
   expect(s.understanding.propose).toHaveBeenCalledTimes(4);
   expect(s.ledger.completeUnderstandingCapture).not.toHaveBeenCalled();
   // No person and no operator command: the one recovery (attempt 2), then the database's automatic re-drive at 3 and at 4.
   expect((s.ledger.reclaim as jest.Mock).mock.calls.map(call=>call[2])).toEqual([2,3,4]);
   expect((s.ledger.redriveRecoveryAutomatically as jest.Mock).mock.calls).toEqual([[id.execution,'UNDERSTANDING_CAPTURE_PROVIDER',3],[id.execution,'UNDERSTANDING_CAPTURE_PROVIDER',4]]);
   expect(s.ledger.finish).toHaveBeenCalledTimes(1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','UNDERSTANDING_CAPTURE_PROVIDER_RECOVERY_EXHAUSTED',4);
   // Nothing silent: the effect is still CLAIMED (the operator override of 0224 can reopen it) and the end is counted.
   expect(capture()).toMatchObject({state:'CLAIMED',claim_attempt:4,recovered_from_attempt:3});
   expect((telemetry.recordOperationalOutcome as jest.Mock).mock.calls.filter(([domain])=>domain==='POST_RESPONSE_EFFECT_RECOVERY').map(call=>call[2])).toEqual(['reclaimed','redriven','reclaimed','redriven','reclaimed','exhausted']);
   // Nothing after the capture ran on behalf of an execution that never got past it.
   expect(providerCalls(s)).toEqual({association:0,intent:0,candidate:0});
   // Not a retry storm: every re-delivery waits the consumer's fixed delay (no backoff growth: first = max = 30 s).
   expect(POST_RESPONSE_RETRY_POLICY).toEqual({firstBackoffMs:30_000,maxBackoffMs:30_000});});
  it.each([2,3,4] as const)('P-1 - a capture that timed out before and answers at delivery %i is recorded then: the execution completes with no human step',async answeredAt=>{
   const{s,deliver}=captureLifecycle();s.understanding.propose.mockRejectedValue(new PersonalUnderstandingCaptureProviderError('TIMEOUT'));
   for(let attempt=1;attempt<answeredAt;attempt++)await expect(deliver(attempt)).resolves.toBe(false);
   s.understanding.propose.mockResolvedValue(captureCommand);
   await expect(deliver(answeredAt)).resolves.toBe(true);
   expect(s.understanding.propose).toHaveBeenCalledTimes(answeredAt);
   expect(s.ledger.completeUnderstandingCapture).toHaveBeenCalledTimes(1);
   expect((s.ledger.completeUnderstandingCapture as jest.Mock).mock.calls[0][2]).toBe(answeredAt);
   expect(s.ledger.finish).toHaveBeenCalledTimes(1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',answeredAt);});
  it.each(['INVALID_STRUCTURED_OUTPUT','PROVIDER_ERROR'] as const)('Task 6 PO-A1 - a typed deterministic Intent failure %s that reaches the dispatcher is never an interruption: quarantined at once',async code=>{
   const s=eligibleRun(setup());s.extraction.extract.mockRejectedValue(new HypothesisIntentExtractionProviderError(code));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.extraction.extract).toHaveBeenCalledTimes(1);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','INTENT_PROVIDER',1);});
  it('C-16 F1 - an untyped error (a validation failure, a malformed answer) is never mistaken for an interruption',async()=>{
   const s=eligibleRun(setup({effects:[memorySkipEffect(),intentEffect(),candidateEffect()]}));
   s.ledger.persistHypothesisGeneration.mockRejectedValue(new Error('POST_RESPONSE_DATABASE_UNAVAILABLE'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_PERSISTENCE',1);});
  it('C-16 F3 - the exhausted terminal is observable: one content-free counter with the effect, beside the durable stage',async()=>{
   const telemetry={recordOperationalOutcome:jest.fn()} as unknown as TelemetryService;
   const s=asAttempt(maximalRun(setup({effects:[...before.CANDIDATE_PROVIDER(),interruptedBy('CANDIDATE_PROVIDER',3,null)],confidence:singleTargetConfidence(),telemetry})),4);
   s.enrichment.generateHypothesisCandidatePlan.mockRejectedValue(new HypothesisCandidateGeneratorError('TIMEOUT'));
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   const recorded=(telemetry.recordOperationalOutcome as jest.Mock).mock.calls.filter(([domain])=>domain==='POST_RESPONSE_EFFECT_RECOVERY');
   expect(recorded).toEqual([['POST_RESPONSE_EFFECT_RECOVERY','candidate_provider','reclaimed'],['POST_RESPONSE_EFFECT_RECOVERY','candidate_provider','exhausted']]);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','CANDIDATE_PROVIDER_RECOVERY_EXHAUSTED',4);});
  it('Task 6 OC - the automatic re-drive is observable: one content-free redriven counter with the effect, before the re-claim',async()=>{
   const telemetry={recordOperationalOutcome:jest.fn()} as unknown as TelemetryService;
   const s=asAttempt(maximalRun(setup({effects:[...before.CANDIDATE_PROVIDER(),interruptedBy('CANDIDATE_PROVIDER',2,1)],confidence:singleTargetConfidence(),telemetry})),3);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   const recorded=(telemetry.recordOperationalOutcome as jest.Mock).mock.calls.filter(([domain])=>domain==='POST_RESPONSE_EFFECT_RECOVERY');
   expect(recorded).toEqual([['POST_RESPONSE_EFFECT_RECOVERY','candidate_provider','redriven'],['POST_RESPONSE_EFFECT_RECOVERY','candidate_provider','reclaimed']]);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',3);});

  it.each([['FENCED',false],['NOT_CLAIMED',false],['RECOVERY_EXHAUSTED',true]] as const)('C-16 - the database answers the re-claim %s: no provider request is made',async(answer,terminal)=>{
   const s=arrangeInterrupted('INTENT_PROVIDER',2);(s.ledger.reclaim as jest.Mock).mockResolvedValue(answer);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(providerCalls(s).intent).toBe(0);
   // A spent recovery slot is never recorded for a re-claim that did not succeed.
   expect(decisionsFor(s,'AUTHORIZED')).not.toContain('INTENT_PROVIDER');
   if(terminal)expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','INTENT_PROVIDER_RECOVERY_EXHAUSTED',2);
   else expect(s.ledger.finish).not.toHaveBeenCalled();});

  it('C-16 - an interrupted HYPOTHESIS_PERSISTENCE (one atomic command: it never committed) is re-run once, with no provider call',async()=>{
   const s=asAttempt(maximalRun(setup({effects:[...before.CANDIDATE_PROVIDER(),candidateEffect(),interruptedBy('HYPOTHESIS_PERSISTENCE',1)],confidence:singleTargetConfidence()})),2);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(providerCalls(s)).toEqual({association:0,intent:0,candidate:0});
   expect(s.ledger.reclaim).toHaveBeenCalledWith(id.execution,'HYPOTHESIS_PERSISTENCE',2);
   expect(s.ledger.persistHypothesisGeneration).toHaveBeenCalledWith(id.execution,2);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',2);
   const again=asAttempt(maximalRun(setup({effects:[...before.CANDIDATE_PROVIDER(),candidateEffect(),interruptedBy('HYPOTHESIS_PERSISTENCE',2,1)],confidence:singleTargetConfidence()})),3);
   await again.service.dispatch(JSON.stringify(event()));
   // Task 6 OC (0230): interrupted again, it is re-driven automatically and re-run once more - still no provider call.
   expect(again.ledger.redriveRecoveryAutomatically).toHaveBeenCalledWith(id.execution,'HYPOTHESIS_PERSISTENCE',3);
   expect(providerCalls(again)).toEqual({association:0,intent:0,candidate:0});
   expect(again.ledger.persistHypothesisGeneration).toHaveBeenCalledWith(id.execution,3);
   expect(again.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',3);
   const ceiling=asAttempt(maximalRun(setup({effects:[...before.CANDIDATE_PROVIDER(),candidateEffect(),interruptedBy('HYPOTHESIS_PERSISTENCE',4,3)],confidence:singleTargetConfidence()})),5);
   await ceiling.service.dispatch(JSON.stringify(event()));
   expect(ceiling.ledger.persistHypothesisGeneration).not.toHaveBeenCalled();
   expect(ceiling.ledger.redriveRecoveryAutomatically).not.toHaveBeenCalled();
   expect(ceiling.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','EFFECT_RECOVERY',5);});

  // A2: MEMORY_WRITE is never blindly replayed - the durable outcome decides.
  const memoryInterrupted=(recovery:unknown,recoveredFrom:number|null=null)=>{const s=asAttempt(maximalRun(setup({effects:[interruptedBy('MEMORY_WRITE',1,recoveredFrom)],confidence:singleTargetConfidence()})),recoveredFrom===null?2:3);(s.ledger.recoverMemoryWrite as jest.Mock).mockResolvedValue(recovery);return s;};
  it('C-16 A2 - committed and still CURRENT: completed from durable state, the writer is NOT re-run, the recovered Evidence feeds Association',async()=>{
   const evidence=`memory:${id.evidence}` as const;
   const s=memoryInterrupted({outcome:'COMPLETED',disposition:'CURRENT',freshEvidenceId:evidence});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.recoverMemoryWrite).toHaveBeenCalledWith(id.execution,2);
   expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
   expect(s.ledger.completeMemory).not.toHaveBeenCalled();
   expect(claimsFor(s,'MEMORY_WRITE')).toBe(0);
   expect(s.association.prepare).toHaveBeenCalledWith(expect.anything(),evidence);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',2);});
  it.each(['WITHDRAWN','CORRECTED','LAPSED','NOT_SELF','UNATTRIBUTED','OTHER'] as const)('C-16 A2 - committed but now %s: completed with NO fresh Evidence - never resurrected into Association',async disposition=>{
   const s=memoryInterrupted({outcome:'COMPLETED',disposition,freshEvidenceId:null});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
   expect(s.association.prepare).not.toHaveBeenCalled();
   expect(providerCalls(s).association).toBe(0);});
  it('C-16 A2 - not committed: this attempt holds the effect and the writer runs once more, fenced by the attempt',async()=>{
   const s=memoryInterrupted({outcome:'RECLAIMED'});
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.enrichment.evaluateAndWriteMemory).toHaveBeenCalledTimes(1);
   expect((s.enrichment.evaluateAndWriteMemory as jest.Mock).mock.calls[0][2]).toBe(2);
   expect(s.ledger.completeMemory).toHaveBeenCalledWith(id.execution,expect.objectContaining({decision:'WRITE'}),2);
   expect(claimsFor(s,'MEMORY_WRITE')).toBe(0);});
  it('C-16 A2 / Task 6 OC - a recovery interrupted again asks the durable state once more (a committed write still completes); nothing committed is re-driven automatically and decided again',async()=>{
   const committed=memoryInterrupted({outcome:'COMPLETED',disposition:'CURRENT',freshEvidenceId:`memory:${id.evidence}`},1);
   await committed.service.dispatch(JSON.stringify(event()));
   expect(committed.ledger.recoverMemoryWrite).toHaveBeenCalledWith(id.execution,3);
   expect(committed.ledger.finish).toHaveBeenCalledWith(id.execution,'COMPLETED','COMPLETED','DONE',3);
   expect(committed.ledger.redriveRecoveryAutomatically).not.toHaveBeenCalled();
   const redriven=memoryInterrupted({outcome:'RECOVERY_EXHAUSTED'},1);
   (redriven.ledger.recoverMemoryWrite as jest.Mock).mockResolvedValueOnce({outcome:'RECOVERY_EXHAUSTED'}).mockResolvedValueOnce({outcome:'RECLAIMED'});
   await expect(redriven.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(redriven.ledger.redriveRecoveryAutomatically).toHaveBeenCalledWith(id.execution,'MEMORY_WRITE',3);
   expect(redriven.ledger.recoverMemoryWrite).toHaveBeenCalledTimes(2);
   // The writer re-runs ONCE, fenced by this attempt; it re-checks the person's state at its own commit (0152).
   expect(redriven.enrichment.evaluateAndWriteMemory).toHaveBeenCalledTimes(1);
   expect((redriven.enrichment.evaluateAndWriteMemory as jest.Mock).mock.calls[0][2]).toBe(3);
   // Where the database refuses the re-drive, the execution ends exhausted and nothing is written.
   for(const answer of ['DELIVERY_CEILING','NOT_EXHAUSTED'] as const){
    const refused=memoryInterrupted({outcome:'RECOVERY_EXHAUSTED'},1);(refused.ledger.redriveRecoveryAutomatically as jest.Mock).mockResolvedValue(answer);
    await expect(refused.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
    expect(refused.ledger.recoverMemoryWrite).toHaveBeenCalledTimes(1);
    expect(refused.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
    expect(refused.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','MEMORY_WRITE_RECOVERY_EXHAUSTED',3);}
   const fenced=memoryInterrupted({outcome:'RECOVERY_EXHAUSTED'},1);(fenced.ledger.redriveRecoveryAutomatically as jest.Mock).mockResolvedValue('FENCED');
   await expect(fenced.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(fenced.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
   expect(fenced.ledger.finish).not.toHaveBeenCalled();});
  it('C-16 A2 - a stale owner of the recovery (FENCED / NOT_CLAIMED) writes nothing and finishes nothing',async()=>{
   for(const outcome of ['FENCED','NOT_CLAIMED']){
    const s=memoryInterrupted({outcome});
    await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
    expect(s.enrichment.evaluateAndWriteMemory).not.toHaveBeenCalled();
    expect(s.ledger.finish).not.toHaveBeenCalled();}});

  it.each([
   ['a claim held by THIS attempt',[interruptedBy('INTENT_PROVIDER',2)]],
   ['a claim held by a LATER attempt',[interruptedBy('INTENT_PROVIDER',3)]],
   ['two CLAIMED effects',[interruptedBy('MEMORY_WRITE',1),interruptedBy('INTENT_PROVIDER',1)]],
   ['a CLAIMED managed effect',[{effect_key:'HYPOTHESIS_UPDATE_BATCH',state:'CLAIMED',result_code:null,result_reference:null,result_payload:null}]],
  ] as const)('C-16 - %s is impossible under the sequential DAG and stays the integrity quarantine before any work',async(_label,effects)=>{
   const s=asAttempt(maximalRun(setup({effects:[...effects]})),2);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','EFFECT_RECOVERY',2);
   expect(s.ledger.reclaim).not.toHaveBeenCalled();expect(s.ledger.recoverMemoryWrite).not.toHaveBeenCalled();
   expect(s.enrichment.readCanonicalSourceTurn).not.toHaveBeenCalled();});

  it('C-16 - at the delivery ceiling (attempt 5) nothing is recovered: the CLAIMED row stays, observable',async()=>{
   const s=asAttempt(maximalRun(setup({effects:[interruptedBy('INTENT_PROVIDER',4)]})),5);
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED','INDETERMINATE_EFFECT','EFFECT_RECOVERY',5);
   expect(s.ledger.reclaim).not.toHaveBeenCalled();expect(providerCalls(s).intent).toBe(0);});

  it('C-16 - a claim made before 0224 (no recorded attempt) is recoverable once like any other',async()=>{
   const s=asAttempt(maximalRun(setup({effects:[...before.INTENT_PROVIDER(),{effect_key:'INTENT_PROVIDER',state:'CLAIMED',result_code:null,result_reference:null,result_payload:null}],confidence:singleTargetConfidence()})),2);
   await expect(s.service.dispatch(JSON.stringify(event()))).resolves.toBe(true);
   expect(s.ledger.reclaim).toHaveBeenCalledWith(id.execution,'INTENT_PROVIDER',2);
   expect(providerCalls(s).intent).toBe(1);});

  it('S8A-03 v2 - an exhausted budget is a terminal budget outcome, never a fifth call',async()=>{
   const s=withCapture();
   jest.spyOn(s.providerBudget,'open').mockImplementation(()=>new PostResponseProviderBudget(
    new Set(POST_RESPONSE_PROVIDER_EFFECTS_V2),(effect,decision)=>s.budgetTelemetry.recordPostResponseProviderBudget(effect,decision,'FAST')));
   await s.service.dispatch(JSON.stringify(event()));
   expect(s.understanding.propose).not.toHaveBeenCalled();
   expect(claimsFor(s,'UNDERSTANDING_CAPTURE_PROVIDER')).toBe(0);
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'QUARANTINED',POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_OUTCOME,POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_STAGE,1);});

 });

 // INTEL-TM-01 (CC-4): the ONE fail-soft step. It runs once for every ALLOW execution, after the canonical reread and
 // before anything that can end the execution early; its failure is one bounded signal and changes nothing else.
 describe('INTEL-TM-01 withdrawal housekeeping step',()=>{
  const run=async(step:jest.Mock,telemetry:{recordOperationalOutcome:jest.Mock})=>{const s=setup({telemetry:telemetry as unknown as TelemetryService});(s.enrichment as unknown as {reevaluateWithdrawnHypothesisEvidence:jest.Mock}).reevaluateWithdrawnHypothesisEvidence=step;const acked=await s.service.dispatch(JSON.stringify(event()));return{s,acked};};
  it('runs once with the authorized context, after the canonical reread and before HIM and the Memory write',async()=>{const step=jest.fn().mockResolvedValue(2),telemetry={recordOperationalOutcome:jest.fn()};const{s,acked}=await run(step,telemetry);
   expect(acked).toBe(true);expect(step).toHaveBeenCalledTimes(1);expect(step.mock.calls[0][0]).toMatchObject({userId:id.user,sessionId:id.session,sourceTurnId:id.turn});
   expect(s.enrichment.readCanonicalSourceTurn.mock.invocationCallOrder[0]).toBeLessThan(step.mock.invocationCallOrder[0]);
   expect(step.mock.invocationCallOrder[0]).toBeLessThan(s.enrichment.readHimBrainContextMaterialization.mock.invocationCallOrder[0]);
   expect(step.mock.invocationCallOrder[0]).toBeLessThan(s.enrichment.evaluateAndWriteMemory.mock.invocationCallOrder[0]);
   expect(telemetry.recordOperationalOutcome).toHaveBeenCalledWith('PERSONAL_EVIDENCE_TRUTH_MAINTENANCE','withdrawal_reevaluate','success');
   expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
  it.each([['a transport failure',new DataApiError(503),'transport_failure'],['an integrity failure',new Error('PERSONAL_EVIDENCE_REEVALUATION_INTEGRITY'),'integrity_failure']] as const)('%s is one bounded signal: no quarantine, no redelivery, every later step still runs',async(_name,error,outcome)=>{
   const step=jest.fn().mockRejectedValue(error),telemetry={recordOperationalOutcome:jest.fn()};const{s,acked}=await run(step,telemetry);
   expect(acked).toBe(true);expect(telemetry.recordOperationalOutcome).toHaveBeenCalledWith('PERSONAL_EVIDENCE_TRUTH_MAINTENANCE','withdrawal_reevaluate',outcome);
   expect(s.enrichment.evaluateAndWriteMemory).toHaveBeenCalledTimes(1);expect(s.enrichment.evaluateGenerationEligibility).toHaveBeenCalledTimes(1);
   expect(s.ledger.finish).toHaveBeenCalledTimes(1);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
  it('a throwing telemetry sink changes nothing either',async()=>{const step=jest.fn().mockRejectedValue(new Error('x')),telemetry={recordOperationalOutcome:jest.fn(()=>{throw new Error('meter down');})};const{s,acked}=await run(step,telemetry);
   expect(acked).toBe(true);expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE',expect.stringMatching(/^ELIGIBILITY_[A-Z_]+$/u),1);});
  it.each(['GUIDED','BLOCK'] as const)('a %s execution runs no housekeeping',async safety=>{const step=jest.fn().mockResolvedValue(0),s=setup();(s.enrichment as unknown as {reevaluateWithdrawnHypothesisEvidence:jest.Mock}).reevaluateWithdrawnHypothesisEvidence=step;
   s.ledger.acquire.mockResolvedValueOnce({id:id.execution,event_id:id.event,user_id:id.user,session_id:id.session,source_turn_id:id.turn,event_version:'2.0',processing_path:'FAST',safety_disposition:safety,state:'RUNNING',attempt_count:1} as never);
   await s.service.dispatch(JSON.stringify(event('2.0',safety)));expect(step).not.toHaveBeenCalled();});
 });

 // S8B-03 (CP1, E7 / A10): a LOW voice turn never feeds the Intent or Hypothesis generation; HIGH / MEDIUM and typed turns
 // continue exactly as before.
 it('INTEL-RECOVERY-01 P9: a Memory command turn is terminally NOT_ELIGIBLE before eligibility and any Intent provider work',async()=>{const s=setup();s.enrichment.evaluateGenerationEligibility.mockResolvedValue(eligible() as never);(s.enrichment as unknown as Record<string,jest.Mock>).readTurnIsMemoryCommand=jest.fn().mockResolvedValue(true);await s.service.dispatch(JSON.stringify(event()));expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','ELIGIBILITY_COMMAND_TURN',1);expect(s.enrichment.evaluateGenerationEligibility).not.toHaveBeenCalled();expect(s.ledger.claim).not.toHaveBeenCalledWith(id.execution,'INTENT_PROVIDER',1);expect(s.extraction.extract).not.toHaveBeenCalled();});
 it('INTEL-RECOVERY-01 P9: an ordinary eligible turn reaches the Intent model\'s judgement',async()=>{const s=setup();s.enrichment.evaluateGenerationEligibility.mockResolvedValue(eligible() as never);(s.enrichment as unknown as Record<string,jest.Mock>).readTurnIsMemoryCommand=jest.fn().mockResolvedValue(false);await s.service.dispatch(JSON.stringify(event())).catch(()=>undefined);expect(s.ledger.claim).toHaveBeenCalledWith(id.execution,'INTENT_PROVIDER',1);});
 it('S8B-03 E7: an eligible LOW voice turn is terminally NOT_ELIGIBLE before any Intent provider work',async()=>{const s=setup();s.enrichment.evaluateGenerationEligibility.mockResolvedValue(eligible() as never);(s.enrichment as unknown as Record<string,jest.Mock>).readTurnVoiceProvenance=jest.fn().mockResolvedValue({asrConfidenceBand:'LOW'});await s.service.dispatch(JSON.stringify(event()));expect(s.ledger.finish).toHaveBeenCalledWith(id.execution,'SKIPPED','NOT_ELIGIBLE','ELIGIBILITY_ASR_LOW',1);expect(s.ledger.claim).not.toHaveBeenCalledWith(id.execution,'INTENT_PROVIDER',1);expect(s.extraction.extract).not.toHaveBeenCalled();});
 it.each(['HIGH','MEDIUM'])('S8B-03 E7: an eligible %s voice turn continues to the Intent',async band=>{const s=setup();s.enrichment.evaluateGenerationEligibility.mockResolvedValue(eligible() as never);(s.enrichment as unknown as Record<string,jest.Mock>).readTurnVoiceProvenance=jest.fn().mockResolvedValue({asrConfidenceBand:band});await s.service.dispatch(JSON.stringify(event())).catch(()=>undefined);expect(s.ledger.claim).toHaveBeenCalledWith(id.execution,'INTENT_PROVIDER',1);});
});
