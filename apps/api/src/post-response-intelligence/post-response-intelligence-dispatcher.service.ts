import{randomUUID}from'node:crypto';import{clearCognitionDiscard,cognitionDiscardNoted,runInCognitionDiscardScope,type CognitionDiscardScope}from'../cognition/cognition-discard';import{isRecoverableInterruption}from'./post-response-interruption';import{PersonalUnderstandingCaptureService}from'../personal-understanding/personal-understanding-capture.service';import{Inject,Injectable,Optional}from'@nestjs/common';import{BackgroundIntelligenceAuthorityService}from'../background-intelligence/background-intelligence-authority.service';import { CognitionGateService } from '../cognition/cognition-gate.service';
import type{BackgroundIntelligenceExecutionContext}from'../background-intelligence/background-intelligence-authority.service';import{BackgroundIntelligenceEnrichmentService}from'../background-intelligence/background-intelligence-enrichment.service';import{HypothesisGenerationIntentExtractionService}from'../hypothesis/hypothesis-generation-intent-extraction.service';import type{AuthorizedHypothesisGenerationIntent}from'../hypothesis/hypothesis-generation-intent-authority.types';import{HypothesisGenerationRequestAssemblerService}from'../hypothesis/hypothesis-generation-request-assembler.service';import{HYPOTHESIS_CANDIDATE_GENERATOR,type BoundHypothesisCandidateGenerator}from'../hypothesis/hypothesis-candidate-generator-provider.types';import type{HimHypothesisGenerationContext}from'../hypothesis/him-hypothesis-generation-context';import type{HypothesisEvidenceAssociationSnapshot}from'../hypothesis/hypothesis-evidence-association.types';import{isValidRuntimeEventEnvelope,type RuntimeEventEnvelope}from'../runtime-events/runtime-event.types';import{recoverAssociationResult,toDurableAssociationResult}from'./durable-association-result';import type{AssociationRecovery,DurableAssociationResult}from'./durable-association-result';import{recoverConfidenceBatchResult}from'./durable-confidence-batch-result';import{recoverCandidateProviderResult,recoverHypothesisPersistenceResult}from'./durable-generation-result';import type{CandidateProviderRecovery,DurableCandidateProviderResult}from'./durable-generation-result';import{recoverHimBrainContextResult}from'./durable-him-brain-context-result';import type{DurableHimBrainContextResult}from'./durable-him-brain-context-result';import{recoverHypothesisUpdateBatchResult}from'./durable-hypothesis-update-batch-result';import{recoverDurableIntentProviderResult}from'./durable-intent-provider-result';import{ModelAssistedHypothesisAssociationService}from'./model-assisted-hypothesis-association.service';import{PostResponseIntelligenceRepository}from'./post-response-intelligence.repository';import{POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_OUTCOME,POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_STAGE}from'./post-response-provider-budget';import type{PostResponseProviderBudget,PostResponseProviderEffect}from'./post-response-provider-budget';import{PostResponseProviderBudgetService}from'./post-response-provider-budget.service';import{classifyOperationalFailure}from'../observability/operational-failure';import{TelemetryService}from'../observability/telemetry.service';import type{ConfidenceBatchCommandStatus,HimBrainContextCommandStatus,IntelligenceEffect,IntelligenceEffectState,IntelligenceExecution,PostResponseDispatchOptions,RecoverableIntelligenceEffect}from'./post-response-intelligence.types';import{POST_RESPONSE_DELIVERY_CEILING,POST_RESPONSE_FRONTIER_FINAL_STAGES,POST_RESPONSE_FRONTIER_NOT_ESTABLISHED_OUTCOME,POST_RESPONSE_RECOVERY_EXHAUSTED_STAGE_SUFFIX,RECOVERABLE_INTELLIGENCE_EFFECTS}from'./post-response-intelligence.types';import{SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED}from'../hypothesis/hypothesis-subject-grounding.types';import type{AuthorizedSubjectGroundingUniverse}from'../hypothesis/hypothesis-subject-grounding.types';

type ProviderEffectOpening='OPEN'|'LOST'|'PROVIDER_BUDGET_EXHAUSTED'|'RECOVERY_EXHAUSTED';
/** ISR-01 B-6.1 (0258): the stage of an execution whose present writer is stopped for the person (ACTIVE or HELD). */
export const LEGACY_WRITER_STOPPED='LEGACY_WRITER_STOPPED';
/** ISR-01 WP1.0: one delivery's discard scope, and the execution it owns once the cognition precheck passed. */
type CognitionDispatchScope=CognitionDiscardScope&{execution?:IntelligenceExecution};
@Injectable()
export class PostResponseIntelligenceDispatcherService{
 constructor(private readonly ledger:PostResponseIntelligenceRepository,private readonly authority:BackgroundIntelligenceAuthorityService,private readonly enrichment:BackgroundIntelligenceEnrichmentService,private readonly extraction:HypothesisGenerationIntentExtractionService,private readonly assembler:HypothesisGenerationRequestAssemblerService,@Inject(HYPOTHESIS_CANDIDATE_GENERATOR)private readonly generator:BoundHypothesisCandidateGenerator,private readonly association:ModelAssistedHypothesisAssociationService,private readonly providerBudget:PostResponseProviderBudgetService,@Optional()private readonly telemetry?:TelemetryService,@Optional()private readonly understanding?:PersonalUnderstandingCaptureService,@Optional()private readonly cognition?:CognitionGateService){}
 // ISR-01 WP1.0 (0236): the write fence's refusal (55000 COGNITION_KNOWLEDGE_DISCARDED) is deterministic, so it is TERMINAL:
 // a delivery that met it records the discarded outcome (SKIPPED NOT_ELIGIBLE at stage COGNITION_KNOWLEDGE_DISCARDED) and is
 // never retried - a retry would only spend a delivery, and perhaps a provider call, on a known refusal. The Data API clients
 // note the refusal in this delivery's discard scope, so it is seen even where a step swallows the error.
 async dispatch(raw:string,options?:PostResponseDispatchOptions):Promise<boolean>{const scope:CognitionDispatchScope={discarded:false};let settled:boolean;
  try{settled=await runInCognitionDiscardScope(scope,()=>this.dispatchOnce(raw,options,scope));}
  catch(error){if(!scope.discarded||!scope.execution)throw error;return this.discarded(scope.execution);}
  if(settled||!scope.discarded||!scope.execution)return settled;return this.discarded(scope.execution);}
 private discarded(execution:IntelligenceExecution):Promise<true>{return this.terminal(execution,'SKIPPED','NOT_ELIGIBLE','COGNITION_KNOWLEDGE_DISCARDED');}
 private async dispatchOnce(raw:string,options:PostResponseDispatchOptions|undefined,scope:CognitionDispatchScope):Promise<boolean>{let event:RuntimeEventEnvelope;try{event=JSON.parse(raw)as RuntimeEventEnvelope;}catch{return true;}if(!isValidRuntimeEventEnvelope(event))return true;if(event.event_type!=='ConversationTurnCompleted')return true;const v2=event.event_version==='2.0';const execution=await this.ledger.acquire({id:randomUUID(),eventId:event.event_id,userId:event.subject_user_id,sessionId:event.subject_session_id,sourceTurnId:event.subject_turn_id,eventVersion:event.event_version,processingPath:(event.payload.processing_path??null)as'FAST'|'DEEP'|null,safetyDisposition:v2?event.payload.safety_disposition as'ALLOW'|'GUIDED'|'BLOCK':null});if(execution.state!=='RUNNING')return true;let effects=await this.ledger.effects(execution.id);
   // CTKL-01 C-16 (QAN-BL-INTEL-13; migration 0224): an effect an earlier delivery of THIS execution left CLAIMED is no
   // longer a quarantine of everything after it. This delivery is the execution's current owner (its attempt number,
   // execution.attempt_count, is the fence epoch every command below carries), and it recovers that ONE interrupted
   // effect at most ONCE: MEMORY_WRITE from its durable outcome (never a blind replay), a provider effect by re-running
   // its ONE provider request through the QIR-005 recovery slot, persistence by re-running its one atomic command. More
   // than one CLAIMED effect, a CLAIMED managed effect, or a claim not held by an EARLIER attempt is impossible under the
   // sequential DAG and stays the integrity quarantine. An effect whose one recovery was itself interrupted is RE-DRIVEN
   // AUTOMATICALLY by this delivery (Task 6 OC outcome 2, 0230): the database clears the used recovery under the fence and
   // audits it, and the effect is recovered once more through the same commands - at most once per delivery, never at the
   // delivery ceiling, so at most twice in the execution's life (0224's re-drive bound). A stale delivery is fenced by the database:
   // it reads the existing "lost" answers and never claims, completes, writes or finishes after this one took over.
   const interruption=interruptedEffect(effects,execution.attempt_count);
   if(interruption==='INDETERMINATE')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','EFFECT_RECOVERY');
   // The delivery ceiling still wins: at the last attempt nothing is recovered (the CLAIMED row stays, observable).
   if(interruption&&execution.attempt_count>=5)return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','EFFECT_RECOVERY');
   if(execution.attempt_count>=5)return this.terminal(execution,'QUARANTINED','MAX_ATTEMPTS','DELIVERY');
   // A committed MEMORY_WRITE completes from durable state even after a second interruption, so only the database decides it
   // (openMemoryWrite re-drives it only when the database answers RECOVERY_EXHAUSTED: nothing committed). Every other exhausted
   // effect is re-driven here, BEFORE the provider budget is reconstructed below from the re-read durable ledger - so its
   // recovery slot is the one 0224's cleared recovered_from_attempt now grants, never a slot raised at runtime.
   if(interruption?.exhausted&&interruption.effect!=='MEMORY_WRITE'){
    const redriven=await this.redriveAutomatically(execution,interruption.effect);
    if(redriven==='FENCED')return true;
    if(redriven!=='REDRIVEN')return this.recoveryExhausted(execution,interruption.effect);
    effects=await this.ledger.effects(execution.id);}
   const interrupted=interruption?.effect;const owner=execution.attempt_count;if(!v2)return this.terminal(execution,'SKIPPED','LEGACY_UNSUPPORTED','VALIDATION');const authorized=await this.authority.authorize(event);if(authorized.outcome!=='AUTHORIZED'||!authorized.context)return this.terminal(execution,'QUARANTINED',authorized.outcome==='NOT_AUTHORIZED_OWNER_MISMATCH'?'CANONICAL_MISMATCH':'AUTHORITY_REJECTED','AUTHORITY');if(execution.safety_disposition!=='ALLOW')return this.terminal(execution,'SKIPPED','SAFETY_SKIPPED','SAFETY');const context=authorized.context;
   // INTEL-SEMANTIC-REVIEW-01 (WP1.0, contract §4.2; annex §4): no analysis without the person's permission at the start, and none of a
   // conversation the person deleted. FAIL-CLOSED: an unanswerable gate skips. Pause / withdrawal stop it at the next execution.
   // ISR-01 B-6.1 (migration 0258): the present writers stopped for the person (ACTIVE or HELD): read once, before any provider.
   let stops:ReadonlySet<string>=new Set();
   // ISR-01 Stage 5 (R-9): for a person whose READING_FORMATION is ACTIVE the capture is the turn's one reading and the one
   // writer of Memories (the earlier explicit-statement writer rests); Readings are the deeper pass's (knowledge-formation/).
   let forming=false;
   // ISR-01 Stage 5 (0291, 1.7): the person asked in THIS message that something be forgotten, and it was. Only the shared capture
   // may still read the message for the rest of what it says; every other writer keeps the refusal, so none begins.
   let captureOnly=false;
   if(this.cognition){const permit=await this.cognition.begin(context.userId);if(!permit.permitted||(await this.cognition.usable(context.userId,'SESSION',[context.sessionId])).length===0)return this.terminal(execution,'SKIPPED','NOT_ELIGIBLE','ELIGIBILITY_CONSENT_NOT_PERMITTED');
     // WP1.0 (0236): nor of a turn of a paused period, nor of one whose epoch a later command changed (no backfill: a
     // retry, a redelivery or a restart of this execution meets the same stamp and is skipped the same way).
     const evidence=await this.cognition.evidence(context.userId,[context.sourceTurnId]);
     captureOnly=evidence==='DISCARD_CONSENT_CHANGED'&&!!this.understanding&&await this.cognition.askedDeletionCapture(context.userId,context.sourceTurnId);
     if(evidence!=='PROCEED'&&!captureOnly)return this.terminal(execution,'SKIPPED','NOT_ELIGIBLE','ELIGIBILITY_CONSENT_NOT_PERMITTED');
     // DEC-10: under ACTIVE / HELD the present writer does not run (it never resumes because a responsibility was held), so a
     // stopped writer asks no provider and pays nothing. Unanswerable stops every present writer (fail-closed, in the gate).
     stops=await this.cognition.legacyWriterStops(context.userId);if(captureOnly)stops=new Set([...stops,'READING_FORMATION']);
     forming=!!this.understanding&&!stops.has('CONSOLIDATION')&&stops.has('READING_FORMATION')&&(await this.cognition.mode(context.userId,'READING_FORMATION'))==='ACTIVE';}scope.execution=execution;const turn=await this.enrichment.readCanonicalSourceTurn(context);if(turn.processing_path!==execution.processing_path)return this.terminal(execution,'QUARANTINED','CANONICAL_MISMATCH','CANONICAL_REREAD');
   // INTEL-TM-01 (CC-4): the ONE fail-soft step. For every ALLOW execution, after the canonical reread and before any
   // step that can end the execution early, the reader's withdrawal housekeeping runs once (no provider, no effect key,
   // no retry of its own). It decides no reliance - that is read from committed facts by every consumer - so its failure
   // is visible as one content-free signal and changes nothing else: no quarantine, no redelivery, no skipped step.
   await this.maintainWithdrawnEvidence(context);
  const completed=new Set(effects.filter(effect=>effect.state==='COMPLETED').map(effect=>effect.effect_key));
  // QIR-005: the HARD lifecycle provider budget is opened HERE, from the durable
  // effect ledger and nothing else.
  //
  // Exactly three post-response effects are provider-backed - ASSOCIATION_PROVIDER,
  // INTENT_PROVIDER and CANDIDATE_PROVIDER - so one durable execution may spend at
  // most three provider slots, one per effect. Because the spent set is
  // reconstructed from durable state alone, the budget is a property of the
  // EXECUTION, not of this delivery: a duplicate Redis delivery, a reclaimed
  // redelivery, a redispatch, a retry or a process restart re-derives the same
  // spent set instead of resetting it, and there is no per-delivery allowance.
  //
  // Both CLAIMED and COMPLETED provider effects count as spent, and a spent slot
  // is never refunded: after a durable claim the runtime can never prove that no
  // external provider request was emitted. CTKL-01 C-16: an interrupted provider
  // effect re-runs its ONE request only through the separate, bounded recovery
  // slot (one per interrupted provider effect, reconstructed from the same
  // durable snapshot), never through a refunded slot.
  const budget=this.providerBudget.open(effects,execution.processing_path);
  // QHIA-012 Brain Context materialization runs HERE - after event validation,
  // execution acquisition, canonical execution authority, canonical source-turn
  // verification and a confirmed ALLOW safety disposition, and BEFORE every
  // piece of work that can legitimately end this execution early: the Memory
  // write, Association, the automatic Hypothesis Update batch, the Information
  // Gap sync, generation eligibility, the Intent and Candidate providers,
  // persistence and the Confidence batch.
  //
  // The ordering is the whole point. Brain Context is a background human
  // intelligence bridge for the NEXT turn, and it must not disappear merely
  // because this turn's Hypothesis generation is not eligible, its Intent is not
  // authorized, or its assembly is not ready - all of which are normal SKIPPED
  // outcomes that would otherwise return long before any materialization
  // happened. It also runs ahead of the post-persistence Confidence resume, so a
  // redelivered execution that already persisted its generated Hypotheses still
  // materializes the Brain Context it owes the next turn.
  // Not for a message read only for what stands beside its own forget (captureOnly): the fence would refuse the write.
  if(!captureOnly){
  const brainContext=await this.materializeHimBrainContext(execution,effects,context);
  if(brainContext==='FAILED')return false;
  if(brainContext==='QUARANTINED')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HIM_BRAIN_CONTEXT_MATERIALIZATION');
  if(brainContext==='MATERIALIZED')completed.add('HIM_BRAIN_CONTEXT_MATERIALIZATION');
  }
  // QAN-AUD-06 post-persistence durable resume. Once generation persistence is
  // durably COMPLETED, the only work this execution can still owe is the
  // managed Confidence batch, so a redelivery rebuilds the generation result
  // from the durable Intent -> Candidate -> Persistence chain and resumes
  // directly at Confidence. It reruns NO Memory write, NO Association
  // preparation or provider, NO automatic Hypothesis Update, NO eligibility
  // recomputation, NO Intent or Candidate provider and NO persistence write -
  // otherwise a world change between the original persistence and the retry
  // could terminate the execution SKIPPED and strand a durable generated
  // Hypothesis without its required Confidence evaluation. Missing, legacy,
  // malformed, foreign, reordered or inconsistent durable generation state
  // quarantines: nothing is inferred or repaired from current Hypothesis rows.
  // ISR-01 B-6.1 (0258): READING_FORMATION stopped, a persisted generation is not resumed (no confidence provider).
  if(completed.has('HYPOTHESIS_PERSISTENCE')&&stops.has('READING_FORMATION'))return this.terminal(execution,'SKIPPED','NOT_ELIGIBLE',LEGACY_WRITER_STOPPED);
  if(completed.has('HYPOTHESIS_PERSISTENCE'))return this.resumeGenerationConfidence(execution,effects,budget);
  const persistedMemory=effects.find(effect=>effect.effect_key==='MEMORY_WRITE'&&effect.state==='COMPLETED');let freshEvidenceId:string|undefined;
  if(persistedMemory){if(persistedMemory.result_code==='NO_FRESH_EVIDENCE'&&persistedMemory.result_reference===null){}else if(persistedMemory.result_code==='FRESH_EVIDENCE_CREATED'&&validEvidenceReference(persistedMemory.result_reference))freshEvidenceId=persistedMemory.result_reference;else return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_RECOVERY');}
  else{
   // CTKL-01 C-16 A2: an interrupted MEMORY_WRITE is decided by its durable outcome. Committed: it completes now from the
   // Memory's CURRENT standing (fresh Evidence only while still current - never forgotten, withdrawn, corrected,
   // superseded or ended knowledge). Not committed: this attempt holds it and the writer runs once more, re-checking the
   // person's current state at its own commit.
   const opened=await this.openMemoryWrite(execution,interrupted);
   if(opened==='LOST')return true;
   if(opened==='RECOVERY_EXHAUSTED')return this.recoveryExhausted(execution,'MEMORY_WRITE');
   if(opened!=='OPEN'){completed.add('MEMORY_WRITE');freshEvidenceId=opened.freshEvidenceId??undefined;}
   else{try{const result=(stops.has('CONSOLIDATION')||forming||captureOnly)?{decision:'SKIP' as const,reason:LEGACY_WRITER_STOPPED}:await this.enrichment.evaluateAndWriteMemory(context,turn.content,owner);if(!await this.ledger.completeMemory(execution.id,result,owner))return true;completed.add('MEMORY_WRITE');if(result.decision==='WRITE')freshEvidenceId=result.evidenceId;}catch(error){return isRecoverableInterruption(error)?this.interrupted(execution,'MEMORY_WRITE',interrupted):this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','MEMORY_WRITE');}}}
  // S8A-03 CP2 (QIR-005 v2): the fourth provider effect, AFTER the deterministic MEMORY_WRITE (whose result, fresh
  // Evidence and contract are unchanged) and BEFORE Association. See captureUnderstanding below.
  // ISR-01 B-6.1 / B-6.2 (0258): Memory capture is CONSOLIDATION's present writer: stopped, it neither claims nor asks.
  // A capture already durably COMPLETED is still recovered as before (zero provider calls).
  const understanding=await this.captureUnderstanding(execution,effects,completed,budget,context,turn.content,interrupted,stops.has('CONSOLIDATION'));
  if(understanding==='FAILED')return false;
  if(understanding==='INTERRUPTED')return this.interrupted(execution,'UNDERSTANDING_CAPTURE_PROVIDER',interrupted);
  if(understanding==='RECOVERY_EXHAUSTED')return this.recoveryExhausted(execution,'UNDERSTANDING_CAPTURE_PROVIDER');
  if(understanding==='LOST')return true;
  if(understanding==='PROVIDER_BUDGET_EXHAUSTED')return this.providerBudgetExhausted(execution);
  if(understanding==='QUARANTINED')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','UNDERSTANDING_CAPTURE_PROVIDER');
  // ISR-01 B-6.1 / B-6.2 (0258): everything from here (Association, updates, information gaps, Intent, Candidate, persistence,
  // Confidence) is READING_FORMATION's present writer: stopped, the execution ends here, before any of their providers.
  if(stops.has('READING_FORMATION'))return this.terminal(execution,'SKIPPED','NOT_ELIGIBLE',LEGACY_WRITER_STOPPED);
  // A durably COMPLETED ASSOCIATION_PROVIDER carries its own post-authority result, so a redelivery recovers the exact NO_ASSOCIATION or authorized command batch instead of losing it with the process. Recovery is deterministic: a legacy result-less completion, a malformed payload, or a payload bound to different Evidence is INDETERMINATE and quarantines - never a provider replay, never inference. Fresh and recovered Association converge on the same durable-equivalent value, which A2.3c consumes below.
  if(!freshEvidenceId&&completed.has('ASSOCIATION_PROVIDER'))return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_RECOVERY');
  let association:Exclude<AssociationRecovery,{status:'INDETERMINATE'}>|undefined;
  if(freshEvidenceId){if(completed.has('ASSOCIATION_PROVIDER')){const recovered=recoverAssociationResult(effects.find(effect=>effect.effect_key==='ASSOCIATION_PROVIDER')!,freshEvidenceId);if(recovered.status==='INDETERMINATE')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_RECOVERY');budget.recover('ASSOCIATION_PROVIDER');association=recovered;}else{const preparation=await this.association.prepare(context,freshEvidenceId);if(preparation.status==='NOT_AUTHORIZED')return this.terminal(execution,'QUARANTINED','AUTHORITY_REJECTED','ASSOCIATION_PREPARATION');if(preparation.status==='PREPARED'){const durable=await this.completeAssociation(execution,budget,completed,event,context,preparation.snapshot,interrupted);if(durable==='PROVIDER_BUDGET_EXHAUSTED')return this.providerBudgetExhausted(execution);if(durable==='RECOVERY_EXHAUSTED')return this.recoveryExhausted(execution,'ASSOCIATION_PROVIDER');if(durable==='INTERRUPTED')return this.interrupted(execution,'ASSOCIATION_PROVIDER',interrupted);if(!durable)return true;association=durable.code==='NO_ASSOCIATION'?{status:'NO_ASSOCIATION'}:{status:'AUTHORIZED_COMMANDS',commands:durable.commands};}}}
  // A2.3c: the durable authorized command batch is consumed automatically - and
  // exactly once - by the ONE managed database command, BEFORE the generation
  // provider reads active Hypotheses. The application never claims the managed
  // effect, never loops the process-level update boundary, and never sends the
  // command payload: it supplies only fresh audit/evaluation UUID identities,
  // and the database derives user/session from the execution and the commands
  // from the durable A2.3a result, committing claim + mutations + exact-version
  // Confidence + the immutable receipt in one transaction. A completed
  // UPDATES_APPLIED redelivery recovers the exact receipts with zero mutation,
  // zero Confidence and zero provider calls; UPDATES_REJECTED, a malformed
  // receipt, a batch coexisting with NO_ASSOCIATION, or an impossible CLAIMED
  // row quarantines - never a replay.
  const persistedUpdateBatch=effects.find(effect=>effect.effect_key==='HYPOTHESIS_UPDATE_BATCH'&&effect.state==='COMPLETED');
  if(!association||association.status==='NO_ASSOCIATION'){if(persistedUpdateBatch)return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_UPDATE_BATCH_RECOVERY');}
  else if(persistedUpdateBatch){if(recoverHypothesisUpdateBatchResult(persistedUpdateBatch,association.commands).status!=='UPDATES_APPLIED')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_UPDATE_BATCH_RECOVERY');}
  else{const invocationIds=association.commands.map(()=>({updateId:randomUUID(),confidenceEvaluationId:randomUUID()}));
   let executed=false;try{executed=await this.ledger.executeHypothesisUpdateBatch(execution.id,invocationIds,owner);}catch{executed=false;}
   if(!executed){
    // The managed command is atomic but HTTP transport is not: a lost response
    // may follow a committed transaction. Reconcile from durable state before
    // acting - never blindly replay, never blindly quarantine.
    let reread:readonly IntelligenceEffectState[];try{reread=await this.ledger.effects(execution.id);}catch{return false;}
    const durableBatch=reread.find(effect=>effect.effect_key==='HYPOTHESIS_UPDATE_BATCH');
    if(!durableBatch)return false;
    if(durableBatch.state!=='COMPLETED')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_UPDATE_BATCH');
    if(recoverHypothesisUpdateBatchResult(durableBatch,association.commands).status!=='UPDATES_APPLIED')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_UPDATE_BATCH_RECOVERY');
   }}
  // Information Gap / Question Integration v1: once a successful or recovered
  // UPDATES_APPLIED batch exists, its exact-version EVALUATED Confidence
  // receipts are synchronized into the frozen Information Gap Runtime BEFORE
  // any downstream Intent/Candidate provider activity. The command receives
  // ONLY the execution identity and derives/validates every source itself; a
  // PENDING_RETRY receipt is never fabricated into a gap. A transport failure
  // returns non-terminal (zero downstream provider work) so the existing
  // bounded redelivery recovers the completed batch and reruns the idempotent
  // sync - never replaying the mutation or its Confidence evaluations; a
  // QUARANTINED sync result fails closed.
  if(association&&association.status==='AUTHORIZED_COMMANDS'){
   const gapSync=await this.syncInformationGaps(execution);
   if(gapSync==='FAILED')return false;
   if(gapSync==='QUARANTINED')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','INFORMATION_GAP_SYNC');
  }
  // INTEL-RECOVERY-01 (P9): with no keyword gate, a turn that issued or answered a Memory command is excluded structurally
  // (the committed command rows, as background capture does since 0152) - its words are the command's, not the person's.
  if(await this.enrichment.readTurnIsMemoryCommand?.(context))return this.terminal(execution,'SKIPPED','NOT_ELIGIBLE','ELIGIBILITY_COMMAND_TURN');
  const assessment=await this.enrichment.evaluateGenerationEligibility(context,turn.content,'ALLOW');if(!('triggerClassification'in assessment))return this.terminal(execution,'SKIPPED','NOT_ELIGIBLE',`ELIGIBILITY_${assessment.eligibility.reason}`);
  // S8B-03 (E7): a LOW voice turn never feeds Hypothesis generation or the Intent - its text is not reliable enough.
  if((await this.enrichment.readTurnVoiceProvenance?.(context))?.asrConfidenceBand==='LOW')return this.terminal(execution,'SKIPPED','NOT_ELIGIBLE','ELIGIBILITY_ASR_LOW');
  // A durably COMPLETED INTENT_PROVIDER carries its own post-authority result, so a redelivery recovers the exact authorized intent instead of losing it with the process and false-skipping. A fresh run persists the typed result atomically with completion before consuming it.
  const persistedIntent=effects.find(effect=>effect.effect_key==='INTENT_PROVIDER'&&effect.state==='COMPLETED');let intent:AuthorizedHypothesisGenerationIntent;
  if(persistedIntent){const recovered=recoverDurableIntentProviderResult(persistedIntent,execution);if(recovered.status==='INDETERMINATE')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','INTENT_RECOVERY');budget.recover('INTENT_PROVIDER');if(recovered.status==='NOT_AUTHORIZED')return this.terminal(execution,'SKIPPED','INTENT_NOT_AUTHORIZED','INTENT');intent=recovered.intent;}
  else{
   // QIR-005: fresh Intent work passes the centralized provider-budget gate
   // BEFORE its durable claim. An exhausted budget issues ZERO provider
   // transport and claims nothing; a failed durable claim consumes no slot and
   // also calls no provider; only a SUCCEEDED claim spends the slot, and only
   // then is the single provider transport attempt made.
   // CTKL-01 C-16: an interrupted Intent re-runs through the recovery slot instead (reopenProviderEffect).
   let opened:ProviderEffectOpening;if(interrupted==='INTENT_PROVIDER')opened=await this.reopenProviderEffect(execution,budget,'INTENT_PROVIDER');else if(budget.authorize('INTENT_PROVIDER')==='EXHAUSTED')opened='PROVIDER_BUDGET_EXHAUSTED';else if(!await this.ledger.claim(execution.id,'INTENT_PROVIDER',execution.attempt_count))opened='LOST';else{budget.spend('INTENT_PROVIDER');opened='OPEN';}
   if(opened==='PROVIDER_BUDGET_EXHAUSTED')return this.providerBudgetExhausted(execution);
   if(opened==='RECOVERY_EXHAUSTED')return this.recoveryExhausted(execution,'INTENT_PROVIDER');
   if(opened==='LOST')return true;let extracted:Awaited<ReturnType<HypothesisGenerationIntentExtractionService['extract']>>;try{extracted=await this.extraction.extract({currentTurn:{id:turn.id,sessionId:turn.session_id,role:'USER',status:'COMPLETED',text:turn.content},eligibility:assessment.eligibility,triggerReason:assessment.triggerClassification.reason,eligibleEvidence:assessment.eligibleEvidence});}catch(error){return isRecoverableInterruption(error)?this.interrupted(execution,'INTENT_PROVIDER',interrupted):this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','INTENT_PROVIDER');}
   if(!await this.ledger.completeIntent(execution.id,extracted,owner))return true;completed.add('INTENT_PROVIDER');if(extracted.status!=='AUTHORIZED')return this.terminal(execution,'SKIPPED','INTENT_NOT_AUTHORIZED','INTENT');intent=extracted.intent;}
  const assembled=this.assembler.assemble(intent);if(assembled.status!=='READY')return this.terminal(execution,'SKIPPED','ASSEMBLY_NOT_READY','ASSEMBLY');
  // Finding 08: generation is sequential, typed and durable. The Candidate
  // stage persists the exact post-validation canonical plan (stable Hypothesis
  // UUIDs assigned before completion) atomically with CLAIMED -> COMPLETED, so
  // a redelivery recovers the exact plan with zero provider calls instead of
  // losing it with the process. A completed Candidate with no Persistence
  // effect is a VALID recoverable state and continues straight to persistence.
  // Legacy result-less, malformed or intent-mismatched durable results are
  // INDETERMINATE and quarantine - never a provider replay, never inference,
  // never replacement IDs.
  const persistedCandidate=effects.find(effect=>effect.effect_key==='CANDIDATE_PROVIDER'&&effect.state==='COMPLETED');let candidate:Exclude<CandidateProviderRecovery,{status:'INDETERMINATE'}>;
  if(persistedCandidate){const recovered=recoverCandidateProviderResult(persistedCandidate,intent);if(recovered.status==='INDETERMINATE')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','CANDIDATE_RECOVERY');budget.recover('CANDIDATE_PROVIDER');candidate=recovered;}
  else{if(completed.has('HYPOTHESIS_PERSISTENCE'))return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_PERSISTENCE_RECOVERY');
   // HIM Runtime Consumption v1: the canonical session HIM snapshot is read,
   // canonically projected and minimized BEFORE CANDIDATE_PROVIDER is claimed,
   // so a HIM read/integrity/database failure can never strand the effect
   // CLAIMED before the provider was even invoked. A failure here claims
   // nothing, calls no provider, fabricates no EMPTY/UNKNOWN state, and
   // returns non-terminal (non-ACK) so the existing bounded delivery-attempt
   // policy retries and, when exhausted, the existing MAX_ATTEMPTS handling
   // quarantines. A valid EMPTY snapshot is NOT a failure: it arrives as three
   // explicit UNKNOWN metrics and the single provider call proceeds. Durable
   // recovery paths above/below never reach this read.
   let himContext:HimHypothesisGenerationContext;try{himContext=await this.enrichment.readHimHypothesisGenerationContext(context);}catch{return false;}
   // T-03C R2: the authorized subject-grounding universe is built by the SERVER
   // from the committed B1 / B2 / B3 truth of the execution's Session and
   // durably recorded BEFORE the Candidate claim - a failure here claims
   // nothing and calls no provider, exactly like the HIM read - and the
   // provider only ever sees its opaque per-execution handles.
   //
   // T-03C R3: that truth is cut at the IMMUTABLE causal semantic frontier of
   // this execution's own source finalized exchange, so the schedule the
   // worker happens to run on cannot change it. A worker that arrives before
   // the source exchange finished its FINAL semantic establishment gets the
   // explicit SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED condition instead of a
   // universe: it is NOT an empty universe and NOT a database failure. It
   // stores nothing, spends no provider budget slot, claims nothing, calls no
   // provider and returns non-terminal (non-ACK), so the existing bounded
   // delivery-attempt policy retries it once the FINAL semantic phase has
   // committed - exactly the recovery path a HIM read failure already uses.
   //
   // CTKL-01 AEA Addendum A-4: that check stays the safety net. Only when the
   // consumer dispatches with the frontier FINAL (readiness answered NEVER: the
   // permanent failure) and the builder still finds it not established does the
   // execution end - SKIPPED with the honest FRONTIER_NOT_ESTABLISHED at stage
   // FRONTIER_NEVER - after every frontier-independent stage above ran as today.
   // If the builder finds it ESTABLISHED by then, generation proceeds normally.
   // A NOT_ESTABLISHED wait at its ceiling is never final (Product Owner,
   // 2026-12-05): the consumer asks the frontier recovery and keeps waiting.
   let subjectGroundingUniverse:AuthorizedSubjectGroundingUniverse;
   try{const resolved=await this.ledger.buildSubjectGroundingUniverse(execution.id);
    if(resolved.status===SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED){const final=options?.frontierFinal;return final!==undefined&&(POST_RESPONSE_FRONTIER_FINAL_STAGES as readonly string[]).includes(final)?this.terminal(execution,'SKIPPED',POST_RESPONSE_FRONTIER_NOT_ESTABLISHED_OUTCOME,final):false;}
    subjectGroundingUniverse=resolved.universe;}catch{return false;}
   // QIR-005: the centralized provider-budget gate sits between the HIM read and
   // the Candidate claim, so BOTH fail-closed rules hold at once - a HIM
   // read/integrity failure still claims nothing and calls no provider, and an
   // exhausted budget still issues ZERO provider transport and leaves
   // CANDIDATE_PROVIDER unclaimed.
   // CTKL-01 C-16: an interrupted Candidate re-runs through the recovery slot; its earlier Reading proposals go with the re-claim.
   let opened:ProviderEffectOpening;if(interrupted==='CANDIDATE_PROVIDER')opened=await this.reopenProviderEffect(execution,budget,'CANDIDATE_PROVIDER');else if(budget.authorize('CANDIDATE_PROVIDER')==='EXHAUSTED')opened='PROVIDER_BUDGET_EXHAUSTED';else if(!await this.ledger.claim(execution.id,'CANDIDATE_PROVIDER',execution.attempt_count))opened='LOST';else{budget.spend('CANDIDATE_PROVIDER');opened='OPEN';}
   if(opened==='PROVIDER_BUDGET_EXHAUSTED')return this.providerBudgetExhausted(execution);
   if(opened==='RECOVERY_EXHAUSTED')return this.recoveryExhausted(execution,'CANDIDATE_PROVIDER');
   if(opened==='LOST')return true;let plan:DurableCandidateProviderResult;try{plan=await this.enrichment.generateHypothesisCandidatePlan(context,assembled.request,this.generator,himContext,subjectGroundingUniverse);}catch(error){return isRecoverableInterruption(error)?this.interrupted(execution,'CANDIDATE_PROVIDER',interrupted):this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','CANDIDATE_PROVIDER');}
   if(!await this.ledger.completeCandidateProvider(execution.id,plan,owner))return true;completed.add('CANDIDATE_PROVIDER');candidate=plan.code==='NO_ACCEPTED_CANDIDATES'?{status:'NO_ACCEPTED_CANDIDATES'}:{status:'VALIDATED_CANDIDATES',candidates:plan.candidates};}
  // Persistence is ONE atomic database command: every create/attach/link write
  // and the HYPOTHESIS_PERSISTENCE completion (with the exact ordered persisted
  // Hypothesis UUID list) commit in one transaction, so a mid-batch failure -
  // an Evidence turned ineligible included - rolls back the entire generated
  // graph and the effect stays CLAIMED for the fail-closed quarantine path.
  // The application performs no create/attach/link loop of its own, and the
  // downstream accepted set is the exact durable persisted-ID result on fresh
  // AND recovered executions: a completed generation retry can never silently
  // collapse to accepted=[].
  const persistedPersistence=effects.find(effect=>effect.effect_key==='HYPOTHESIS_PERSISTENCE'&&effect.state==='COMPLETED');let acceptedHypothesisIds:readonly string[];
  if(persistedPersistence){const recovered=recoverHypothesisPersistenceResult(persistedPersistence,candidate);if(recovered.status==='INDETERMINATE')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_PERSISTENCE_RECOVERY');acceptedHypothesisIds=recovered.hypothesisIds;}
  else{
   // CTKL-01 C-16: CLAIMED persistence never committed (one atomic command), so its one recovery re-runs it - no provider.
   const opened=interrupted==='HYPOTHESIS_PERSISTENCE'?await this.reopenPersistence(execution):await this.ledger.claim(execution.id,'HYPOTHESIS_PERSISTENCE',execution.attempt_count)?'OPEN':'LOST';if(opened==='RECOVERY_EXHAUSTED')return this.recoveryExhausted(execution,'HYPOTHESIS_PERSISTENCE');if(opened==='LOST')return true;
   try{if(!await this.ledger.persistHypothesisGeneration(execution.id,owner))return true;}catch(error){return isRecoverableInterruption(error)?this.interrupted(execution,'HYPOTHESIS_PERSISTENCE',interrupted):this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_PERSISTENCE');}
   completed.add('HYPOTHESIS_PERSISTENCE');acceptedHypothesisIds=candidate.status==='VALIDATED_CANDIDATES'?candidate.candidates.map(item=>item.hypothesisId):[];}
  return this.confidenceBatch(execution,effects,acceptedHypothesisIds);}
 // The managed QHIA-012 Brain Context materialization stage.
 //
 // There is no application-level claim and no generic completion: the
 // application reads the ONE execution-bound source RPC, projects it through the
 // SHARED QHIA-004 projection, and issues ONE atomic typed completion command
 // that inserts the effect DIRECTLY as COMPLETED. Because nothing is ever
 // claimed, a crash anywhere between the source read and the completion simply
 // leaves no effect row - a fully recoverable state the next redelivery redoes -
 // rather than an irrecoverable stranded CLAIMED materialization.
 //
 // An already-valid durable result is REUSED with zero HIM rereads and zero
 // source requests, and is never overwritten: the first durable result is
 // immutable. A malformed or impossible completed materialization fails closed
 // as INDETERMINATE under the existing durable-effect integrity convention. A
 // source-read failure returns non-terminal with no effect row written, so the
 // existing bounded delivery-attempt policy retries and, when exhausted, the
 // existing MAX_ATTEMPTS handling quarantines. An ambiguous completion response
 // is reconciled from durable state - never fabricated from an HTTP outcome.
 //
 // No provider, model router, LLM, embedding or reranker is invoked here, and no
 // user text is parsed: slot and context selection are entirely server-derived
 // from the frozen registry and the exact ACTIVE QHIA-006 bindings.
 // INTEL-TM-01 (CC-4): the withdrawal housekeeping. It only detaches links to Memory the reader forgot or disabled,
 // with the immutable record, one version step and the same-transaction exact-version Confidence. Reliance is the same
 // before and after it and the same if it never runs (no Redis, a quarantined execution, no further turn), so every
 // failure is swallowed here after one bounded outcome signal: never an exception, a quarantine or a redelivery.
 private async maintainWithdrawnEvidence(context:BackgroundIntelligenceExecutionContext):Promise<void>{
  let outcome:'success'|'transport_failure'|'integrity_failure'='success';
  try{await this.enrichment.reevaluateWithdrawnHypothesisEvidence(context);}catch(error){outcome=classifyOperationalFailure(error)==='TRANSPORT'?'transport_failure':'integrity_failure';}
  try{this.telemetry?.recordOperationalOutcome('PERSONAL_EVIDENCE_TRUTH_MAINTENANCE','withdrawal_reevaluate',outcome);}catch{/* losing a signal is acceptable */}
 }
 private async materializeHimBrainContext(execution:IntelligenceExecution,effects:readonly IntelligenceEffectState[],context:BackgroundIntelligenceExecutionContext):Promise<'MATERIALIZED'|'QUARANTINED'|'FAILED'>{
  const persisted=effects.find(effect=>effect.effect_key==='HIM_BRAIN_CONTEXT_MATERIALIZATION');
  if(persisted){
   // A CLAIMED Brain row is unrepresentable under the migration-0061 result
   // domain and is already caught by the global fail-closed rule above; this
   // branch is defence in depth, never a normal path.
   if(persisted.state!=='COMPLETED')return'QUARANTINED';
   return recoverHimBrainContextResult(persisted,execution.source_turn_id).status==='INDETERMINATE'?'QUARANTINED':'MATERIALIZED';
  }
  let result:DurableHimBrainContextResult;
  try{result=await this.enrichment.readHimBrainContextMaterialization(context,execution.id);}catch{return'FAILED';}
  let status:HimBrainContextCommandStatus;
  try{status=await this.ledger.completeHimBrainContextMaterialization(execution.id,result,execution.attempt_count);}catch{status='NO_OP';}
  if(status==='COMPLETED'||status==='ALREADY_COMPLETED')return'MATERIALIZED';
  if(status==='QUARANTINED')return'QUARANTINED';
  // The managed command is atomic but HTTP transport is not: a lost response may
  // follow a committed transaction. Reconcile from durable state before acting -
  // never blindly replay, never blindly quarantine.
  let reread:readonly IntelligenceEffectState[];try{reread=await this.ledger.effects(execution.id);}catch{return'FAILED';}
  const durable=reread.find(effect=>effect.effect_key==='HIM_BRAIN_CONTEXT_MATERIALIZATION');
  if(!durable)return'FAILED';
  if(durable.state!=='COMPLETED')return'QUARANTINED';
  return recoverHimBrainContextResult(durable,execution.source_turn_id).status==='INDETERMINATE'?'QUARANTINED':'MATERIALIZED';}
 // QAN-AUD-06 post-persistence resume. It rebuilds the exact generation result
 // from durable state ONLY, using the same pure recovery functions the fresh
 // path uses, and never touches a provider, a Hypothesis row or an upstream
 // effect. Any gap in the durable chain is indeterminate and quarantines under
 // the existing stage vocabulary.
 private async resumeGenerationConfidence(execution:IntelligenceExecution,effects:readonly IntelligenceEffectState[],budget:PostResponseProviderBudget):Promise<boolean>{
  const persistedIntent=effects.find(effect=>effect.effect_key==='INTENT_PROVIDER'&&effect.state==='COMPLETED');
  if(!persistedIntent)return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','INTENT_RECOVERY');
  const intent=recoverDurableIntentProviderResult(persistedIntent,execution);
  if(intent.status!=='AUTHORIZED')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','INTENT_RECOVERY');
  budget.recover('INTENT_PROVIDER');
  // A completed persistence with no completed Candidate effect is the same
  // broken generation chain the fresh path already quarantines under
  // HYPOTHESIS_PERSISTENCE_RECOVERY; the label is preserved exactly.
  const persistedCandidate=effects.find(effect=>effect.effect_key==='CANDIDATE_PROVIDER'&&effect.state==='COMPLETED');
  if(!persistedCandidate)return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_PERSISTENCE_RECOVERY');
  const candidate=recoverCandidateProviderResult(persistedCandidate,intent.intent);
  if(candidate.status==='INDETERMINATE')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','CANDIDATE_RECOVERY');
  budget.recover('CANDIDATE_PROVIDER');
  const persistence=recoverHypothesisPersistenceResult(effects.find(effect=>effect.effect_key==='HYPOTHESIS_PERSISTENCE'&&effect.state==='COMPLETED')!,candidate);
  if(persistence.status==='INDETERMINATE')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','HYPOTHESIS_PERSISTENCE_RECOVERY');
  return this.confidenceBatch(execution,effects,persistence.hypothesisIds);}
 // The managed QAN-AUD-06 Confidence stage. There is no application-level
 // per-target loop and no generic claim/completion: the application supplies
 // only the execution identity, and the database freezes the exact target
 // versions, owns the stable evaluation identities, evaluates only unfinished
 // items through the canonical Confidence boundary and completes the typed
 // effect ONLY when every target has a valid result. A durably completed batch
 // is recovered with zero Confidence replay; RETRY_PENDING returns false so the
 // Redis entry stays pending for the existing bounded reclaim path and the
 // execution is NOT finished; QUARANTINED fails closed; and an ambiguous
 // transport outcome is reconciled from durable state - never fabricated from
 // an HTTP result.
 private async confidenceBatch(execution:IntelligenceExecution,effects:readonly IntelligenceEffectState[],hypothesisIds:readonly string[]):Promise<boolean>{
  const persisted=effects.find(effect=>effect.effect_key==='CONFIDENCE_BATCH'&&effect.state==='COMPLETED');
  if(persisted)return this.finishConfidence(execution,persisted,hypothesisIds);
  let status:ConfidenceBatchCommandStatus|undefined;try{status=await this.ledger.executeConfidenceBatch(execution.id,execution.attempt_count);}catch{status=undefined;}
  if(status==='RETRY_PENDING')return false;
  if(status==='QUARANTINED')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','CONFIDENCE_BATCH');
  let reread:readonly IntelligenceEffectState[];try{reread=await this.ledger.effects(execution.id);}catch{return false;}
  const durable=reread.find(effect=>effect.effect_key==='CONFIDENCE_BATCH');
  // No completed Confidence effect safely covers both "nothing committed" and a
  // committed RETRY_PENDING/QUARANTINED item state the managed command resolves
  // on the next attempt, and an impossible persisted CLAIMED row is caught by
  // the global fail-closed rule on redelivery.
  if(!durable||durable.state!=='COMPLETED')return false;
  return this.finishConfidence(execution,durable,hypothesisIds);}
 private async finishConfidence(execution:IntelligenceExecution,effect:IntelligenceEffectState,hypothesisIds:readonly string[]):Promise<boolean>{
  if(recoverConfidenceBatchResult(effect,hypothesisIds).status==='INDETERMINATE')
   return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','CONFIDENCE_BATCH_RECOVERY');
  // Information Gap / Question Integration v1: the idempotent gap sync must
  // succeed BEFORE terminal success. A transport failure returns non-terminal
  // (no ACK) so the existing bounded redelivery recovers the durable typed
  // Confidence result with zero upstream replay - zero Memory, Association,
  // Update, Eligibility, Intent, Candidate, Persistence, HIM or Confidence
  // work - and reruns only the sync; a QUARANTINED sync result fails closed.
  const gapSync=await this.syncInformationGaps(execution);
  if(gapSync==='FAILED')return false;
  if(gapSync==='QUARANTINED')return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT','INFORMATION_GAP_SYNC');
  return this.terminal(execution,'COMPLETED','COMPLETED','DONE');}
 // The migration-0038 sync command owns all source derivation, integrity
 // validation and materialization; the dispatcher only routes its bounded
 // outcomes. Transport/database failures are sanitized to FAILED - success is
 // never fabricated from an HTTP outcome.
 private async syncInformationGaps(execution:IntelligenceExecution):Promise<'SYNCED'|'QUARANTINED'|'FAILED'>{
  try{const result=await this.ledger.syncInformationGaps(execution.id);return result.status==='QUARANTINED'?'QUARANTINED':'SYNCED';}catch{return'FAILED';}}
 // Result-aware completion for a newly executed ASSOCIATION_PROVIDER effect. The
 // provider is invoked at most once; a successful post-authority outcome persists
 // its typed durable result atomically with completion, and any non-success
 // (including a NOT_AUTHORIZED reauthorization) fails closed as indeterminate -
 // no Hypothesis mutation, no provider replay.
 // CTKL-01 C-16: a transport / process interruption of the provider round trip is INTERRUPTED (recovered once by the
 // next delivery); a provider answer that yields no durable result is a deterministic outcome and still quarantines.
 private async completeAssociation(execution:IntelligenceExecution,budget:PostResponseProviderBudget,completed:Set<IntelligenceEffect>,event:RuntimeEventEnvelope,context:BackgroundIntelligenceExecutionContext,snapshot:HypothesisEvidenceAssociationSnapshot,interrupted:RecoverableIntelligenceEffect|undefined):Promise<DurableAssociationResult|'PROVIDER_BUDGET_EXHAUSTED'|'RECOVERY_EXHAUSTED'|'INTERRUPTED'|undefined>{let opened:ProviderEffectOpening;if(interrupted==='ASSOCIATION_PROVIDER')opened=await this.reopenProviderEffect(execution,budget,'ASSOCIATION_PROVIDER');else if(budget.authorize('ASSOCIATION_PROVIDER')==='EXHAUSTED')opened='PROVIDER_BUDGET_EXHAUSTED';else if(!await this.ledger.claim(execution.id,'ASSOCIATION_PROVIDER',execution.attempt_count))opened='LOST';else{budget.spend('ASSOCIATION_PROVIDER');opened='OPEN';}if(opened!=='OPEN')return opened==='LOST'?undefined:opened;let durable;try{durable=toDurableAssociationResult(await this.association.proposeAndAuthorize(event,context,snapshot));}catch(error){if(isRecoverableInterruption(error))return'INTERRUPTED';await this.ledger.finish(execution.id,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_PROVIDER',execution.attempt_count);return undefined;}if(!durable){await this.ledger.finish(execution.id,'QUARANTINED','INDETERMINATE_EFFECT','ASSOCIATION_PROVIDER',execution.attempt_count);return undefined;}if(!await this.ledger.completeAssociation(execution.id,durable,execution.attempt_count))return undefined;completed.add('ASSOCIATION_PROVIDER');return durable;}
 // QIR-005 hard provider-budget exhaustion. Under the valid v1 DAG this is
 // unreachable during a legitimate execution, so it is an integrity/contract
 // violation rather than ordinary optional degradation: ZERO provider transport
 // has happened when this runs, no effect was claimed for the refused work, no
 // intelligence result is fabricated, no stale value is substituted, the cap is
 // never raised dynamically, and the execution fails closed as a TERMINAL
 // quarantine at the dedicated PROVIDER_BUDGET stage.
 // S8A-03 CP2 - the Personal Understanding capture stage (Founder option B; QIR-005 v2).
 //
 // A durably COMPLETED effect is recovered with ZERO provider calls: its typed result already says what was written,
 // and nothing is re-proposed or re-written. Otherwise the read-only preparation runs BEFORE any claim, so a database
 // failure there claims nothing and calls no provider (non-terminal, the bounded redelivery retries it); nothing to
 // propose claims nothing at all. Then the QIR-005 law: authorize -> durable claim -> spend -> at most ONE provider
 // transport. A deterministic provider failure proposes nothing (the effect still completes, NO_UNDERSTANDING_RECORDED;
 // CTKL-01 Task 6 PO-A1: a typed TIMEOUT / UNAVAILABLE is re-thrown by propose, an interruption recovered below), and the ONE
 // atomic 0171 command writes every verified Memory, the backfill index and the typed completion together. A
 // transport failure after the claim leaves the effect CLAIMED. CTKL-01 C-16: the next delivery re-runs its ONE provider
 // request once, through the recovery slot (the atomic command means nothing of the interrupted run was written).
 private async captureUnderstanding(execution:IntelligenceExecution,effects:readonly IntelligenceEffectState[],completed:Set<IntelligenceEffect>,budget:PostResponseProviderBudget,context:BackgroundIntelligenceExecutionContext,content:string,interrupted:RecoverableIntelligenceEffect|undefined,stopped=false):Promise<'DONE'|'FAILED'|'LOST'|'PROVIDER_BUDGET_EXHAUSTED'|'QUARANTINED'|'RECOVERY_EXHAUSTED'|'INTERRUPTED'>{
  if(!this.understanding)return'DONE';
  const durable=effects.find(effect=>effect.effect_key==='UNDERSTANDING_CAPTURE_PROVIDER'&&effect.state==='COMPLETED');
  if(durable){if(!validUnderstandingCaptureResult(durable))return'QUARANTINED';budget.recover('UNDERSTANDING_CAPTURE_PROVIDER');return'DONE';}
  // ISR-01 B-6.1 / B-6.2 (0258): CONSOLIDATION stopped, a capture not yet durable neither claims nor asks.
  if(stopped)return'DONE';
  // ISR-01 Stage 5, Step 3 (0299): this person's messages are learned by the one Reflection, which finds them itself.
  try{if(await this.cognition?.unified?.(context.userId))return'DONE';}catch{return'FAILED';}
  let plan:Awaited<ReturnType<PersonalUnderstandingCaptureService['prepare']>>;try{plan=await this.understanding.prepare(context,content);}catch{return'FAILED';}
  if(!plan)return'DONE';
  let opened:ProviderEffectOpening;if(interrupted==='UNDERSTANDING_CAPTURE_PROVIDER')opened=await this.reopenProviderEffect(execution,budget,'UNDERSTANDING_CAPTURE_PROVIDER');else if(budget.authorize('UNDERSTANDING_CAPTURE_PROVIDER')==='EXHAUSTED')opened='PROVIDER_BUDGET_EXHAUSTED';else if(!await this.ledger.claim(execution.id,'UNDERSTANDING_CAPTURE_PROVIDER',execution.attempt_count))opened='LOST';else{budget.spend('UNDERSTANDING_CAPTURE_PROVIDER');opened='OPEN';}if(opened!=='OPEN')return opened;
  // S8B-03 (E11): capture v4 refuses a person label of a HIGH voice turn that holds a word heard below T_HIGH (words this
  // server never sees); the same command is then completed once more without facts about someone else.
  try{const command=await this.understanding.propose(plan);let answer:'COMPLETED'|'NO_OP';try{answer=await this.ledger.completeUnderstandingCapture(execution.id,command,execution.attempt_count);}catch(error){if(plan.voiceBand!=='HIGH'||!command.items.some(item=>item.subject==='OTHER'))throw error;answer=await this.ledger.completeUnderstandingCapture(execution.id,this.understanding.withoutOtherPeople(command),execution.attempt_count);}if(answer!=='COMPLETED')return'LOST';}catch(error){
   // ISR-01 Stage 2 (P-1, Product Owner 2026-12-18, corrected the same day): a capture TIMEOUT is an ordinary interruption at
   // every attempt, recovered AUTOMATICALLY by the unchanged 0224 / 0230 machinery - no person has to re-drive it. The bound
   // is the existing one: the first request, its one recovery (attempt 2) and the two automatic re-drives (attempts 3 and 4),
   // so at most FOUR requests, each after a non-ACK delivery the consumer retries after POST_RESPONSE_RETRY_POLICY (a fixed
   // 30 s), never an immediate identical retry. A fourth interruption ends the execution durably and visibly (interrupted():
   // QUARANTINED at UNDERSTANDING_CAPTURE_PROVIDER_RECOVERY_EXHAUSTED, the effect still CLAIMED, the exhausted counter).
   // ISR-01 Stage 5 (0291, 1.7): the person confirmed the forget while the message that asked for it was still being read. What
   // was read before the deletion is discarded whole, and the message is read again, once, through the same recovery: that
   // reading begins after the deletion, so the rest of what the message says is not lost with what was forgotten.
   if(plan.forgetHandled===true&&interrupted!=='UNDERSTANDING_CAPTURE_PROVIDER'&&cognitionDiscardNoted()){clearCognitionDiscard();return'INTERRUPTED';}
   return isRecoverableInterruption(error)?'INTERRUPTED':'QUARANTINED';}
  completed.add('UNDERSTANDING_CAPTURE_PROVIDER');return'DONE';}
 private providerBudgetExhausted(execution:IntelligenceExecution):Promise<true>{
  return this.terminal(execution,'QUARANTINED',POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_OUTCOME,POST_RESPONSE_PROVIDER_BUDGET_EXHAUSTED_STAGE);}
 // CTKL-01 C-16 (0224): the fenced opening of a provider effect. Fresh: the QIR-005 law unchanged (authorize -> durable
 // claim -> spend -> ONE transport). Interrupted by an earlier attempt: the bounded recovery (authorizeRecovery -> the
 // durable one-time re-claim -> spendRecovery -> ONE transport), so the extra request is accounted, capped and durable
 // before it can be emitted. RECOVERY_EXHAUSTED: the database says the one recovery was already used.
 // CTKL-01 C-16: the RECOVERY half of opening a provider effect (the fresh half is inline at each effect, QIR-005's
 // central law): the recovery slot is authorized BEFORE the durable re-claim and spent only AFTER it succeeded.
 private async reopenProviderEffect(execution:IntelligenceExecution,budget:PostResponseProviderBudget,effect:PostResponseProviderEffect):Promise<ProviderEffectOpening>{
  if(budget.authorizeRecovery(effect)==='EXHAUSTED')return'PROVIDER_BUDGET_EXHAUSTED';
  const reclaimed=await this.ledger.reclaim(execution.id,effect,execution.attempt_count);
  if(reclaimed==='RECOVERY_EXHAUSTED')return'RECOVERY_EXHAUSTED';
  if(reclaimed!=='RECLAIMED')return'LOST';
  budget.spendRecovery(effect);this.recordRecovery(effect,'reclaimed');return'OPEN';}
 private async reopenPersistence(execution:IntelligenceExecution):Promise<'OPEN'|'LOST'|'RECOVERY_EXHAUSTED'>{
  const reclaimed=await this.ledger.reclaim(execution.id,'HYPOTHESIS_PERSISTENCE',execution.attempt_count);
  if(reclaimed==='RECLAIMED')this.recordRecovery('HYPOTHESIS_PERSISTENCE','reclaimed');
  return reclaimed==='RECLAIMED'?'OPEN':reclaimed==='RECOVERY_EXHAUSTED'?'RECOVERY_EXHAUSTED':'LOST';}
 private async openMemoryWrite(execution:IntelligenceExecution,interrupted:RecoverableIntelligenceEffect|undefined):Promise<'OPEN'|'LOST'|'RECOVERY_EXHAUSTED'|{readonly freshEvidenceId:`memory:${string}`|null}>{
  if(interrupted!=='MEMORY_WRITE')return await this.ledger.claim(execution.id,'MEMORY_WRITE',execution.attempt_count)?'OPEN':'LOST';
  let recovered=await this.ledger.recoverMemoryWrite(execution.id,execution.attempt_count);
  // Task 6 OC (0230): nothing committed and the one recovery used - re-driven automatically, then decided again from the
  // durable outcome (the re-run writer re-checks the person's state at its own commit: nothing forgotten comes back).
  if(recovered.outcome==='RECOVERY_EXHAUSTED'){const redriven=await this.redriveAutomatically(execution,'MEMORY_WRITE');if(redriven==='FENCED')return'LOST';if(redriven==='REDRIVEN')recovered=await this.ledger.recoverMemoryWrite(execution.id,execution.attempt_count);}
  if(recovered.outcome==='COMPLETED'||recovered.outcome==='RECLAIMED')this.recordRecovery('MEMORY_WRITE','reclaimed');
  if(recovered.outcome==='COMPLETED')return{freshEvidenceId:recovered.freshEvidenceId};
  if(recovered.outcome==='RECLAIMED')return'OPEN';
  return recovered.outcome==='RECOVERY_EXHAUSTED'?'RECOVERY_EXHAUSTED':'LOST';}
 // CTKL-01 C-16: a GENUINE interruption after a successful claim (isRecoverableInterruption: the provider timed out or was
 // unavailable, the database round trip was lost; review F1 - a typed deterministic failure quarantines at once instead,
 // with no second request) leaves the effect
 // CLAIMED and the delivery un-acknowledged, so the next delivery of the same execution recovers it once - no new user
 // message is needed. The same interruption DURING that recovery is left the same way (Task 6 OC, 0230): the next delivery
 // re-drives it automatically - unless that delivery would be 0022's last, where nothing is recovered, so it ends durably now.
 private interrupted(execution:IntelligenceExecution,effect:RecoverableIntelligenceEffect,interrupted:RecoverableIntelligenceEffect|undefined):Promise<boolean>{
  return interrupted===effect&&execution.attempt_count+1>=POST_RESPONSE_DELIVERY_CEILING?this.recoveryExhausted(execution,effect):Promise.resolve(false);}
 // Task 6 OC (0230): the automatic re-drive of this delivery's exhausted effect, decided and audited by the database under the
 // fence (one per delivery attempt, never at the ceiling). Counted beside reclaimed / exhausted, content-free.
 private async redriveAutomatically(execution:IntelligenceExecution,effect:RecoverableIntelligenceEffect){
  const outcome=await this.ledger.redriveRecoveryAutomatically(execution.id,effect,execution.attempt_count);
  if(outcome==='REDRIVEN')this.recordRecovery(effect,'redriven');
  return outcome;}
 // Review F3: the terminal is observable (a content-free counter with the effect, beside the durable stage) and recoverable
 // (redrive_post_response_recovery_v1, an audited operator command; since 0230 it is reached only where no automatic re-drive
 // remains: at the delivery ceiling, or for an execution that ended exhausted before 0230).
 private recoveryExhausted(execution:IntelligenceExecution,effect:RecoverableIntelligenceEffect):Promise<true>{
  this.recordRecovery(effect,'exhausted');
  return this.terminal(execution,'QUARANTINED','INDETERMINATE_EFFECT',`${effect}${POST_RESPONSE_RECOVERY_EXHAUSTED_STAGE_SUFFIX}`);}
 private recordRecovery(effect:RecoverableIntelligenceEffect,outcome:'reclaimed'|'exhausted'|'redriven'):void{
  try{this.telemetry?.recordOperationalOutcome('POST_RESPONSE_EFFECT_RECOVERY',effect.toLowerCase(),outcome);}catch{/* losing a signal is acceptable */}}
 private async terminal(execution:IntelligenceExecution,state:'COMPLETED'|'SKIPPED'|'QUARANTINED',outcome:string,stage:string):Promise<true>{
  // ISR-01 WP1.0 (0236): a delivery the write fence refused records the discarded outcome, whatever end it reached - never an
  // integrity quarantine, a completion of which a part was refused, or another skip that would hide the refusal.
  if(cognitionDiscardNoted()){state='SKIPPED';outcome='NOT_ELIGIBLE';stage='COGNITION_KNOWLEDGE_DISCARDED';}await this.ledger.finish(execution.id,state,outcome,stage,execution.attempt_count);return true;}
}
/** CTKL-01 C-16: the one effect an earlier attempt of this execution left CLAIMED, and whether its one recovery was already used (its claim records the attempt it was recovered from). Nothing CLAIMED: undefined. More than one, a managed effect, or a claim not held by an EARLIER attempt: INDETERMINATE. */
function interruptedEffect(effects:readonly IntelligenceEffectState[],owner:number):{readonly effect:RecoverableIntelligenceEffect;readonly exhausted:boolean}|'INDETERMINATE'|undefined{
 const claimed=effects.filter(effect=>effect.state==='CLAIMED');
 if(claimed.length===0)return undefined;
 const only=claimed[0];
 if(claimed.length>1||!(RECOVERABLE_INTELLIGENCE_EFFECTS as readonly string[]).includes(only.effect_key))return'INDETERMINATE';
 // A claim made before 0224 records no attempt; it was made by SOME delivery before this one, so it is at most attempt owner-1 (and the first attempt itself can hold nothing older).
 if((only.claim_attempt??1)>=owner)return'INDETERMINATE';
 return{effect:only.effect_key as RecoverableIntelligenceEffect,exhausted:typeof only.recovered_from_attempt==='number'};}
function validEvidenceReference(value:string|null):value is `memory:${string}`{return typeof value==='string'&&/^memory:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);}
/** S8A-03 CP2: a recoverable UNDERSTANDING_CAPTURE_PROVIDER row is COMPLETED with one of its two typed results (0171 / 0172 / 0173 enforce the payload itself); anything else - CLAIMED included - is indeterminate. The payload is the 0171 shape; since 0172, the same plus updatedMemoryIds (existing Memories restated or ended); since 0173 (Open Understanding), the same plus retiredMemoryIds (Memories forgotten or replaced by a correction), with payload-sanity bounds since 0291 (its result validator v5). Earlier shapes stay valid: a completed row is never rewritten. CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0223): when an operation the provider proposed on an earlier Memory did not apply, the result also carries skippedOperations (a positive integer, content-free) - beside the v3 lists, or as the whole payload of NO_UNDERSTANDING_RECORDED (0223's two validators). */
function validUnderstandingCaptureResult(effect:IntelligenceEffectState):boolean{
 if(effect.state!=='COMPLETED'||effect.result_reference!==null)return false;
 const skipped=(value:unknown):boolean=>Number.isInteger(value)&&(value as number)>=1&&(value as number)<=9999;
 if(effect.result_code==='NO_UNDERSTANDING_RECORDED')return effect.result_payload===null||(typeof effect.result_payload==='object'&&!Array.isArray(effect.result_payload)&&Object.keys(effect.result_payload).join()==='skippedOperations'&&skipped((effect.result_payload as{skippedOperations?:unknown}).skippedOperations));
 if(effect.result_code!=='UNDERSTANDING_RECORDED')return false;
 const payload=effect.result_payload as{memoryIds?:unknown;indexedMemoryIds?:unknown;updatedMemoryIds?:unknown}|null;
 const ids=(value:unknown,max:number):value is string[]=>Array.isArray(value)&&value.length<=max&&value.every(id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(id));
 if(!payload||typeof payload!=='object')return false;const keys=Object.keys(payload).sort().join();
 if(keys==='indexedMemoryIds,memoryIds')return ids(payload.memoryIds,3)&&ids(payload.indexedMemoryIds,4)&&payload.memoryIds.length+payload.indexedMemoryIds.length>0;
 if(keys==='indexedMemoryIds,memoryIds,retiredMemoryIds,skippedOperations,updatedMemoryIds'){const{skippedOperations,...lists}=payload as Record<string,unknown>;return skipped(skippedOperations)&&validUnderstandingCaptureResult({...effect,result_payload:lists});}
 if(keys==='indexedMemoryIds,memoryIds,retiredMemoryIds,updatedMemoryIds'){const p=payload as{memoryIds?:unknown;indexedMemoryIds?:unknown;updatedMemoryIds?:unknown;retiredMemoryIds?:unknown};return ids(p.memoryIds,1024)&&ids(p.indexedMemoryIds,1024)&&ids(p.updatedMemoryIds,1024)&&ids(p.retiredMemoryIds,1024)&&p.memoryIds.length+p.indexedMemoryIds.length+p.updatedMemoryIds.length+p.retiredMemoryIds.length>0;}
 return keys==='indexedMemoryIds,memoryIds,updatedMemoryIds'&&ids(payload.memoryIds,3)&&ids(payload.indexedMemoryIds,4)&&ids(payload.updatedMemoryIds,13)&&payload.memoryIds.length+payload.indexedMemoryIds.length+payload.updatedMemoryIds.length>0;}
