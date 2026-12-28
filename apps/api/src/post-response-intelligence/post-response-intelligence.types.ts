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
/** CTKL-01 C-16 (0224, list_post_response_intelligence_effects_v2): a fenced claim also names the attempt holding it (claim_attempt) and, once its one bounded recovery was used, the attempt it was recovered from (recovered_from_attempt; 0 = a claim made before 0224) and the durable recovery disposition. Absent / null: an unfenced claim, a managed effect or a pre-0224 row. */
export interface IntelligenceEffectState{readonly effect_key:IntelligenceEffect;readonly state:'CLAIMED'|'COMPLETED';readonly result_code:IntelligenceEffectResultCode|null;readonly result_reference:string|null;readonly result_payload:unknown;readonly claim_attempt?:number|null;readonly recovered_from_attempt?:number|null;readonly recovery_disposition?:string|null;}
/** CTKL-01 C-16 (0224): the effects an interrupted delivery leaves CLAIMED that the next delivery of the same execution may recover - each at most ONCE. MEMORY_WRITE is recovered from its durable outcome (never replayed blindly); the others are re-claimed. The managed effects never hold a claim across transactions, so a CLAIMED managed row stays an integrity quarantine. */
export const RECOVERABLE_INTELLIGENCE_EFFECTS=['MEMORY_WRITE','UNDERSTANDING_CAPTURE_PROVIDER','ASSOCIATION_PROVIDER','INTENT_PROVIDER','CANDIDATE_PROVIDER','HYPOTHESIS_PERSISTENCE']as const satisfies readonly ClaimableIntelligenceEffect[];
export type RecoverableIntelligenceEffect=typeof RECOVERABLE_INTELLIGENCE_EFFECTS[number];
export type ReclaimableIntelligenceEffect=Exclude<RecoverableIntelligenceEffect,'MEMORY_WRITE'>;
/** reclaim_post_response_intelligence_effect_v1: RECLAIMED (this attempt now holds the effect), RECOVERY_EXHAUSTED (the one recovery was used and the effect was interrupted again), NOT_CLAIMED (nothing to take over), FENCED (this attempt is not the current owner). */
export const EFFECT_RECLAIM_OUTCOMES=['RECLAIMED','RECOVERY_EXHAUSTED','NOT_CLAIMED','FENCED']as const;
export type EffectReclaimOutcome=typeof EFFECT_RECLAIM_OUTCOMES[number];
/** CTKL-01 Task 6 OC outcome 2 (0230): redrive_post_response_recovery_automatically_v1 - the current owner's automatic re-drive of its exhausted effect. REDRIVEN: the used recovery was cleared under the fence and audited (origin AUTOMATIC); this delivery now recovers the effect once through the unchanged 0224 commands. FENCED: not the current owner of a RUNNING execution. DELIVERY_CEILING: 0022's last attempt, where nothing is recovered. NOT_EXHAUSTED: nothing to re-drive (or a committed MEMORY_WRITE, which completes from its durable outcome). */
export const AUTOMATIC_REDRIVE_OUTCOMES=['REDRIVEN','FENCED','DELIVERY_CEILING','NOT_EXHAUSTED']as const;
export type AutomaticRedriveOutcome=typeof AUTOMATIC_REDRIVE_OUTCOMES[number];
/** 0022's attempt cap (attempt_count CHECK 1..5, LEAST(attempt_count + 1, 5)): the fence epoch saturates there, so the delivery at this attempt recovers nothing (0224 W F8) and no automatic re-drive is honoured at it (0230). */
export const POST_RESPONSE_DELIVERY_CEILING=5;
/** recover_post_response_memory_write_v1 (A2): what the durable state says about an interrupted MEMORY_WRITE. COMPLETED: the write had committed and the effect is now completed from the Memory's CURRENT standing (a fresh Evidence reference only when it is still current); RECLAIMED: nothing committed - this attempt holds the effect and runs the writer again. */
// ENDED (review R2-PO1): the standing is CURRENT but the person ended the fact - a recovery never hands it out as fresh.
export const MEMORY_WRITE_RECOVERY_DISPOSITIONS=['NOT_COMMITTED','CURRENT','WITHDRAWN','CORRECTED','LAPSED','NOT_SELF','UNATTRIBUTED','OTHER','ENDED']as const;
export type MemoryWriteRecoveryDisposition=typeof MEMORY_WRITE_RECOVERY_DISPOSITIONS[number];
export type MemoryWriteRecovery=
 |{readonly outcome:'COMPLETED';readonly disposition:Exclude<MemoryWriteRecoveryDisposition,'NOT_COMMITTED'>;readonly freshEvidenceId:`memory:${string}`|null}
 |{readonly outcome:'RECLAIMED'}
 |{readonly outcome:'RECOVERY_EXHAUSTED'|'NOT_CLAIMED'|'FENCED'};
/** The stage suffix of the durable, observable terminal of a recovered effect interrupted again (outcome INDETERMINATE_EFFECT: the 0022 / 0220 outcome domain is not widened). */
export const POST_RESPONSE_RECOVERY_EXHAUSTED_STAGE_SUFFIX='_RECOVERY_EXHAUSTED';
export interface RedisRuntimeEventEntry{readonly id:string;readonly envelope:string;}
/** CTKL-01 AEA (S3 + M3; migration 0220 server_post_response_readiness_v1; Addendum A-7): whether a delivery may start. `frontier` is the source exchange's causal frontier by the 0072 predicate - ESTABLISHED; PENDING (a live call-analysis item exists for the exchange: durable work guaranteed to resolve to ESTABLISHED or NEVER); NOT_ESTABLISHED (nothing durable pending); NEVER (it will never be established); `pendingPredecessorTurnId` is the earliest earlier completed turn of the same user that still counts as pending under A-1..A-3 (null: none). Identifiers only. */
export const POST_RESPONSE_FRONTIER_STATES=['ESTABLISHED','PENDING','NOT_ESTABLISHED','NEVER']as const;
export type PostResponseFrontierState=typeof POST_RESPONSE_FRONTIER_STATES[number];
export interface PostResponseReadiness{readonly frontier:PostResponseFrontierState;readonly pendingPredecessorTurnId:string|null;}
export const POST_RESPONSE_READINESS=Symbol('POST_RESPONSE_READINESS');
/** CTKL-01 AEA Addendum A-4: the consumer dispatches with the frontier FINAL only when readiness answered NEVER (the permanent failure); the value is the ledger stage recorded when the dispatcher's own frontier check still finds it not established (SKIPPED / FRONTIER_NOT_ESTABLISHED). Reaching the NOT_ESTABLISHED wait ceiling is NOT final (Product Owner clarification, 2026-12-05): it asks the FrontierRecoveryPort and keeps waiting. */
export const POST_RESPONSE_FRONTIER_FINAL_STAGES=['FRONTIER_NEVER']as const;
export type PostResponseFrontierFinal=typeof POST_RESPONSE_FRONTIER_FINAL_STAGES[number];
export interface PostResponseDispatchOptions{readonly frontierFinal?:PostResponseFrontierFinal;}
/** CTKL-01 AEA (Product Owner clarification, 2026-12-05): a NOT_ESTABLISHED frontier is a recoverable typed establishment failure and must be recovered even if the person never sends another message. When a NOT_ESTABLISHED wait reaches POST_RESPONSE_FRONTIER_WAIT_CEILING_MS the consumer asks this port, once per ceiling crossing, and keeps waiting (no SKIPPED, no attempt). The real recovery is specified separately; until then the default answers UNAVAILABLE. Identifiers only. */
export const POST_RESPONSE_FRONTIER_RECOVERY=Symbol('POST_RESPONSE_FRONTIER_RECOVERY');
export type FrontierRecoveryOutcome='RECOVERY_SCHEDULED'|'NOTHING_TO_RECOVER'|'UNAVAILABLE';
export interface FrontierRecoverySubject{readonly userId:string;readonly sessionId:string;readonly turnId:string;}
export interface FrontierRecoveryPort{recover(subject:FrontierRecoverySubject):Promise<FrontierRecoveryOutcome>;}
/** The shipped default: no recovery exists yet - UNAVAILABLE, and the wait continues. */
export class UnavailableFrontierRecovery implements FrontierRecoveryPort{async recover():Promise<FrontierRecoveryOutcome>{return'UNAVAILABLE';}}
/** 0220 adds this code to the 0022 outcome CHECK. */
export const POST_RESPONSE_FRONTIER_NOT_ESTABLISHED_OUTCOME='FRONTIER_NOT_ESTABLISHED';
export interface PostResponseReadinessPort{readiness(userId:string,sessionId:string,sourceTurnId:string):Promise<PostResponseReadiness>;}
export const POST_RESPONSE_REDIS_CONSUMER=Symbol('POST_RESPONSE_REDIS_CONSUMER');
// CTKL-01 F-7: `read(count)` (the consumer asks for ONE), `touch` refreshes an owned entry's idle time and `ack` acknowledges, both only while this consumer still owns the entry (false: ownership lost).
export interface PostResponseRedisConsumer{readonly enabled:boolean;connect():Promise<void>;read(count?:number):Promise<readonly RedisRuntimeEventEntry[]>;reclaim():Promise<readonly RedisRuntimeEventEntry[]>;touch(id:string):Promise<boolean>;ack(id:string):Promise<boolean>;close():Promise<void>;/** CTKL-01 AEA (defect 1): the F-7 fenced refresh of several entries in ONE round trip; one owner check per id, in order. Optional: without it every entry is touched alone. */touchMany?(ids:readonly string[]):Promise<readonly boolean[]>;/** CTKL-01 AEA (defect 2): announces, after a successful owner ACK of a terminal dispatch, that a delivery of this user (an opaque UUID) finished, so every instance re-checks that user's waiting entries at once. Optional. */publishLaneDone?(userId:string):Promise<void>;/** CTKL-01 AEA (defect 2): who is told when ANY instance announced a finished delivery of a user; undefined stops it. The subscription lives and dies with the connection. Optional. */publishPersonEnded?(userId:string):Promise<void>;setPersonEndedHandler?(handler:((userId:string)=>void)|undefined):void;setLaneDoneHandler?(handler:((userId:string)=>void)|undefined):void;}
