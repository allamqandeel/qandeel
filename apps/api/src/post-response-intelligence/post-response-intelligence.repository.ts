import{captureLineage,type PersonalUnderstandingCaptureCommandV3}from'../personal-understanding/personal-understanding.types';
import { Injectable } from '@nestjs/common';
import type{HypothesisGenerationIntentExtractionResult}from'../hypothesis/hypothesis-generation-intent-extraction.types';
import{parseSubjectGroundingUniverseResolution}from'../hypothesis/hypothesis-subject-grounding.authority';
import type{SubjectGroundingUniverseResolution}from'../hypothesis/hypothesis-subject-grounding.types';
import type{MemoryWriteResult}from'../memory/memory.types';
import type{DurableAssociationResult}from'./durable-association-result';
import type{DurableCandidateProviderResult}from'./durable-generation-result';
import{parseInformationGapSyncResult}from'./information-gap-sync-result';
import type{InformationGapSyncResult}from'./information-gap-sync-result';
import type{DurableHimBrainContextResult}from'./durable-him-brain-context-result';
import{AUTOMATIC_REDRIVE_OUTCOMES,CONFIDENCE_BATCH_COMMAND_STATUSES,EFFECT_RECLAIM_OUTCOMES,HIM_BRAIN_CONTEXT_COMMAND_STATUSES,MEMORY_WRITE_RECOVERY_DISPOSITIONS}from'./post-response-intelligence.types';
import type{AutomaticRedriveOutcome,ClaimableIntelligenceEffect,ConfidenceBatchCommandStatus,EffectReclaimOutcome,HimBrainContextCommandStatus,IntelligenceEffectState,IntelligenceExecution,MemoryWriteRecovery,MemoryWriteRecoveryDisposition,PostResponseReadiness,PostResponseReadinessPort,ReclaimableIntelligenceEffect,RecoverableIntelligenceEffect}from'./post-response-intelligence.types';
import{POST_RESPONSE_FRONTIER_STATES}from'./post-response-intelligence.types';
import{PostResponseDatabaseError,postResponseDatabaseFailureOf}from'./post-response-database-error';

/** 0303: the corrected facts that are so again now; only the learned turn of a reflection has any. */
const heldAgain=(command:PersonalUnderstandingCaptureCommandV3):Record<string,unknown>=>{
 const again=command.corrections.filter(c=>c.holdsAgain===true).map(c=>c.targetMemoryId);
 return again.length===0?{}:{p_correct_holds_again:again};
};

/** The verified command as the database takes it, field by field: the capture's own call, and (0299) one learned turn of a reflection. */
export function captureCommandPayload(command:PersonalUnderstandingCaptureCommandV3):Record<string,unknown>{
 const terms=[...command.items,...command.index,...command.corrections].flatMap(entry=>entry.terms.map(term=>({memoryId:entry.memoryId,term})));
 return{
   p_memory_ids:command.items.map(item=>item.memoryId),p_types:command.items.map(item=>item.type),p_contents:command.items.map(item=>item.content),
   p_importances:command.items.map(item=>item.importance),p_expires_at:command.items.map(item=>item.expiresAt),p_slots:command.items.map(item=>item.slot),
   p_temporals:command.items.map(item=>item.temporal),p_subjects:command.items.map(item=>item.subject),
   p_person_names:command.items.map(item=>item.personName),p_person_relations:command.items.map(item=>item.personRelation),
   p_index_memory_ids:command.index.map(entry=>entry.memoryId),p_index_slots:command.index.map(entry=>entry.slot),p_index_temporals:command.index.map(entry=>entry.temporal),
   p_term_memory_ids:terms.map(entry=>entry.memoryId),p_terms:terms.map(entry=>entry.term),
   p_reaffirmed_memory_ids:command.reaffirmed,p_ended_memory_ids:command.ended,p_forget_memory_ids:command.forget,
   p_correct_memory_ids:command.corrections.map(c=>c.targetMemoryId),p_correct_new_ids:command.corrections.map(c=>c.memoryId),
   p_correct_types:command.corrections.map(c=>c.type),p_correct_contents:command.corrections.map(c=>c.content),
   p_correct_importances:command.corrections.map(c=>c.importance),p_correct_slots:command.corrections.map(c=>c.slot),
   p_correct_temporals:command.corrections.map(c=>c.temporal),
   p_correct_person_names:command.corrections.map(c=>c.personName??null),p_correct_person_relations:command.corrections.map(c=>c.personRelation??null),
   p_confirmed_memory_ids:command.confirmed??[],p_lineage:captureLineage(command),...heldAgain(command)};
}

@Injectable()
export class PostResponseIntelligenceRepository implements PostResponseReadinessPort{
 async acquire(input:{id:string;eventId:string;userId:string;sessionId:string;sourceTurnId:string;eventVersion:'1.0'|'2.0';processingPath:'FAST'|'DEEP'|null;safetyDisposition:'ALLOW'|'GUIDED'|'BLOCK'|null}):Promise<IntelligenceExecution>{/* CTKL-01 C-16 (0224, review F2): the fenced acquire - 0022 / 0220's acquire, unchanged, that also marks the execution fenced, so only its current owner, inside a fenced command, can change it from then on. */return(await this.request<IntelligenceExecution[]>('rpc/acquire_post_response_intelligence_execution_v2',{method:'POST',body:JSON.stringify({p_id:input.id,p_event_id:input.eventId,p_user_id:input.userId,p_session_id:input.sessionId,p_source_turn_id:input.sourceTurnId,p_event_version:input.eventVersion,p_processing_path:input.processingPath,p_safety_disposition:input.safetyDisposition})}))[0];}
 async effects(id:string):Promise<readonly IntelligenceEffectState[]>{return this.request<IntelligenceEffectState[]>('rpc/list_post_response_intelligence_effects_v2',{method:'POST',body:JSON.stringify({p_execution_id:id})});}
 /** Ordinary claim-then-work claim. Both managed effects (HYPOTHESIS_UPDATE_BATCH, CONFIDENCE_BATCH) are excluded at compile time and rejected by the RPC: each is claimed, executed and completed inside its one-transaction execute command. There is no generic result-less completion left - every effect carries a typed durable result written by its own dedicated command. CTKL-01 C-16 (0224): every command below that changes the execution takes the caller's ATTEMPT (the execution's attempt_count returned by its acquire). The database runs it only while that attempt is still the current owner of the RUNNING execution - and, for an effect-bound command, holds that effect's claim - so a stale delivery reads the existing "lost" answer and never claims, completes, writes or finishes after a newer delivery took over. */
 async claim(id:string,effect:ClaimableIntelligenceEffect,attempt:number):Promise<boolean>{return this.booleanRpc('claim_post_response_intelligence_effect_v2',{p_execution_id:id,p_effect_key:effect,p_attempt:attempt});}
 /** CTKL-01 C-16 (0224): takes over, ONCE, a provider / persistence effect an earlier attempt of this execution left CLAIMED. RECLAIMED: this attempt now holds it (a re-claimed CANDIDATE_PROVIDER's earlier Reading proposals are removed in the same transaction); RECOVERY_EXHAUSTED: the one recovery was already used; NOT_CLAIMED / FENCED: nothing to take over / not the current owner. Anything else is a transport failure. */
 async reclaim(id:string,effect:ReclaimableIntelligenceEffect,attempt:number):Promise<EffectReclaimOutcome>{const value=await this.request<unknown>('rpc/reclaim_post_response_intelligence_effect_v1',{method:'POST',body:JSON.stringify({p_execution_id:id,p_effect_key:effect,p_attempt:attempt})});if(typeof value==='string'&&(EFFECT_RECLAIM_OUTCOMES as readonly string[]).includes(value))return value as EffectReclaimOutcome;throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');}
 /** CTKL-01 Task 6 OC (0230): the current owner's automatic re-drive of its exhausted effect (one per delivery attempt, never at 0022's ceiling, audited AUTOMATIC). Strictly parsed; anything else is a transport failure. */
 async redriveRecoveryAutomatically(id:string,effect:RecoverableIntelligenceEffect,attempt:number):Promise<AutomaticRedriveOutcome>{const value=await this.request<unknown>('rpc/redrive_post_response_recovery_automatically_v1',{method:'POST',body:JSON.stringify({p_execution_id:id,p_effect_key:effect,p_attempt:attempt})});if(typeof value==='string'&&(AUTOMATIC_REDRIVE_OUTCOMES as readonly string[]).includes(value))return value as AutomaticRedriveOutcome;throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');}
 /** CTKL-01 C-16 A2 (0224): recovers an interrupted MEMORY_WRITE from its durable outcome - never a blind replay. Strictly parsed; anything else is a transport failure. */
 async recoverMemoryWrite(id:string,attempt:number):Promise<MemoryWriteRecovery>{const value=await this.request<unknown>('rpc/recover_post_response_memory_write_v1',{method:'POST',body:JSON.stringify({p_execution_id:id,p_attempt:attempt})});const parsed=parseMemoryWriteRecovery(value);if(!parsed)throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');return parsed;}
 async completeMemory(id:string,result:MemoryWriteResult,attempt:number):Promise<boolean>{return result.decision==='SKIP'?this.booleanRpc('complete_post_response_memory_write_effect_v2',{p_execution_id:id,p_result_code:'NO_FRESH_EVIDENCE',p_result_reference:null,p_attempt:attempt}):this.booleanRpc('complete_post_response_memory_write_effect_v2',{p_execution_id:id,p_result_code:'FRESH_EVIDENCE_CREATED',p_result_reference:result.evidenceId,p_attempt:attempt});}
 /** Persists the post-authority canonical outcome atomically with CLAIMED -> COMPLETED. Only the authorized intent is durable: no raw provider output, and no reason for a NOT_AUTHORIZED. */
 async completeIntent(id:string,result:HypothesisGenerationIntentExtractionResult,attempt:number):Promise<boolean>{return result.status==='AUTHORIZED'?this.booleanRpc('complete_post_response_intent_provider_effect_v2',{p_execution_id:id,p_result_code:'INTENT_AUTHORIZED',p_result_payload:result.intent,p_attempt:attempt}):this.booleanRpc('complete_post_response_intent_provider_effect_v2',{p_execution_id:id,p_result_code:'INTENT_NOT_AUTHORIZED',p_result_payload:null,p_attempt:attempt});}
 /** Persists the post-authority Association outcome atomically with CLAIMED -> COMPLETED on the canonical result_payload field. Only the exact authorized command batch is durable: no raw provider output and no rejected proposal. */
 async completeAssociation(id:string,result:DurableAssociationResult,attempt:number):Promise<boolean>{return result.code==='NO_ASSOCIATION'?this.booleanRpc('complete_post_response_association_provider_effect_v2',{p_execution_id:id,p_result_code:'NO_ASSOCIATION',p_result_payload:null,p_attempt:attempt}):this.booleanRpc('complete_post_response_association_provider_effect_v2',{p_execution_id:id,p_result_code:'AUTHORIZED_COMMANDS',p_result_payload:result.commands,p_attempt:attempt});}
 /** T-03C R2/R3: builds (once) and reads the SERVER-built subject-grounding universe of the execution. The application supplies only the execution identity - never a userId, sessionId, focus or Thread id: the database derives the Session and the source finalized exchange from the execution, cuts the committed focuses at that exchange's IMMUTABLE causal semantic frontier as opaque per-execution handles, stores the universe durably and presents only handle + committed wording + Session Positions. A source exchange whose FINAL semantic establishment has not completed answers with the explicit SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED condition, which is returned as such - never rewritten into an empty universe and never into a database failure. A presentation that is neither is transport corruption. */
 async buildSubjectGroundingUniverse(id:string):Promise<SubjectGroundingUniverseResolution>{const value=await this.request<unknown>('rpc/build_hypothesis_subject_grounding_universe_v1',{method:'POST',body:JSON.stringify({p_execution_id:id})});const resolved=parseSubjectGroundingUniverseResolution(value);if(!resolved||(resolved.status==='ESTABLISHED'&&resolved.universe.executionId!==id))throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');return resolved;}
 /** Persists the exact post-validation canonical candidate plan atomically with CLAIMED -> COMPLETED on the canonical result_payload field. Only accepted canonical candidates with their pre-assigned stable Hypothesis UUIDs are durable: no raw provider output, no rejected proposal, no rejection reason. T-03C R2: a validated plan goes through the grounded completion, which runs the frozen 0033 completion and, in the SAME transaction, judges and stores the authorized subject-grounding selection against the execution's stored universe. */
 async completeCandidateProvider(id:string,result:DurableCandidateProviderResult,attempt:number):Promise<boolean>{
  if(result.code==='NO_ACCEPTED_CANDIDATES')return this.booleanRpc('complete_post_response_candidate_provider_effect_v2',{p_execution_id:id,p_result_code:'NO_ACCEPTED_CANDIDATES',p_result_payload:null,p_attempt:attempt});
  // CTKL-01 Step B (D-CTKL-10, Option R; migration 0213): the generation's Reading-relationship proposal is recorded while
  // the candidate claim is still OPEN - before the grounded completion makes the candidate set durable and closes it - and
  // the database judges it against that durable set and canonical truth when the Readings are persisted. A proposal the
  // database does not take (no RUNNING execution holds the claim) stops here: nothing becomes durable for a plan whose
  // relations were not recorded. A plan that offered no Readings records nothing and runs the pinned completion alone.
  if(result.readingRelationships!==undefined&&!await this.booleanRpc('propose_post_response_reading_relationships_v2',{p_execution_id:id,p_relationships:result.readingRelationships,p_attempt:attempt}))return false;
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214): the Retrieval Keys proposal, recorded the same way, judged at persistence.
  if(result.readingRetrievalKeys!==undefined&&!await this.booleanRpc('propose_post_response_reading_retrieval_keys_v2',{p_execution_id:id,p_proposal:result.readingRetrievalKeys,p_attempt:attempt}))return false;
  return this.booleanRpc('complete_post_response_grounded_candidates_v2',{p_execution_id:id,p_result_code:'VALIDATED_CANDIDATES',p_result_payload:result.candidates,p_subject_grounding:result.subjectGroundings,p_attempt:attempt});}
 /** Runs the ONE atomic server-side Hypothesis batch persistence command. The application supplies only the execution identity: the database reads the durable Candidate result itself, performs every create/attach/link write and the HYPOTHESIS_PERSISTENCE completion in one transaction, and rolls all of it back on any failure. */
 async persistHypothesisGeneration(id:string,attempt:number):Promise<boolean>{return this.booleanRpc('persist_post_response_hypothesis_generation_v2',{p_execution_id:id,p_attempt:attempt});}
 /** Runs the ONE managed A2.3c command. The application supplies only pre-generated audit/evaluation UUID identities - never a userId, sessionId, command payload, access token or user JWT: the database derives user/session from the execution and the commands from the durable ASSOCIATION_PROVIDER / AUTHORIZED_COMMANDS result, then claims, mutates, evaluates exact-version Confidence and completes HYPOTHESIS_UPDATE_BATCH in one transaction. Returns true only when UPDATES_APPLIED was durably written by this call. */
 async executeHypothesisUpdateBatch(id:string,invocationIds:ReadonlyArray<{updateId:string;confidenceEvaluationId:string}>,attempt:number):Promise<boolean>{return this.booleanRpc('execute_post_response_hypothesis_update_batch_v2',{p_execution_id:id,p_invocation_ids:invocationIds,p_attempt:attempt});}
 /** Runs the ONE managed QAN-AUD-06 Confidence-batch command. The application supplies only the execution identity - never a userId, sessionId, target ID, target version, Evidence, Confidence payload, access token or user JWT: the database derives the owner from the execution, the exact targets from the durable HYPOTHESIS_PERSISTENCE result, the frozen target versions from the canonical Hypothesis rows at first initialization, and the stable evaluation identities itself, then evaluates only unfinished items and completes CONFIDENCE_BATCH only when every target has a valid result. */
 async executeConfidenceBatch(id:string,attempt:number):Promise<ConfidenceBatchCommandStatus>{const value=await this.request<string>('rpc/execute_post_response_confidence_batch_v2',{method:'POST',body:JSON.stringify({p_execution_id:id,p_attempt:attempt})});return(CONFIDENCE_BATCH_COMMAND_STATUSES as readonly string[]).includes(value)?value as ConfidenceBatchCommandStatus:'NO_OP';}
 /** Runs the ONE managed QHIA-012 Brain Context materialization command (migration 0061). The application supplies only the execution identity and the typed durable result - never a userId, sessionId, source turn id, target, metric key, binding, access token or user JWT: the database derives the owner and the source turn from the execution itself, re-verifies that every signal context is an exact owned target of exactly the frozen kind, and inserts the typed effect DIRECTLY as COMPLETED in one transaction. There is no claim call and no CLAIMED state at any instant, and the first durable result is immutable. An unrecognised transport value is treated as NO_OP so a durable reread - never an HTTP outcome - decides what actually committed. */
 async completeHimBrainContextMaterialization(id:string,result:DurableHimBrainContextResult,attempt:number):Promise<HimBrainContextCommandStatus>{
  const value=await this.request<string>('rpc/complete_post_response_him_brain_context_materialization_v2',{method:'POST',body:JSON.stringify(result.code==='NO_HIM_BRAIN_CONTEXT'
   ?{p_execution_id:id,p_result_code:'NO_HIM_BRAIN_CONTEXT',p_result_payload:null,p_attempt:attempt}
   :{p_execution_id:id,p_result_code:'HIM_BRAIN_CONTEXT_MATERIALIZED',p_result_payload:result.payload,p_attempt:attempt})});
  return(HIM_BRAIN_CONTEXT_COMMAND_STATUSES as readonly string[]).includes(value)?value as HimBrainContextCommandStatus:'NO_OP';}
 /** Runs the ONE idempotent service-role Information Gap synchronization command (migration 0038). The application supplies only the execution identity - never a userId, target Hypothesis, target version, Confidence identity, missing-information code, Question text, access token or user JWT: the database derives every source from the execution's durable typed HYPOTHESIS_UPDATE_BATCH / CONFIDENCE_BATCH effects, validates the entire source set, and materializes/reuses the exact canonical automatic gaps. The typed result is strictly parsed; an unparseable payload is a sanitized transport failure, never a fabricated success. */
 async syncInformationGaps(id:string):Promise<InformationGapSyncResult>{const value=await this.request<unknown>('rpc/sync_post_response_information_gaps_v1',{method:'POST',body:JSON.stringify({p_execution_id:id})});const parsed=parseInformationGapSyncResult(value);if(!parsed)throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');return parsed;}
 /** S8A-03 CP2 (migration 0171; v2 since S8A-03 Living Personal Memory, migration 0172; v3 since Open Understanding, migration 0173, CP2 amendment §10): the ONE atomic UNDERSTANDING_CAPTURE_PROVIDER command. Every verified Memory with its subject, profile, terms and - for someone else's fact - its person label, every backfill index row, every verified restatement / ending of an existing SELF or OTHER Memory, every verified forget and correction of an owned Memory, and the typed completion commit together or not at all; the database derives the owner, the Session and the source turn from the execution. COMPLETED means this call wrote the typed result; NO_OP means no RUNNING execution held the effect CLAIMED, so nothing was written. Anything else is a transport failure. */
 async completeUnderstandingCapture(id:string,command:PersonalUnderstandingCaptureCommandV3,attempt:number):Promise<'COMPLETED'|'NO_OP'>{
  // S8B-03 (0186, E6): v4 - the database reads the turn's voice source and decides source, score and the allowed operations.
  // CTKL-01 C-16 (0224): v5 = v4 run only by the attempt holding the claim.
  // CTKL-01 Task 6 D (0228, candidate): v6 = v5's fence and v4, then each correction's verified person label (D-2; NULL when the
  // correction named nobody) and the coverage of this turn's compound MEMORY_WRITE Memory by its atomic facts (D-1).
  // ISR-01 Stage 5 (0291): v8 - v7 without the limits on how many facts, how long a statement, how a passing state must end.
  // ISR-01 Stage 4 (0290): the same command, and IN THE SAME TRANSACTION the provenance of what it wrote
  // (the earlier turns and known Memories each new Memory rests on) and the further records a correction replaces. A cited
  // source that is not the person's, or is no longer there, refuses the whole command: no Memory commits without it.
  const payload={p_execution_id:id,...captureCommandPayload(command),p_attempt:attempt};
  const value=await this.request<unknown>('rpc/complete_post_response_personal_capture_v8',{method:'POST',body:JSON.stringify(payload)});
  if(value==='COMPLETED'||value==='NO_OP')return value;throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');}
 /** CTKL-01 AEA (S3 + M3; migration 0220): asked BEFORE the ledger acquire, so a delivery that may not start yet acquires nothing and consumes no attempt. The application supplies the event's subject identities only; the database answers the source exchange's frontier (the 0072 predicate) and the earliest earlier completed turn of the same user whose execution is absent or RUNNING. Anything but exactly one well-formed row is a transport failure (fail closed: the delivery waits). */
 async readiness(userId:string,sessionId:string,sourceTurnId:string):Promise<PostResponseReadiness>{const value=await this.request<unknown>('rpc/server_post_response_readiness_v1',{method:'POST',body:JSON.stringify({p_user_id:userId,p_session_id:sessionId,p_source_turn_id:sourceTurnId})});const parsed=parsePostResponseReadiness(value);if(!parsed)throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');return parsed;}
 async finish(id:string,state:'COMPLETED'|'SKIPPED'|'QUARANTINED'|'FAILED',outcome:string,stage:string,attempt:number):Promise<boolean>{return this.booleanRpc('finish_post_response_intelligence_execution_v2',{p_execution_id:id,p_state:state,p_outcome_code:outcome,p_stage:stage,p_attempt:attempt});}
 private async booleanRpc(name:string,body:Record<string,unknown>):Promise<boolean>{const value=await this.request<boolean>(`rpc/${name}`,{method:'POST',body:JSON.stringify(body)});return value===true;}
 private async request<T>(path:string,init:RequestInit):Promise<T>{const base=process.env.SUPABASE_URL?.replace(/\/$/u,''),key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!base||!key)throw new Error('POST_RESPONSE_DATABASE_DISABLED');let response:Response;try{response=await fetch(`${base}/rest/v1/${path}`,{...init,headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},signal:AbortSignal.timeout(5000)});}catch{throw new PostResponseDatabaseError('POST_RESPONSE_DATABASE_UNAVAILABLE','UNAVAILABLE');}if(!response.ok)throw new PostResponseDatabaseError('POST_RESPONSE_DATABASE_UNAVAILABLE',await postResponseDatabaseFailureOf(response));if(response.status===204)return undefined as T;
  // CTKL-01 C-16 (review R2-N2): a 2xx whose body read aborts (the request deadline) or is not JSON is a LOST round trip - the
  // write may have committed - so it is a genuine interruption; the fence and each command's idempotency settle a committed one.
  try{return await response.json()as T;}catch{throw new PostResponseDatabaseError('POST_RESPONSE_DATABASE_UNAVAILABLE','UNAVAILABLE');}}
}
const READINESS_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** CTKL-01 AEA: exactly one row, a known frontier state, and a null or UUID predecessor - or nothing. */
export function parsePostResponseReadiness(value:unknown):PostResponseReadiness|null{
 if(!Array.isArray(value)||value.length!==1)return null;
 const row=value[0]as{frontier?:unknown;pending_predecessor_turn_id?:unknown}|null;
 if(!row||typeof row.frontier!=='string'||!(POST_RESPONSE_FRONTIER_STATES as readonly string[]).includes(row.frontier))return null;
 const predecessor=row.pending_predecessor_turn_id;
 if(predecessor!==null&&(typeof predecessor!=='string'||!READINESS_UUID.test(predecessor)))return null;
 return{frontier:row.frontier as PostResponseReadiness['frontier'],pendingPredecessorTurnId:predecessor};
}
const MEMORY_REFERENCE=/^memory:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** CTKL-01 C-16 A2: exactly one row; COMPLETED carries a known committed disposition and a memory reference exactly when that disposition is CURRENT; RECLAIMED carries NOT_COMMITTED (or no disposition: the caller's own uncommitted claim); the other outcomes carry no reference - or nothing. */
export function parseMemoryWriteRecovery(value:unknown):MemoryWriteRecovery|null{
 if(!Array.isArray(value)||value.length!==1)return null;
 const row=value[0]as{outcome?:unknown;result_reference?:unknown;disposition?:unknown}|null;
 if(!row||typeof row.outcome!=='string')return null;
 const reference=row.result_reference;
 if(row.outcome==='COMPLETED'){
  if(typeof row.disposition!=='string'||row.disposition==='NOT_COMMITTED'||!(MEMORY_WRITE_RECOVERY_DISPOSITIONS as readonly string[]).includes(row.disposition))return null;
  const disposition=row.disposition as Exclude<MemoryWriteRecoveryDisposition,'NOT_COMMITTED'>;
  if(disposition==='CURRENT')return typeof reference==='string'&&MEMORY_REFERENCE.test(reference)?{outcome:'COMPLETED',disposition,freshEvidenceId:reference as `memory:${string}`}:null;
  return reference===null?{outcome:'COMPLETED',disposition,freshEvidenceId:null}:null;
 }
 if(reference!==null)return null;
 if(row.outcome==='RECLAIMED')return row.disposition==='NOT_COMMITTED'||row.disposition===null?{outcome:'RECLAIMED'}:null;
 if(row.outcome==='RECOVERY_EXHAUSTED'||row.outcome==='NOT_CLAIMED'||row.outcome==='FENCED')return{outcome:row.outcome};
 return null;
}
