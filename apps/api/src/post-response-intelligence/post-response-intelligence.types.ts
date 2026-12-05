import type{AuthorizedHypothesisGenerationIntent}from'../hypothesis/hypothesis-generation-intent-authority.types';
import type{AssociationEffectResultCode}from'./durable-association-result';
import type{ConfidenceBatchEffectResultCode}from'./durable-confidence-batch-result';
import type{CandidateProviderEffectResultCode,HypothesisPersistenceEffectResultCode}from'./durable-generation-result';
import type{HypothesisUpdateBatchEffectResultCode}from'./durable-hypothesis-update-batch-result';
import type{HimBrainContextEffectResultCode}from'./durable-him-brain-context-result';
export const INTELLIGENCE_EFFECTS=['MEMORY_WRITE','INTENT_PROVIDER','CANDIDATE_PROVIDER','ASSOCIATION_PROVIDER','HYPOTHESIS_UPDATE_BATCH','HYPOTHESIS_PERSISTENCE','CONFIDENCE_BATCH','HIM_BRAIN_CONTEXT_MATERIALIZATION','UNDERSTANDING_CAPTURE_PROVIDER']as const;
export type IntelligenceEffect=typeof INTELLIGENCE_EFFECTS[number];
/** The managed effects. Each one's work and typed completion happen inside ONE database transaction driven by its specialized command, so the ordinary claim path can never touch any of them: A2.3c HYPOTHESIS_UPDATE_BATCH (migration 0034), QAN-AUD-06 CONFIDENCE_BATCH (migration 0035, which additionally owns the durable per-target item plan), and QHIA-012 HIM_BRAIN_CONTEXT_MATERIALIZATION (migration 0061, which is inserted DIRECTLY as COMPLETED so no CLAIMED Brain Context state exists even transiently). */
export type ManagedIntelligenceEffect='HYPOTHESIS_UPDATE_BATCH'|'CONFIDENCE_BATCH'|'HIM_BRAIN_CONTEXT_MATERIALIZATION';
/** Effects the ordinary claim-then-work pattern may claim. The managed effects are excluded: claiming one outside its one-transaction command would create an unrecoverable CLAIMED state. */
export type ClaimableIntelligenceEffect=Exclude<IntelligenceEffect,ManagedIntelligenceEffect>;
export type MemoryWriteEffectResultCode='NO_FRESH_EVIDENCE'|'FRESH_EVIDENCE_CREATED';
export type IntentProviderEffectResultCode='INTENT_AUTHORIZED'|'INTENT_NOT_AUTHORIZED';
/** S8A-03 CP2 (migration 0171): the typed UNDERSTANDING_CAPTURE_PROVIDER result. It carries identifiers only, never content. */
export type UnderstandingCaptureEffectResultCode='NO_UNDERSTANDING_RECORDED'|'UNDERSTANDING_RECORDED';
export type IntelligenceEffectResultCode=MemoryWriteEffectResultCode|IntentProviderEffectResultCode|UnderstandingCaptureEffectResultCode|AssociationEffectResultCode|CandidateProviderEffectResultCode|HypothesisPersistenceEffectResultCode|HypothesisUpdateBatchEffectResultCode|ConfidenceBatchEffectResultCode|HimBrainContextEffectResultCode;
/** Typed outcome of the managed QHIA-012 Brain Context materialization command. COMPLETED means this call durably wrote the typed result; ALREADY_COMPLETED means a valid first durable result already existed and was NOT overwritten; QUARANTINED means an existing Brain effect row is not a valid typed COMPLETED result; NO_OP is a race/missing/terminal condition that requires a durable reread before deciding. */
export const HIM_BRAIN_CONTEXT_COMMAND_STATUSES=['COMPLETED','ALREADY_COMPLETED','QUARANTINED','NO_OP']as const;
export type HimBrainContextCommandStatus=typeof HIM_BRAIN_CONTEXT_COMMAND_STATUSES[number];
/** Typed outcome of the managed QAN-AUD-06 Confidence-batch command. COMPLETED means the typed effect is durably complete; RETRY_PENDING means at least one item still needs retry and the execution stays RUNNING; QUARANTINED means an irrecoverable item/work mismatch; NO_OP is a race/missing/terminal condition that requires a durable reread before deciding. */
export const CONFIDENCE_BATCH_COMMAND_STATUSES=['COMPLETED','RETRY_PENDING','QUARANTINED','NO_OP']as const;
export type ConfidenceBatchCommandStatus=typeof CONFIDENCE_BATCH_COMMAND_STATUSES[number];
/** Durable post-authority outcome of a completed INTENT_PROVIDER effect. A durable NOT_AUTHORIZED carries no reason because none was persisted. */
export type DurableIntentProviderResult={readonly status:'AUTHORIZED';readonly intent:AuthorizedHypothesisGenerationIntent}|{readonly status:'NOT_AUTHORIZED'};
/** INDETERMINATE covers a legacy null result, a malformed persisted result, mismatched provenance, and any impossible code/payload pairing. It is never NOT_AUTHORIZED. */
export type IntentProviderRecovery=DurableIntentProviderResult|{readonly status:'INDETERMINATE'};
export interface IntelligenceExecution{readonly id:string;readonly event_id:string;readonly user_id:string;readonly session_id:string;readonly source_turn_id:string;readonly event_version:'1.0'|'2.0';readonly processing_path:'FAST'|'DEEP'|null;readonly safety_disposition:'ALLOW'|'GUIDED'|'BLOCK'|null;readonly state:'RUNNING'|'COMPLETED'|'SKIPPED'|'QUARANTINED'|'FAILED';readonly attempt_count:number;}
export interface IntelligenceEffectState{readonly effect_key:IntelligenceEffect;readonly state:'CLAIMED'|'COMPLETED';readonly result_code:IntelligenceEffectResultCode|null;readonly result_reference:string|null;readonly result_payload:unknown;}
export interface RedisRuntimeEventEntry{readonly id:string;readonly envelope:string;}
export const POST_RESPONSE_REDIS_CONSUMER=Symbol('POST_RESPONSE_REDIS_CONSUMER');
// CTKL-01 F-7: `read(count)` (the consumer asks for ONE), `touch` refreshes an owned entry's idle time and `ack` acknowledges, both only while this consumer still owns the entry (false: ownership lost).
export interface PostResponseRedisConsumer{readonly enabled:boolean;connect():Promise<void>;read(count?:number):Promise<readonly RedisRuntimeEventEntry[]>;reclaim():Promise<readonly RedisRuntimeEventEntry[]>;touch(id:string):Promise<boolean>;ack(id:string):Promise<boolean>;close():Promise<void>;}
