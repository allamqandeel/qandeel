import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { projectHimIntelligenceSnapshot } from '../human-model/him-intelligence-snapshot.projector';
import { readingRetrievalEntry, type DurableReadingRetrievalKeys } from '../hypothesis/reading-retrieval-keys.authority';
import { HIM_UUID, projectHimContextualCurrentSlot } from '../human-model/him-contextual-current-projection';
import {
  HIM_BRAIN_CONTEXT_MATERIALIZATION_SOURCE,
  HIM_BRAIN_CONTEXT_MAX_SIGNALS,
  himBrainContextRegistryEntry,
  type HimBrainContextDurableSignal,
  type HimBrainContextNumericValue,
} from '../human-model/him-brain-context.types';
import type { DurableHimBrainContextResult } from '../post-response-intelligence/durable-him-brain-context-result';
import { HimReasoningConsumptionService } from '../human-model/him-reasoning-consumption.service';
import { projectHimHypothesisGenerationContext, type HimHypothesisGenerationContext } from '../hypothesis/him-hypothesis-generation-context';
import { EVIDENCE_CANDIDATE_LIMIT, MAX_ELIGIBLE_EVIDENCE, projectEligibleEvidence } from '../memory/evidence.service';
import { MEMORY_WRITE_DUPLICATE_LOOKUP_LIMIT, MemoryWriteEvaluatorService, loadMachineAsrMemoryConfidence, machineAsrMemoryCandidate, screenMemoryCapture } from '../memory/memory-write-evaluator.service';
import type { MemoryRecord, MemoryType, MemoryWriteResult } from '../memory/memory.types';
import { interpretMemoryControl } from '../memory/memory-control.interpreter';
import { interpretInteractionPreferenceCommand } from '../interaction-preferences/interaction-preference-command.interpreter';
import type { EvidenceItem } from '../memory/evidence.types';
import type { SafetyDisposition } from '../conversation/safety-response-gate.types';
import { hypothesisInputBounded } from '../hypothesis/hypothesis-generation-eligibility.service';
import type { HypothesisGenerationEligibilityAssessment } from '../hypothesis/hypothesis-generation-eligibility.types';
import { MAX_ACTIVE_HYPOTHESES, type HypothesisRecord } from '../hypothesis/hypothesis.types';
import { MAX_GENERATED_HYPOTHESIS_CANDIDATES, type HypothesisCandidateGenerator, type HypothesisGenerationInput, type HypothesisGenerationRequest } from '../hypothesis/hypothesis-generation.types';
import { hypothesisCollisionKey, normalizeGenerationInput, supportingStatements, validateGenerationEvidenceIds, validateHypothesisCandidate } from '../hypothesis/hypothesis-generation.policy';
import { recordSensitiveInferenceRejections, sensitiveFreeRetrievalKeys } from '../cognition/sensitive-inference-decisions';
import { PERSONAL_EVIDENCE_REEVALUATION_LIMIT, projectEvidenceReliance, reliableOnly } from '../hypothesis/hypothesis-evidence-reliance';
import { authorizeSubjectGroundingHandles } from '../hypothesis/hypothesis-subject-grounding.authority';
import { authorizeReadingRelationships } from '../hypothesis/hypothesis-reading-relationship.authority';
import type { DurableReadingRelationshipSelection } from '../hypothesis/hypothesis-reading-relationship.types';
import type { AuthorizedSubjectGroundingUniverse, DurableSubjectGroundingSelection } from '../hypothesis/hypothesis-subject-grounding.types';
import type { DurableCandidateProviderResult, DurableGenerationCandidate } from '../post-response-intelligence/durable-generation-result';
import type { ConfidenceEvaluationRecord } from '../hypothesis/confidence.types';
import { isCanonicalHypothesisUpdateMutation, validateHypothesisUpdateRequest } from '../hypothesis/hypothesis-update.policy';
import type { HypothesisUpdateRequest, HypothesisUpdateResult } from '../hypothesis/hypothesis-update.types';
import { BackgroundIntelligenceExecutionContext, isBackgroundIntelligenceExecutionContext } from './background-intelligence-authority.service';
import { BACKGROUND_INTELLIGENCE_DATA_API } from './background-intelligence.types';
import { type BackgroundCanonicalSourceTurn, type BackgroundIntelligenceDataApiService } from './background-intelligence-data-api.service';

/** CTKL-01: the canonical UUID shape of a Reading id answered by the Session-context read. */
const CONTEXT_READING_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

@Injectable()
export class BackgroundIntelligenceEnrichmentService {
 constructor(@Inject(BACKGROUND_INTELLIGENCE_DATA_API)private readonly data:BackgroundIntelligenceDataApiService,private readonly evaluator:MemoryWriteEvaluatorService,private readonly himReasoning:HimReasoningConsumptionService,@Optional()private readonly cognition?:CognitionGateService){}
 // ISR-01 WP1.0 (0236): the read fence of the Memories this execution supplies to its capture: only what may be used now
 // (consent state, suppression marks at read time). FAIL-CLOSED: the gate answers nothing when it cannot answer.
 private async usableMemories<T>(context:BackgroundIntelligenceExecutionContext,rows:T[],id:(row:T)=>string):Promise<T[]>{return this.usableOf(context,'MEMORY',rows,id);}
 private async usableOf<T>(context:BackgroundIntelligenceExecutionContext,kind:'MEMORY'|'READING',rows:T[],id:(row:T)=>string):Promise<T[]>{if(!this.cognition||!Array.isArray(rows)||rows.length===0)return rows;const allowed=new Set(await this.cognition.usable(context.userId,kind,rows.map(id)));return rows.filter(row=>allowed.has(id(row)));}
 // S8B-02 P-1: the MACHINE_ASR band confidences, read once from controlled configuration; an invalid value refuses to start.
 private readonly machineAsrConfidence=loadMachineAsrMemoryConfidence();

 // HIM Runtime Consumption v1: the ONE high-level background HIM boundary. It
 // reads canonical CONVERSATION_SESSION source rows through the narrow
 // service-role data boundary, canonicalizes them with the SAME shared
 // snapshot projector the foreground uses, reuses the existing canonical HIM
 // reasoning semantics, and maps only the minimal provider-facing fields. Any
 // read/integrity failure throws - it is NEVER fabricated as EMPTY or as a
 // silently-omitted context - while a genuinely EMPTY canonical snapshot
 // proceeds as three explicit UNKNOWN metrics. Read/consume only: no HIM
 // mutation, no Evidence, no lifecycle, no Confidence.
 async readHimHypothesisGenerationContext(context:BackgroundIntelligenceExecutionContext):Promise<HimHypothesisGenerationContext>{
  this.assert(context);
  const rows=await this.data.readHimConversationSnapshot(context);
  const snapshot=projectHimIntelligenceSnapshot('CONVERSATION_SESSION',context.sessionId,rows);
  return projectHimHypothesisGenerationContext(this.himReasoning.transform(snapshot));
 }

 // QHIA-012 Brain Context materialization. The ONE background boundary that
 // turns eight context-bound canonical current readings into the small typed
 // durable result the NEXT foreground turn may consume.
 //
 // It reads the ONE execution-bound service-role source RPC (one request, all
 // eight frozen slots, no per-slot fan-out), then passes every returned
 // QHIA-004-compatible source row through the SAME shared
 // projectHimContextualCurrentSlot(...) projection the foreground uses - never a
 // second, divergent copy of current-intelligence validation.
 //
 // Only KNOWN canonical values become durable signals. UNKNOWN stays ABSENT: no
 // older value, no zero, no midpoint, no sibling metric, no family average, no
 // freshness inference, no confidence inference, no substitute of any kind. The
 // signals are never averaged, ranked, weighted, correlated, or reduced to a
 // composite, and no LLM, model router, provider, reranker, embedding or text
 // interpretation is involved at any point.
 //
 // A transport or integrity failure THROWS rather than degrading to a false
 // NO_HIM_BRAIN_CONTEXT: an authoritative "nothing to materialize" and a failed
 // read are different facts and this boundary never collapses them.
 async readHimBrainContextMaterialization(context:BackgroundIntelligenceExecutionContext,executionId:string):Promise<DurableHimBrainContextResult>{
  this.assert(context);
  if(typeof executionId!=='string'||!HIM_UUID.test(executionId))throw new Error('BACKGROUND_HIM_BRAIN_CONTEXT_EXECUTION_REQUIRED');
  const rows=await this.data.readHimBrainContextSource(context,executionId);
  if(!Array.isArray(rows)||rows.length>HIM_BRAIN_CONTEXT_MAX_SIGNALS)throw new Error('BACKGROUND_HIM_BRAIN_CONTEXT_INTEGRITY');
  const signals:HimBrainContextDurableSignal[]=[];
  let previousSlotOrder=0;
  for(const row of rows){
   if(row===null||typeof row!=='object')throw new Error('BACKGROUND_HIM_BRAIN_CONTEXT_INTEGRITY');
   // Exact registry order and identity: strictly increasing frozen ordinals
   // prove fixed order and the absence of a duplicate slot in one rule, and
   // each slot must carry exactly its own frozen label and context kind.
   if(typeof row.brain_slot_order!=='number'||row.brain_slot_order<=previousSlotOrder)throw new Error('BACKGROUND_HIM_BRAIN_CONTEXT_INTEGRITY');
   previousSlotOrder=row.brain_slot_order;
   const registry=himBrainContextRegistryEntry(row.brain_slot_order);
   if(!registry||row.brain_slot!==registry.slot||row.context_kind!==registry.contextKind)throw new Error('BACKGROUND_HIM_BRAIN_CONTEXT_INTEGRITY');
   if(typeof row.context_id!=='string'||!HIM_UUID.test(row.context_id))throw new Error('BACKGROUND_HIM_BRAIN_CONTEXT_INTEGRITY');
   // The shared frozen QHIA-004 projection decides KNOWN vs UNKNOWN, exactly as
   // it does for every existing foreground consumer.
   const metric=projectHimContextualCurrentSlot(row,registry.metricKey,registry.slotOrder,registry.contextKind,row.context_id);
   if(metric.knowledgeState!=='KNOWN')continue;
   if(metric.numericValue===null||!Number.isSafeInteger(metric.numericValue))throw new Error('BACKGROUND_HIM_BRAIN_CONTEXT_INTEGRITY');
   signals.push({
    slotOrder:registry.slotOrder,slot:registry.slot,contextKind:registry.contextKind,contextId:row.context_id,
    numericValue:metric.numericValue as HimBrainContextNumericValue,
    semanticMappingStatus:metric.semanticMappingStatus,semanticType:metric.semanticType,
    // Never derived here, and never derived anywhere downstream.
    freshnessState:'UNASSESSED',confidenceState:'UNASSESSED',
   });
  }
  return signals.length===0
   ?{code:'NO_HIM_BRAIN_CONTEXT'}
   :{code:'HIM_BRAIN_CONTEXT_MATERIALIZED',payload:{contractVersion:1,source:HIM_BRAIN_CONTEXT_MATERIALIZATION_SOURCE,sourceTurnId:context.sourceTurnId,signals}};
 }

 async readCanonicalSourceTurn(context:BackgroundIntelligenceExecutionContext):Promise<BackgroundCanonicalSourceTurn>{this.assert(context);const turn=await this.data.readCanonicalSourceTurn(context);if(!turn)throw new NotFoundException('Canonical source turn not found.');return turn;}

 // W3-MEGA-M (E2E-D-13): an explicit conversational Memory command is the foreground's, answered from canonical
 // Memory truth in the same transaction as its reply. Background inference never re-applies it: "I like tea, but
 // don't rely on it" must not become a new Memory while the command disables the old one.
 // CTKL-01 C-16 (0224): `attempt` is the calling delivery's ownership epoch of the execution; the fenced writer refuses a stale one
 // (OWNER_FENCED: nothing written, and the fenced MEMORY_WRITE completion refuses it too).
 async evaluateAndWriteMemory(context:BackgroundIntelligenceExecutionContext,currentUserContent:string,attempt:number):Promise<MemoryWriteResult>{
  this.assert(context);const decision=this.evaluator.evaluate(currentUserContent);if(decision.decision==='SKIP')return decision;if(interpretMemoryControl(currentUserContent))return{decision:'SKIP',reason:'MEMORY_CONTROL_COMMAND'};
  // IP-IMP-01 (WP2): a durable interaction-preference command is the foreground's too; it writes only the canonical
  // record (0153), never a Memory. The same deterministic grammar decides it here.
  if(interpretInteractionPreferenceCommand(currentUserContent))return{decision:'SKIP',reason:'INTERACTION_PREFERENCE_COMMAND'};
  // S8B-02 CP1 (D-7 / P-1): a voice turn is a machine transcript. A LOW band keeps nothing; HIGH / MEDIUM keep the same
  // candidate as MACHINE_ASR at the band's configured confidence. A typed turn has no voice source and is unchanged.
  const voice=await this.data.readTurnVoiceProvenance(context);const asr=voice?machineAsrMemoryCandidate(decision.candidate,voice.asrConfidenceBand,this.machineAsrConfidence):undefined;if(asr?.decision==='SKIP')return asr;const candidate=asr?asr.candidate:decision.candidate;
  const active=await this.data.listActiveMemories(context,MEMORY_WRITE_DUPLICATE_LOOKUP_LIMIT);const screen=screenMemoryCapture(candidate,active);if(screen)return{decision:'SKIP',reason:screen,type:candidate.type};
  // MEM-AR-01C: the database decides the write under the owner's lock. Only a Memory this execution recorded is fresh
  // Evidence (CREATED, or ALREADY_RECORDED on a replay); every other answer completes the effect with no Evidence.
  const recorded=await this.data.recordMemory(context,{id:randomUUID(),...candidate,status:candidate.status??'ACTIVE'},attempt);
  if(recorded.outcome!=='CREATED'&&recorded.outcome!=='ALREADY_RECORDED')return{decision:'SKIP',reason:recorded.outcome,type:candidate.type};
  // S8B-03 (E4): a MACHINE_ASR Memory (HIGH / MEDIUM only; a LOW band writes none) is fresh Evidence like a typed one
  // (0186 E1 / E2), so it proceeds to association. The S8B-02 skip line is removed.
  return{decision:'WRITE',type:decision.candidate.type,memoryId:recorded.memoryId,evidenceId:`memory:${recorded.memoryId}`};
 }

 // S8A-03 CP2: the two reads of the background Personal Understanding capture, through this facade (the raw data API
 // stays private to this module): the bounded backlog of Memories whose semantic keys are not indexed yet, and the
 // current Memories its duplicate / reversal screen reads (the same bound the deterministic writer reads).
 async listUnindexedMemories(context:BackgroundIntelligenceExecutionContext,limit:number):Promise<Array<{memoryId:string;type:MemoryType;content:string}>>{this.assert(context);return this.data.listUnindexedMemories(context,limit);}
 /** S8A-03 Living Personal Memory (0172): the owner's current-state Memories a capture may find restated or ended. */
 async listCurrentStateMemories(context:BackgroundIntelligenceExecutionContext,limit:number):Promise<Array<{memoryId:string;type:MemoryType;content:string;terms:string[]}>>{this.assert(context);return this.usableMemories(context,await this.data.listCurrentStateMemories(context,limit),row=>row.memoryId);}
 // 0290: a Memory held back only until the model has reviewed it (review) is exactly what this read must show.
 async listKnownMemories(context:BackgroundIntelligenceExecutionContext,choice:Parameters<BackgroundIntelligenceDataApiService['listKnownMemories']>[1]){this.assert(context);const rows=await this.data.listKnownMemories(context,choice);const usable=new Set((await this.usableMemories(context,rows,row=>row.memoryId)).map(row=>row.memoryId));return rows.filter(row=>row.review===true||usable.has(row.memoryId));}
 // S8B-03 (E6 / E7 / E12): the source turn's voice band (content-free), for Open Understanding and generation eligibility.
 async readTurnVoiceProvenance(context:BackgroundIntelligenceExecutionContext){this.assert(context);return this.data.readTurnVoiceProvenance(context);}
 /** INTEL-RECOVERY-01 (P9): the structural fact that the turn issued or answered a Memory command (content-free). */
 async readTurnIsMemoryCommand(context:BackgroundIntelligenceExecutionContext){this.assert(context);return this.data.readTurnIsMemoryCommand(context);}
 /** ISR-01 Stage 5 (0291): the memory command and the preference change the turn EXECUTED (content-free, committed records). */
 async readTurnCommands(context:BackgroundIntelligenceExecutionContext){this.assert(context);return this.data.readTurnCommands(context);}
 async readTurnMemorySupply(context:BackgroundIntelligenceExecutionContext){this.assert(context);return this.data.readTurnMemorySupply(context);}
 async listRecentTurns(context:BackgroundIntelligenceExecutionContext,limit:number){this.assert(context);return this.data.listRecentTurns(context,limit);}
 async listCaptureScreenMemories(context:BackgroundIntelligenceExecutionContext,now=new Date()):Promise<MemoryRecord[]>{this.assert(context);return this.usableMemories(context,await this.data.listActiveMemories(context,MEMORY_WRITE_DUPLICATE_LOOKUP_LIMIT,now),row=>row.id);}

 async listEligibleEvidence(context:BackgroundIntelligenceExecutionContext,now=new Date()):Promise<ReadonlyArray<EvidenceItem>>{this.assert(context);return projectEligibleEvidence(context.userId,await this.usableMemories(context,await this.data.listActiveMemories(context,EVIDENCE_CANDIDATE_LIMIT,now),row=>row.id),now).slice(0,MAX_ELIGIBLE_EVIDENCE);}

 // INTEL-TM-01 (PG-02): the ONE background list of current Hypotheses, and it holds only those ANDEEL may rely on.
 // Association and generation read nothing else, so an item linked to forgotten, disabled or corrected information,
 // or left with no eligible support, is never offered to a provider, never a collision key and never a target. The
 // reliance read follows the list read and is pinned to its versions; a malformed answer throws (fail closed).
 async listReliableActiveHypotheses(context:BackgroundIntelligenceExecutionContext):Promise<ReadonlyArray<HypothesisRecord>>{
  this.assert(context);const active=await this.usableOf(context,'READING',await this.data.listActiveHypotheses(context,MAX_ACTIVE_HYPOTHESES),row=>row.id);
  if(!Array.isArray(active))throw new Error('BACKGROUND_HYPOTHESIS_LIST_INTEGRITY');if(active.length===0)return active;
  return reliableOnly(active,projectEvidenceReliance(active,await this.data.readHypothesisEvidenceReliance(context,active.map(item=>item.id))));
 }

 // INTEL-TM-01 (CC-4): the bounded withdrawal housekeeping for this execution's reader. It runs no provider and owns no
 // retry: the database derives what is pending, and a later execution derives it again. It answers the number of
 // Hypotheses re-evaluated, and anything else is an integrity failure for the caller's fail-soft handling.
 // CTKL-01 (0213, cross-session Reading evolution): the Readings in this Session's context beside its own - the ids the
 // association authority may offer as targets. Ids only, bounded by the active cap; anything else is an integrity failure.
 async listSessionContextReadingIds(context:BackgroundIntelligenceExecutionContext):Promise<ReadonlySet<string>>{
  this.assert(context);const ids=await this.data.listSessionContextReadingIds(context);
  if(!Array.isArray(ids)||ids.length>MAX_ACTIVE_HYPOTHESES||ids.some(id=>typeof id!=='string'||!CONTEXT_READING_ID.test(id)))throw new Error('BACKGROUND_SESSION_CONTEXT_INTEGRITY');
  return new Set(ids);
 }

 async reevaluateWithdrawnHypothesisEvidence(context:BackgroundIntelligenceExecutionContext):Promise<number>{
  this.assert(context);const count=await this.data.reevaluateWithdrawnHypothesisEvidence(context,PERSONAL_EVIDENCE_REEVALUATION_LIMIT);
  if(typeof count!=='number'||!Number.isSafeInteger(count)||count<0||count>PERSONAL_EVIDENCE_REEVALUATION_LIMIT)throw new Error('PERSONAL_EVIDENCE_REEVALUATION_INTEGRITY');
  return count;
 }

 async evaluateGenerationEligibility(context:BackgroundIntelligenceExecutionContext,text:string,safetyDisposition:SafetyDisposition):Promise<HypothesisGenerationEligibilityAssessment>{
  // W3-MEGA-M: an explicit Memory command is never a generation trigger - "forget that I …" must not seed a new
  // Hypothesis about the very fact the reader just withdrew.
  this.assert(context);if(safetyDisposition!=='ALLOW')return{eligibility:{status:'NOT_ELIGIBLE',reason:'SAFETY_INELIGIBLE'}};if(interpretMemoryControl(text))return{eligibility:{status:'NOT_ELIGIBLE',reason:'NO_TRIGGER'}};
  try{const evidence=await this.listEligibleEvidence(context);if(!boundedEvidence(evidence))return{eligibility:{status:'NOT_ELIGIBLE',reason:'EVALUATION_FAILED'}};/* INTEL-RECOVERY-01 (P9): structural bounds only; the Intent model judges reflective intent. */const bounded=hypothesisInputBounded(text);if(bounded!==null)return{eligibility:{status:'NOT_ELIGIBLE',reason:bounded}};if(evidence.length===0)return{eligibility:{status:'NOT_ELIGIBLE',reason:'NO_ELIGIBLE_EVIDENCE'}};return{eligibility:{status:'ELIGIBLE',reason:'TRIGGER_AND_EVIDENCE_AVAILABLE'},triggerClassification:{classification:'TRIGGER',reason:'MODEL_JUDGED'},eligibleEvidence:evidence};}catch{return{eligibility:{status:'NOT_ELIGIBLE',reason:'EVALUATION_FAILED'}};}
 }

 // Finding 08 provider stage. It preserves the exact pre-0033 generation
 // pipeline up to - and only up to - acceptance: input normalization, canonical
 // Evidence eligibility, one provider invocation, and the unchanged candidate
 // validation policy (bounds, duplicate-in-batch, active-collision,
 // Evidence-outside-request, role-conflict). The accepted proposals are then
 // canonicalized to their exact final stored form and given stable server
 // Hypothesis UUIDs, and the typed durable plan is returned WITHOUT writing a
 // single Hypothesis: all batch writes moved into the one atomic database
 // persistence command. Rejected proposals and their reasons never leave this
 // stage - only the accepted canonical plan may become durable.
 // HIM Runtime Consumption v1: the optional himContext is minimized advisory
 // structured state attached to the SAME single provider request - it adds no
 // provider call, no Evidence identity, no persistence field, and no change to
 // input normalization, Evidence eligibility, or the validation policy.
 // T-03C R2: the optional server-built subject-grounding universe is attached
 // to the SAME single provider request as opaque handles; every accepted
 // candidate's proposed handles are authorized against that exact universe
 // (a handle outside it, a duplicate or a malformed list rejects the
 // candidate - never a silent un-grounding) and the authorized selection
 // travels in the durable plan beside the frozen candidate shape. Without a
 // universe no grounding is admissible at all.
 async generateHypothesisCandidatePlan(context:BackgroundIntelligenceExecutionContext,input:HypothesisGenerationInput,generator:HypothesisCandidateGenerator,himContext?:HimHypothesisGenerationContext,subjectGroundingUniverse?:AuthorizedSubjectGroundingUniverse):Promise<DurableCandidateProviderResult>{
  this.assert(context);const {problem,domain,scope}=normalizeGenerationInput(input);validateGenerationEvidenceIds(input.evidenceIds);const eligible=await this.listEligibleEvidence(context),eligibleById=new Map(eligible.map(item=>[item.evidenceId,item])),requested=input.evidenceIds.map(id=>eligibleById.get(id));if(requested.some(item=>!item))throw new BadRequestException('Generation evidence is not currently eligible.');
  // CTKL-01 Step B (D-CTKL-10, Option R): the reliable current Readings the model is shown are exactly the Readings a
  // candidate may relate to (they are the person's, user-wide - so a Reading met in another conversation is reachable);
  // every accepted candidate's proposed relations are authorized against that exact list (an id outside it, a duplicate
  // or a malformed list rejects the candidate - never a silent un-relating) and the authorized selection travels in the
  // durable plan beside the frozen candidate shape, only when Readings were offered at all.
  const request:HypothesisGenerationRequest=withRelatableReadings({userId:context.userId,problem,domain,scope,eligibleEvidence:requested as EvidenceItem[],existingActiveHypotheses:await this.listReliableActiveHypotheses(context),maxCandidateCount:MAX_GENERATED_HYPOTHESIS_CANDIDATES,...(himContext?{himContext}:{}),...(subjectGroundingUniverse?{eligibleSubjectGroundings:subjectGroundingUniverse.entries}:{})});const proposals=await generator.generate(request);if(!Array.isArray(proposals))throw new BadRequestException('Generator returned an invalid candidate batch.');
  let sensitiveRejections=0;const accepted:DurableGenerationCandidate[]=[],subjectGroundings:DurableSubjectGroundingSelection[]=[],readingRelationships:DurableReadingRelationshipSelection[]=[],readingRetrievalKeys:DurableReadingRetrievalKeys[]=[],seen=new Set<string>(),active=new Set(request.existingActiveHypotheses.map(item=>hypothesisCollisionKey(item.statement,item.scope)));
  for(let index=0;index<proposals.length;index++){if(index>=request.maxCandidateCount)continue;const reason=validateHypothesisCandidate(proposals[index],request,seen,active);if(reason){if(reason==='SENSITIVE_INFERENCE_NOT_STATED')sensitiveRejections++;continue;}const proposal=proposals[index];
   const grounding=authorizeSubjectGroundingHandles(proposal.subjectGroundingHandles,request.eligibleSubjectGroundings);if(grounding.status!=='AUTHORIZED')continue;
   const related=authorizeReadingRelationships(proposal.relatedReadingIds,request.relatableReadingIds);if(related.status!=='AUTHORIZED')continue;
   accepted.push({hypothesisId:randomUUID(),statement:proposal.statement,type:proposal.type,domain:proposal.domain,scope:proposal.scope,supportingEvidenceIds:[...proposal.supportingEvidenceIds],contradictingEvidenceIds:[...proposal.contradictingEvidenceIds],assumptions:[...proposal.assumptions],disconfirmingConditions:[...proposal.disconfirmingConditions]});
   subjectGroundings.push({hypothesisId:accepted[accepted.length-1].hypothesisId,handles:[...grounding.handles]});
   readingRelationships.push({hypothesisId:accepted[accepted.length-1].hypothesisId,relatedReadingIds:[...related.relatedReadingIds]});
   // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214): every accepted candidate carries its lawful Retrieval Keys and index terms.
   // ISR-01 B-4: a Retrieval Key naming a sensitive matter the supporting Evidence does not state is dropped (never the candidate).
   readingRetrievalKeys.push(readingRetrievalEntry(accepted[accepted.length-1].hypothesisId,proposal.statement,sensitiveFreeRetrievalKeys(proposal.retrievalKeys,supportingStatements(proposal,request))));
   active.add(hypothesisCollisionKey(proposal.statement,proposal.scope));}
  // ISR-01 B-4: each refused sensitive inference is counted in the decision records (codes only; never the text).
  if(sensitiveRejections>0)await recordSensitiveInferenceRejections(this.cognition,context.userId,'READING_FORMATION',sensitiveRejections);
  return accepted.length===0?{code:'NO_ACCEPTED_CANDIDATES'}:{code:'VALIDATED_CANDIDATES',candidates:accepted,subjectGroundings,...(request.relatableReadingIds?{readingRelationships}:{}),readingRetrievalKeys};
 }

 async evaluateHypothesisConfidence(context:BackgroundIntelligenceExecutionContext,hypothesisId:string):Promise<ConfidenceEvaluationRecord>{this.assert(context);const hypothesis=await this.data.findHypothesis(context,hypothesisId);if(!hypothesis)throw new NotFoundException('Hypothesis not found.');return this.data.createConfidenceEvaluation(context,randomUUID(),hypothesis.id,hypothesis.version);}

 // Exact-version post-update Confidence (Finding 09, QAN-AUD-07). The target
 // version is the caller's authoritative mutation.update.after_version: this
 // method never calls findHypothesis to rediscover a newer target, sends the
 // EXACT version to the canonical service-role Confidence command (whose
 // stale-version guard stays the final authority), fails closed when no
 // evaluation comes back, and defensively re-verifies the returned owner,
 // target, type, version and provenance before trusting it. The general
 // latest-version evaluateHypothesisConfidence above is preserved unchanged
 // for the generation Confidence Batch.
 async evaluateHypothesisConfidenceVersion(context:BackgroundIntelligenceExecutionContext,hypothesisId:string,targetVersion:number):Promise<ConfidenceEvaluationRecord>{
  this.assert(context);
  if(!Number.isSafeInteger(targetVersion)||targetVersion<1)throw new BadRequestException('Invalid confidence target version.');
  const evaluation=await this.data.createConfidenceEvaluation(context,randomUUID(),hypothesisId,targetVersion);
  if(!evaluation)throw new NotFoundException('Hypothesis not found.');
  if(evaluation.user_id!==context.userId||evaluation.target_id!==hypothesisId||evaluation.target_type!=='HYPOTHESIS'
   ||evaluation.target_version!==targetVersion||evaluation.provenance!=='QANDEEL_CONFIDENCE_RUNTIME')throw new Error('BACKGROUND_CONFIDENCE_INTEGRITY');
  return evaluation;
 }

 // A2.3b server-authorized Hypothesis Update invocation boundary. This is
 // capability only: the dispatcher never calls it, and nothing here consumes
 // the durable A2.3a command batch automatically - that wiring is A2.3c. The
 // request passes the SAME validator as the foreground HypothesisUpdateService,
 // the audit update UUID is generated here (never by a caller), the mutation
 // runs through the service-role background wrapper bound to the issued
 // context's user and conversation session, and the returned mutation tuple is
 // defensively re-verified through the shared canonical integrity policy
 // before the canonical post-success Confidence contract runs. Since Finding
 // 09, that Confidence targets EXACTLY mutation.update.after_version - never a
 // later ID-only re-read - so a racing later update can never be evaluated on
 // this mutation's behalf. A Confidence failure never replays the committed
 // mutation: the result degrades to PENDING_RETRY exactly like the foreground
 // path.
 async applyAuthorizedHypothesisUpdate(context:BackgroundIntelligenceExecutionContext,request:HypothesisUpdateRequest):Promise<HypothesisUpdateResult>{
  this.assert(context);
  validateHypothesisUpdateRequest(request);
  const updateId=randomUUID();
  const mutation=await this.data.applyHypothesisUpdate(context,updateId,request);
  if(!mutation)throw new NotFoundException('Hypothesis update target not found.');
  if(!isCanonicalHypothesisUpdateMutation(mutation,context.userId,updateId,request))throw new Error('BACKGROUND_HYPOTHESIS_UPDATE_INTEGRITY');
  try{
   const confidenceEvaluation=await this.evaluateHypothesisConfidenceVersion(context,request.hypothesisId,mutation.update.after_version);
   return{...mutation,confidenceStatus:'EVALUATED',confidenceEvaluation};
  }catch{
   return{...mutation,confidenceStatus:'PENDING_RETRY',confidenceEvaluation:null};
  }
 }
 private assert(context:BackgroundIntelligenceExecutionContext):void{if(!isBackgroundIntelligenceExecutionContext(context))throw new Error('BACKGROUND_INTELLIGENCE_AUTHORITY_REQUIRED');}
}
/** CTKL-01 Option R (D-CTKL-10): the Readings the model may relate a candidate to are exactly the reliable active Readings it is shown — the request's own list, nothing read beside it. */
function withRelatableReadings(request:HypothesisGenerationRequest):HypothesisGenerationRequest{return request.existingActiveHypotheses.length>0?{...request,relatableReadingIds:request.existingActiveHypotheses.map(item=>item.id)}:request;}
function boundedEvidence(value:unknown):value is ReadonlyArray<{evidenceId:string}>{if(!Array.isArray(value)||value.length>MAX_ELIGIBLE_EVIDENCE)return false;const ids=value.map(item=>item?.evidenceId);return ids.every(id=>typeof id==='string'&&id.startsWith('memory:')&&id.length>7)&&new Set(ids).size===ids.length;}
