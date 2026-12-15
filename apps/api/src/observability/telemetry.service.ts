import { Injectable } from '@nestjs/common';
import { metrics,SpanStatusCode,trace,type Attributes,type Span,type Tracer } from '@opentelemetry/api';
import { CorrelationService } from './correlation.service';
import{RUNTIME_ROUTING_MAX_COMPLEXITY_SCORE,RUNTIME_ROUTING_MIN_COMPLEXITY_SCORE,RUNTIME_ROUTING_POLICY_VERSION,isLegalCurrentRoutePair,isRuntimeRoutingPath,type RuntimeRoutingDecision}from'../intelligence-runtime/fast-deep-routing-contract';
import{POST_RESPONSE_PROVIDER_BUDGET_DECISION_KEYS,POST_RESPONSE_PROVIDER_BUDGET_POLICY_VERSION,POST_RESPONSE_PROVIDER_EFFECT_KEYS}from'../post-response-intelligence/post-response-provider-budget';
import{AI_EMBEDDING_FEATURE_FAMILIES,AI_FEATURE_FAMILIES,AI_GATEWAY_MEASURABLE_OPERATIONS,AI_PROVIDERS,AI_USAGE_KINDS,AI_USAGE_SOURCES,AI_VOICE_COMPLETE_USAGE_KINDS,AI_VOICE_FEATURE_FAMILIES,AI_VOICE_PROVIDER_OPERATIONS,type NormalizedAiUsage,type NormalizedAiVoiceUsage}from'../ai-usage/ai-usage.types';

type Usage={inputTokens:number;outputTokens:number};
type Instrument={add?:(value:number,attributes?:Attributes)=>void;record?:(value:number,attributes?:Attributes)=>void};

// QIR-003: the finite label registries for the bounded foreground intelligence
// source-outcome metric. Anything outside these exact sets is DROPPED rather
// than emitted, so cardinality is bounded by construction and no user content,
// memory/hypothesis content, identifier, token, exception text, database
// error identity, or vendor/model identity can ever become a label.
const FOREGROUND_INTELLIGENCE_SOURCES:ReadonlySet<string>=new Set(['MEMORY','HYPOTHESIS']);
const FOREGROUND_INTELLIGENCE_SOURCE_OUTCOMES:ReadonlySet<string>=new Set(['AVAILABLE','LEGITIMATE_EMPTY','OPTIONAL_AVAILABILITY_FAILURE','FOREGROUND_BUDGET_EXPIRY','HARD_FAILURE']);
const FOREGROUND_INTELLIGENCE_POLICY_VERSION='1';

// QIR-004: the finite label registries for the integrated context budget
// metrics. Anything outside these exact sets is DROPPED rather than emitted, so
// cardinality is bounded by construction and no user content, Memory content,
// Hypothesis text, Recommendation data, Human Intelligence value, identifier,
// exception text, provider/model identity, raw JSON or free-text source name
// can ever become a label. Numeric byte counts are metric VALUES only.
const CONTEXT_BUDGET_SOURCES:ReadonlySet<string>=new Set(['HISTORY','MEMORY','HUMAN_INTELLIGENCE','HYPOTHESIS_RECOMMENDATION','QUESTION']);
const CONTEXT_BUDGET_OUTCOMES:ReadonlySet<string>=new Set(['NOT_PRESENT','INCLUDED_FULL','PARTIALLY_RETAINED','OMITTED_BUDGET']);
const CONTEXT_BUDGET_COMPONENTS:ReadonlySet<string>=new Set(['MANDATORY_CORE','HISTORY','MEMORY','HUMAN_INTELLIGENCE','HYPOTHESIS_RECOMMENDATION','QUESTION','FINAL_TOTAL']);
const CONTEXT_BUDGET_MEASUREMENTS:ReadonlySet<string>=new Set(['OFFERED','RETAINED','FINAL']);
// QIR-004 Fix 01: the finite LEGAL SOURCE/OUTCOME RELATION.
//
// The two flat registries above bound the label VOCABULARY; this relation
// bounds which COMBINATIONS can exist at all. Validating source and outcome
// independently would let an impossible cross-product be emitted and thereby
// canonize a state QIR-004 v1 cannot produce.
//
// History and Memory are prefix-retainable, so PARTIALLY_RETAINED is legal for
// them. Human Intelligence, the Hypothesis+Recommendation package, and the
// QIR-006 Question package are ATOMIC - the whole source or none of it - so
// PARTIALLY_RETAINED is IMPOSSIBLE for them and is DROPPED rather than
// emitted. Exactly 17 legal pairs exist per processing path (4 + 4 + 3 + 3 + 3).
const CONTEXT_BUDGET_LEGAL_SOURCE_OUTCOMES:ReadonlyMap<string,ReadonlySet<string>>=new Map([
 ['HISTORY',new Set(['NOT_PRESENT','INCLUDED_FULL','PARTIALLY_RETAINED','OMITTED_BUDGET'])],
 ['MEMORY',new Set(['NOT_PRESENT','INCLUDED_FULL','PARTIALLY_RETAINED','OMITTED_BUDGET'])],
 ['HUMAN_INTELLIGENCE',new Set(['NOT_PRESENT','INCLUDED_FULL','OMITTED_BUDGET'])],
 ['HYPOTHESIS_RECOMMENDATION',new Set(['NOT_PRESENT','INCLUDED_FULL','OMITTED_BUDGET'])],
 ['QUESTION',new Set(['NOT_PRESENT','INCLUDED_FULL','OMITTED_BUDGET'])],
]);
const CONTEXT_BUDGET_POLICY_VERSION='1';

// QIR-006: the finite label registries for the bounded foreground formal
// Question selection metric. Anything outside these exact sets is DROPPED
// rather than emitted, so cardinality is bounded by construction and no gap
// id, hypothesis id, confidence id, missing-information code, question
// objective, user content, database error string, or provider/model identity
// can ever become a label.
const QUESTION_FOREGROUND_OUTCOMES:ReadonlySet<string>=new Set(['SELECTED','LEGITIMATE_EMPTY','OPTIONAL_AVAILABILITY_FAILURE','FOREGROUND_BUDGET_EXPIRY','HARD_FAILURE']);
const QUESTION_FOREGROUND_EMPTY_REASONS:ReadonlySet<string>=new Set(['NO_ELIGIBLE_GAP','OUTSTANDING_OPEN_QUESTION']);
const QUESTION_FOREGROUND_POLICY_VERSION='1';

// PROD-OPS-01: the finite LEGAL relation for background operational outcomes -
// domain -> operation -> outcome. A background pass that catches a failure and
// retries later must still be VISIBLE; these are the only combinations that can
// exist. Anything outside the relation is DROPPED rather than emitted, so no
// user, session, turn, deletion, export, hypothesis or evaluation identifier,
// exception text, SQL error, SQLSTATE, URL or body can ever become a label.
// Connected Worlds BLOCKED is `blocked_expected`, a legitimate answer and not an
// operational failure; a cancelled or not-yet-due request is `superseded_expected`.
const OPERATION_FAILURES=['transport_failure','integrity_failure'] as const;
const OPERATIONAL_OUTCOMES:ReadonlyMap<string,ReadonlyMap<string,ReadonlySet<string>>>=new Map([
 // CTKL-01 T6-B (B4): the live call analysis worker - each settlement by the queue state it left (PARKED among them) and each
 // claim heartbeat that stopped (lost, or at its bound). Never a person, session, turn, word or failure text.
 ['CALL_ANALYSIS',new Map([['settle',new Set(['pending','claimed','retry_wait','parked','complete','abandoned_integrity'])],['claim_heartbeat',new Set(['lost','bound_reached'])],['recovery_wake',new Set(['woken'])],['claim',new Set(['budget_deferred'])]])],
 // S6-07 (CP4): the export bundle and its per-photo file route (QAN-BL-PRIV-04). A bundle that is not READY is not_ready; a
 // file whose photos moved since the manifest is superseded_expected; a store with no object for a live key is
 // integrity_failure. Never a person, photo, file name, size or count.
 ['PRIVACY_EXPORT',new Map([['prepare',new Set(['success',...OPERATION_FAILURES])],['stuck_scan',new Set(['success',...OPERATION_FAILURES])],['bundle',new Set(['success','not_ready',...OPERATION_FAILURES])],['bundle_file',new Set(['success','superseded_expected',...OPERATION_FAILURES])]])],
 // ACCT-DEL-01: a RETRY the database itself put under a backoff (contention) is `retry_expected`, not a failure.
 ['ACCOUNT_DELETION',new Map([['claim',new Set(['success',...OPERATION_FAILURES])],['erase',new Set(['success','blocked_expected','superseded_expected','retry_expected',...OPERATION_FAILURES])],['provider_remove',new Set(['success','provider_unavailable'])],['complete',new Set(['success',...OPERATION_FAILURES])],['stuck_scan',new Set(['success',...OPERATION_FAILURES])]])],
 // ACCT-DEL-01 (P-3): the account erasure's recovery and visibility pass - the re-arm and its aggregate scan.
 ['ACCOUNT_ERASURE',new Map([['rearm',new Set(['success',...OPERATION_FAILURES])],['operations_scan',new Set(['success',...OPERATION_FAILURES])]])],
 ['UNDERSTANDING_CONFIDENCE',new Map([['confidence_reevaluate',new Set(['success','retry_pending'])]])],
 // INTEL-TM-01 (CC-4): the fail-soft withdrawal housekeeping step of the post-response dispatcher. Outcome classes only.
 ['PERSONAL_EVIDENCE_TRUTH_MAINTENANCE',new Map([['withdrawal_reevaluate',new Set(['success',...OPERATION_FAILURES])]])],
 // CTKL-01 C-16 (0224, review F3): the bounded recovery of an interrupted post-response effect, one operation per
 // recoverable effect key. reclaimed: this delivery took the effect over once; exhausted: the one recovery was itself
 // interrupted and the execution ended at <EFFECT>_RECOVERY_EXHAUSTED (re-drivable by the operator command); redriven (0230):
 // the current owner re-drove its exhausted effect automatically and recovers it once more. Outcome classes only - never an execution, person, turn, payload or error.
 ['POST_RESPONSE_EFFECT_RECOVERY',new Map(['memory_write','intent_provider','candidate_provider','association_provider','hypothesis_persistence','understanding_capture_provider']
  .map((op):[string,ReadonlySet<string>]=>[op,new Set(['reclaimed','exhausted','redriven'])]))],
 // AI-COST-01: the accounting ledger's own health scan (migration 0135 operations summary).
 ['AI_USAGE_ACCOUNTING',new Map([['operations_scan',new Set(['success',...OPERATION_FAILURES])]])],
 // A3-02: the platform dispatcher (migration 0137). Finite outcome classes only - never a user, item, device, token,
 // sentence or provider body. Accepted is the provider's acceptance, never delivery (I-08N-01 D41, D56).
 // S6-06 (CP2): the Introduction photo erasure worker (migration 0162) - sweep, erase (DELETE proven by HEAD, or deferred
 // and never dropped) and the listing reconciliation. Outcome classes only - never a key, handle, World, person or byte count.
 // S8B-02 (CP2): the same worker also erases voice keys from the one queue (0183) and lists each voice prefix
 // (voice_reconcile). The photo operations and outcomes are unchanged.
 ['INTRODUCTION_MEDIA_ERASURE',new Map([['sweep',new Set(['success',...OPERATION_FAILURES])],['erase',new Set(['success','deferred',...OPERATION_FAILURES])],['reconcile',new Set(['success',...OPERATION_FAILURES])],['voice_reconcile',new Set(['success',...OPERATION_FAILURES])]])],
 // S8B-02 (CP2): the owner's voice media routes (upload, read, delete, export_file) - a refusal the database decided
 // (gate, consent, not readable, not theirs, a range out of bounds) is refused_expected - and the retention and recovery
 // workers. Never a person, recording, key, file name, size, transcript or byte.
 ['VOICE_MEDIA',new Map(['upload','read','delete','export_file'].map((op):[string,ReadonlySet<string>]=>[op,new Set(['success','refused_expected',...OPERATION_FAILURES])]))],
 ['VOICE_RETENTION',new Map([['sweep',new Set(['success',...OPERATION_FAILURES])],['recover',new Set(['success',...OPERATION_FAILURES])]])],
 // S8B-03 (CP1): the Voice Note transcription worker (0186) - claim, one attempt, the provider deletion and its sweeper,
 // and the ledger settle. A refusal the database decided (gate, consent, a duration it cannot prove, a cancelled note) is
 // refused_expected; a transient provider answer the database will retry is retry_expected; a deferred store read is
 // deferred. The two brain classes count a capture operation withheld from a voice turn (E6) and a spoken Memory command
 // not heard clearly enough to act on (E8). Never a person, recording, job, key, transcript, word or band.
 ['VOICE_TRANSCRIPTION',new Map(['claim','attempt','provider_delete','sweep','ledger'].map((op):[string,ReadonlySet<string>]=>[op,new Set(['success','refused_expected','retry_expected','deferred',...OPERATION_FAILURES])]))],
 ['VOICE_CAPTURE_OPERATION_WITHHELD',new Map([['capture',new Set(['withheld'])]])],
 ['VOICE_MEMORY_COMMAND_NOT_HEARD',new Map([['memory_command',new Set(['not_heard'])]])],
 // S8B-04 (CP1): a voice-note reply's speech channel - separated (a reply whose markers could not be separated with
 // certainty is malformed and fails its turn; an opener past the parser is leak) and recorded (best effort) - and Listen:
 // the four owner commands and the sweeper. A refusal the database decided (gate, consent, not theirs, not a voice-note
 // reply, a second listen) is refused_expected; a full queue or an open breaker is overloaded; a repeat answered from
 // the store is replayed. Never a person, turn, listen, segment, word, hint, expression or byte.
 // CTKL-01 (§5, 2026-12-05): a conversational provider attempt that failed - by kind, and whether the ONE bounded retry
 // was taken - and a model refusal released as the answer. Never a person, turn, prompt, word, status text or header.
 ['MODEL_PROVIDER_ATTEMPT',new Map([['fail',new Set(['transient_retried','transient_final','first_token_retried','first_token_final','permanent','timeout','interrupted','refusal','unknown'])],['answer',new Set(['refusal_released'])]])],
 ['VOICE_REPLY_CHANNEL',new Map([['separate',new Set(['success','malformed','leak'])],['record',new Set(['success',...OPERATION_FAILURES])]])],
 // RECOVERY-01 Task 9: the reply intent channel (a prepared action, standing preferences) - separated by its one parser, and
 // recorded after the reply. Never a person, turn, kind, value or word.
 ['REPLY_INTENTS',new Map([['separate',new Set(['success','malformed','leak','rejected'])],['record',new Set(['success',...OPERATION_FAILURES])]])],
 ['VOICE_LISTEN',new Map([...['start','synthesis','audio','cancel'].map((op):[string,ReadonlySet<string>]=>[op,new Set(['success','replayed','in_progress','refused_expected','overloaded','provider_failure',...OPERATION_FAILURES])]),['sweep',new Set(['success',...OPERATION_FAILURES])]])],
 // S8B-05 (CP1): the live call (0189) - its commands, its lease, its connection's endings and the call sweep. A fenced
 // connection, a protocol violation and an overload are the connection's own outcomes. Never a person, call, epoch, word or byte.
 ['VOICE_LIVE_CALL',new Map([...['begin','activate','resume','suspend','end','lease','truth','upgrade'].map((op):[string,ReadonlySet<string>]=>[op,new Set(['success','refused_expected','overloaded',...OPERATION_FAILURES])]),['connection',new Set(['fenced','violation','overloaded',...OPERATION_FAILURES])],['sweep',new Set(['success',...OPERATION_FAILURES])],
   // RECOVERY-01 Task 9.1 (WP-E): the clock marks (S8B-07 CP1-A) emitted under this domain and were dropped - a mark's slot
   // write and an echo the server could not use. Never a mark, instant, call or byte.
   // RECOVERY-01 Task 9.1 (R-5): a CONNECTING call whose connection was lost is held for its resume, not suspended.
   ['suspend',new Set(['success','refused_expected','overloaded','connecting_held',...OPERATION_FAILURES])],
   ['clock_slot',new Set(['success','skipped_busy','transport_failure'])],['clock_echo',new Set(['noclock','dropped_unknown','dropped_expired','dropped_order'])]])],
 // RECOVERY-01 Task 9.1 (WP-E): the call's turn engine and its reply (S8B-05 CP2 / CP3) emitted these and every one was
 // dropped, so a call's speech failures were invisible. The relation is exactly what the code emits: a commit, a
 // recognition, a barge-in, a reply's synthesis and its bounded retries (QAN-BL-VOICE-10), its authority settlement, the
 // QANDEEL track and the spoken failure line. Never a person, call, turn, word, segment, duration or provider text.
 ['VOICE_LIVE_CALL_TURN',new Map([['open',new Set(['not_configured'])],['attention',new Set(['integrity_failure'])],
   // Task 11 (reply #12): `held_words` = words heard during a hold that the endpointer never took for speech, decided.
   ['commit',new Set(['success','no_speech','held_words','held_safety_unsettled','held_at_close','refused_expected',...OPERATION_FAILURES])],
   ['recognition',new Set(['refused_expected','provider_failure','transport_failure'])],
   // ISR-01 G2 Closure §5: the recognizer's in-connection recovery, as outcome codes only (never audio or a transcript).
   ['recognition_recovery',new Set(['started','attempt','recovered','exhausted','late_event_ignored'])],['echo',new Set(['excluded'])],['resume',new Set(['inherited_safety_settled'])],
   ['drain',new Set(['success','incomplete','safety_unsettled'])],['barge_in',new Set(['success','refused_expected','transport_failure'])],
   ['synthesis',new Set(['success','refused_expected','overloaded','aborted','provider_failure','transport_failure'])],
   ['synthesis_retry',new Set(['scheduled','admission_wait','recovered','exhausted'])],
   // RECOVERY-01 Task 10 (QRE-02, silent replies): the provider failure's closed class, and why a reply ended unheard.
   ['synthesis_failure',new Set(['overloaded','unavailable','network','unauthorized','rejected','first_byte_timeout','timeout','interrupted','empty','malformed','too_large','cancelled','credentials'])],
   // Task 10 (reversible interruption): an onset over a reply held it; it was resumed (no turn / no speech) or confirmed.
   ['false_numeric',new Set(['resumed','reply_continued','kept_turn'])],
   // RECOVERY-01 Task 11 (final call reliability): `resumed_no_words` = a sound ended and the recognizer gave no word for it.
   ['interruption',new Set(['provisional','resumed_no_turn','resumed_no_speech','resumed_no_words','resumed_false_numeric','confirmed_turn','confirmed_text','confirmed_closing','confirmed_cannot_resume'])],
   // Task 11: whether a reply's audio left the server at least at the pace it plays (`continuous`) or fell behind it (`starved`).
   ['downlink',new Set(['continuous','starved'])],
   ['reply_unheard',new Set(['person_continued','next_turn_before_audio','next_turn_before_heard','barge_in_no_turn','withheld_person_speaking'])],
   ['finish',new Set(['unavailable'])],['close',new Set(['unavailable','safety_unsettled','transport_failure'])],['qandeel_track',new Set(['integrity_failure'])],
   ['failure_line',new Set(['played','played_after_speech','none','not_applicable','person_speaking'])]])],
 // RECOVERY-01 Task 9.1 (WP-E): the voice note's live reply (S8B-04 CP2) - the same gap. Never a person, reply, segment or word.
 ['VOICE_LIVE_REPLY',new Map([['open',new Set(['success','refused_expected','transport_failure'])],['status',new Set(['transport_failure'])],
   // RECOVERY-01 Task 11 (0234): `archived` = a permanent voice message's reply served from its archive.
   ['stream',new Set(['success','replayed','archived','aborted','transport_failure'])],['cancel',new Set(['success','transport_failure'])],
   ['synthesis',new Set(['success','refused_expected','overloaded','listener_gone','provider_failure','transport_failure'])]])],
 // RECOVERY-01 Task 9.1 (R-1): the live voice note's transcript (S8B-03 CP1) emitted under this domain and every signal was
 // dropped. Its opening, cancel, an unusable chunk, the finish (success or the unusable reason, lower-cased) and a close
 // the store could not record. Never a person, note, word, chunk or duration.
 ['VOICE_LIVE_NOTE',new Map([['open',new Set(['success','refused_expected','provider_failure','transport_failure'])],['cancel',new Set(['success'])],['append',new Set(['unusable'])],
   ['finish',new Set(['success','not_found','gap','too_long','recognizer_failed','missing_chunks','no_speech','low_band','duration_mismatch','finalize_timeout'])],['close',new Set(['transport_failure'])]])],
 // S6-07 (CP2): the forward dispatcher (migration 0166). A forward is success; a proposal another act moved first is
 // superseded_expected; one the core or its seam did not clear, or with no single conclusion, is blocked_expected; a held
 // pair is retry_expected; a held integrity refusal is integrity_failure. Never a person, proposal, view or count.
 ['INTRODUCTIONS_FORWARD',new Map([['dispatch',new Set(['success','superseded_expected','blocked_expected','retry_expected',...OPERATION_FAILURES])],['reconcile',new Set(['success',...OPERATION_FAILURES])]])],
 // S8B-07 CP1-B (INFRA-07, contract §0.2, §18): the Replay pool's media worker and the independent Replay watchdog. A job
 // that failed closed by the database's or the worker's decision is failed_closed; a file that reached its cap or lost
 // its source is expired; a lease another claim holds is lease_lost; a key the store has not yet proven gone is
 // deferred. TRANSIENT_ERASURE_LATE is emitted on every cycle while a recorded violation is outstanding. Never a person,
 // call, version, artifact, key, plan, digest, byte count or duration as a label.
 // Step 3 (the Replay Media Service, on the Replay pool only): a request, a status, a release, a per-request read, and
 // how each response ended (complete, or the termination class of contract §15 / §19). Never a person, artifact or byte.
 ['REPLAY_MEDIA',new Map([['job',new Set(['success','failed_closed','expired','lease_lost',...OPERATION_FAILURES])],['reap',new Set(['success','deferred',...OPERATION_FAILURES])],['sweep',new Set(['success',...OPERATION_FAILURES])],['heartbeat',new Set(['success',...OPERATION_FAILURES])],
   ['request',new Set(['success','refused_expected','busy','live_call_active','command_reused',...OPERATION_FAILURES])],
   ['status',new Set(['success','refused_expected',...OPERATION_FAILURES])],['release',new Set(['success','refused_expected',...OPERATION_FAILURES])],
   ['read',new Set(['success','refused_expected',...OPERATION_FAILURES])],
   ['stream',new Set(['complete','source_end','recheck','lifetime','idle','client_gone','store_failed'])]])],
 ['REPLAY_WATCHDOG',new Map([['sweep',new Set(['success',...OPERATION_FAILURES])],['backstop',new Set(['success','deferred',...OPERATION_FAILURES])],['health',new Set(['success',...OPERATION_FAILURES])],['heartbeat',new Set(['success',...OPERATION_FAILURES])]])],
 ['TRANSIENT_ERASURE_LATE',new Map([['erasure',new Set(['late'])]])],
 ['PUSH_DELIVERY',new Map([
  ['plan',new Set(['success',...OPERATION_FAILURES])],
  ['claim',new Set(['success',...OPERATION_FAILURES])],
  ['decide',new Set(['suppressed','expired','deferred','lease_lost',...OPERATION_FAILURES])],
  ...['dispatch_fcm','dispatch_apns'].map((op):[string,ReadonlySet<string>]=>[op,new Set(['accepted','token_invalid','rejected','retry_scheduled','exhausted','provider_not_configured','lease_lost',...OPERATION_FAILURES])]),
 ])],
]);
// The bounded class of a retry_pending outcome, attached to it and to nothing else.
const OPERATIONAL_FAILURE_CLASSES:ReadonlySet<string>=new Set(['TRANSPORT','INTEGRITY']);
// PROD-OPS-01 aggregate privacy / export state, from the service-role-only
// summary of migration 0132: domain -> state -> whether an oldest age exists.
// Counts and ages are metric VALUES, never labels.
const PRIVACY_OPERATION_STATES:ReadonlyMap<string,ReadonlyMap<string,boolean>>=new Map([
 ['PRIVACY_EXPORT',new Map([['preparing',false],['retrying',false],['stuck_preparing',true],['failed_total',false],['failed_recent',false]])],
 ['ACCOUNT_DELETION',new Map([['stuck_due',true],['stuck_provider_pending',true]])],
 // ACCT-DEL-01 (migration 0164): BLOCKED by residue class, the two backoffs, photo files not yet proven gone (with the
 // oldest), and the uncovered classes. Counts only; a person, a request or a class of a person is never a label.
 ['ACCOUNT_ERASURE',new Map([['blocked_shared_standard',false],['blocked_public',false],['blocked_replay',false],['blocked_unregistered',false],
  ['blocked_unclassified',false],['retrying',false],['integrity_holding',false],['media_pending',true],['uncovered_classes',false]])],
]);
// S8B-07 CP1-B (contract §18.2 / §18.3): the Replay watchdog's content-free health gauges. Ages in milliseconds and
// counts are VALUES; the only label is the closed metric name. An absent heartbeat is not emitted, so its absence is
// the dead-man input of the managed alert (configured at HOSTED-DEPLOY-01).
const REPLAY_HEALTH_METRICS:ReadonlySet<string>=new Set(['oldest_pending_age_ms','pending_over_60s','pool_heartbeat_age_ms','watchdog_heartbeat_age_ms','erasures_due','erasures_late']);
const PRIVACY_EXPORT_FAILURE_CLASSES:ReadonlySet<string>=new Set(['TRANSIENT_DATABASE','CONSTRAINT_OR_INTEGRITY','RESOURCE_OR_CAPACITY','INTERNAL_OTHER']);
const OPERATIONS_POLICY_VERSION='1';
// AI-COST-01: the finite label registries of provider-call accounting. The DB ledger (migration 0135) is the
// accounting authority; these are observability only. Provider, feature family, outcome, completeness and usage kind
// are closed registries - never a user, session, turn or call id, a model string, a price, a payload or an error.
// Token quantities are metric VALUES, never labels.
const AI_USAGE_PROVIDERS:ReadonlySet<string>=new Set(AI_PROVIDERS);
// CTKL-01 (0214): the embedding family is a settled provider call like any other; its label is admitted beside the text ones.
const AI_USAGE_FEATURE_FAMILIES:ReadonlySet<string>=new Set([...AI_FEATURE_FAMILIES,...AI_EMBEDDING_FEATURE_FAMILIES]);
const AI_USAGE_KIND_LABELS:ReadonlySet<string>=new Set(AI_USAGE_KINDS);
const AI_USAGE_OUTCOMES:ReadonlySet<string>=new Set(['SUCCEEDED','FAILED','CANCELLED_BEFORE_PROVIDER']);
const AI_USAGE_ACCOUNTING_OUTCOMES:ReadonlyMap<string,ReadonlySet<string>>=new Map([['begin',new Set(['success','failure','unattributed'])],['settle',new Set(['success','failure'])]]);
// The aggregate accounting state from migration 0135's service-role summary: state -> whether an oldest age exists.
const AI_USAGE_OPERATION_STATES:ReadonlyMap<string,boolean>=new Map([['pending',false],['stale_pending',true],['settled_24h',false],['failed_24h',false],['cancelled_24h',false],['usage_unknown_24h',false],['rated_24h',false],['unpriced_24h',false]]);
const AI_USAGE_POLICY_VERSION='1';
// S8B-02 CP1 (D-2): the voice registries. A voice settlement always carries its usage source, so a GATEWAY_MEASURED
// quantity is never merged into, or presented as, a provider-reported one.
const AI_VOICE_OPERATIONS:ReadonlyMap<string,ReadonlySet<string>>=new Map(Object.entries(AI_VOICE_PROVIDER_OPERATIONS).map(([provider,operations])=>[provider,new Set<string>(operations)]));
const AI_VOICE_FAMILY_LABELS:ReadonlySet<string>=new Set(AI_VOICE_FEATURE_FAMILIES);
const AI_USAGE_SOURCE_LABELS:ReadonlySet<string>=new Set(AI_USAGE_SOURCES);
const AI_GATEWAY_MEASURABLE:ReadonlySet<string>=new Set(AI_GATEWAY_MEASURABLE_OPERATIONS);

@Injectable()
export class TelemetryService{
 private readonly postResponseDispatchOperations:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.post_response_dispatch.operations'),{});
 // CTKL-01 AEA Addendum A-5 / A-7: how long a delivery waited before it could start, by why it waited and how the wait ended. Low-cardinality labels only - never an id or content.
 private readonly postResponseReadinessWaits:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createHistogram('qandeel.post_response.readiness_wait',{unit:'ms'}),{});
 private readonly routingDecisions:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.routing.decisions'),{});
 private readonly foregroundIntelligenceSourceOutcomes:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.foreground.intelligence.source'),{});
 private readonly contextBudgetSourceDecisions:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.context_budget.source_decisions'),{});
 private readonly questionForegroundSelections:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.question.foreground_selection'),{});
 private readonly contextBudgetBytes:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createHistogram('qandeel.context_budget.bytes',{unit:'By'}),{});
 private readonly postResponseProviderBudgetDecisions:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.post_response.provider_budget'),{});
 private readonly operationalOutcomes:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.operations.outcomes'),{});
 private readonly privacyOperationStateCounts:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createGauge('qandeel.operations.privacy.state_count'),{});
 private readonly privacyOperationOldestAges:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createGauge('qandeel.operations.privacy.oldest_age',{unit:'s'}),{});
 private readonly replayHealth:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createGauge('qandeel.replay.health'),{});
 private readonly privacyExportRecentFailures:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createGauge('qandeel.operations.privacy_export.recent_failures'),{});
 private readonly aiUsageAccounting:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.ai_usage.accounting'),{});
 private readonly aiUsageProviderCalls:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.ai_usage.provider_calls'),{});
 private readonly aiUsageTokens:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.ai_usage.tokens',{unit:'{token}'}),{});
 private readonly aiUsageAudioInput:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createCounter('qandeel.ai_usage.audio_input',{unit:'ms'}),{});
 private readonly aiUsageOperationStateCounts:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createGauge('qandeel.ai_usage.operations.state_count'),{});
 private readonly aiUsageOperationOldestAges:Instrument=this.safe<Instrument>(()=>metrics.getMeter('qandeel-api').createGauge('qandeel.ai_usage.operations.oldest_age',{unit:'s'}),{});
 private readonly tracer:Tracer;private readonly engineDuration:Instrument;private readonly providerDuration:Instrument;private readonly providerCalls:Instrument;private readonly providerErrors:Instrument;private readonly inputTokens:Instrument;private readonly outputTokens:Instrument;private readonly turnOutcomes:Instrument;private readonly publisherOperations:Instrument;private readonly hypothesisContextOutcomes:Instrument;private readonly hypothesisEligibilityOutcomes:Instrument;private readonly hypothesisIntentExtractionOutcomes:Instrument;private readonly hypothesisGenerationRequestAssemblyOutcomes:Instrument;private readonly controlledHypothesisGenerationOutcomes:Instrument;private readonly postGenerationConfidenceOutcomes:Instrument;
 constructor(private readonly correlation:CorrelationService){
  this.tracer=this.safe(()=>trace.getTracer('qandeel-api'),{startActiveSpan:(_name:string,_options:unknown,callback:(span:Span)=>unknown)=>callback(this.noopSpan())}as unknown as Tracer);
  const meter=this.safe(()=>metrics.getMeter('qandeel-api'),undefined);
  this.engineDuration=this.safe<Instrument|undefined>(()=>meter?.createHistogram('qandeel.engine.duration',{unit:'ms'}),undefined)??{};this.providerDuration=this.safe<Instrument|undefined>(()=>meter?.createHistogram('qandeel.provider.duration',{unit:'ms'}),undefined)??{};
  this.providerCalls=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.provider.calls'),undefined)??{};this.providerErrors=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.provider.errors'),undefined)??{};this.inputTokens=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.provider.input_tokens'),undefined)??{};this.outputTokens=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.provider.output_tokens'),undefined)??{};this.turnOutcomes=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.turn.outcomes'),undefined)??{};this.publisherOperations=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.runtime_event_publisher.operations'),undefined)??{};this.hypothesisContextOutcomes=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.hypothesis_context.outcomes'),undefined)??{};this.hypothesisEligibilityOutcomes=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.hypothesis_generation_eligibility.outcomes'),undefined)??{};this.hypothesisIntentExtractionOutcomes=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.hypothesis_intent_extraction.outcomes'),undefined)??{};this.hypothesisGenerationRequestAssemblyOutcomes=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.hypothesis_generation_request_assembly.outcomes'),undefined)??{};this.controlledHypothesisGenerationOutcomes=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.controlled_hypothesis_generation.outcomes'),undefined)??{};this.postGenerationConfidenceOutcomes=this.safe<Instrument|undefined>(()=>meter?.createCounter('qandeel.post_generation_confidence.outcomes'),undefined)??{};
 }
 withEngine<T>(engine:string,path:string|undefined,work:()=>Promise<T>|T):Promise<T>{return this.scoped(()=>this.correlation.withEngine(()=>this.span('qandeel.engine',{engine,processing_path:path},work)),work);}
 withProvider<T>(provider:string,model:string,path:string,timeout:number,work:()=>Promise<T>,usage?:(value:T)=>Usage|undefined):Promise<T>{return this.scoped(()=>this.correlation.withProvider(()=>this.providerSpan(provider,model,path,timeout,work,usage)),work);}
 recordTurnOutcome(outcome:string,path?:string):void{this.safeVoid(()=>this.turnOutcomes.add?.(1,{outcome,...(path?{processing_path:path}:{})}));}
 // QIR-002 routing decision. Four FINITE dimensions only - 2 paths x 5 reasons
 // x 1 policy version x 8 score values - so cardinality is bounded by
 // construction. No user content, normalized text, free text, identifier,
 // vendor/model name or unbounded count may ever become a label here: anything
 // that is not an exact legal current pair, the exact policy version, and an
 // integer score inside the bounded range is DROPPED rather than emitted. The
 // whole call is fail-soft and can never alter routing or the turn outcome.
 recordRoutingDecision(decision:RuntimeRoutingDecision):void{this.safeVoid(()=>{
  if(decision?.policyVersion!==RUNTIME_ROUTING_POLICY_VERSION)return;
  if(!isLegalCurrentRoutePair(decision.path,decision.reason))return;
  const score=decision.complexityScore;
  if(!Number.isInteger(score)||score<RUNTIME_ROUTING_MIN_COMPLEXITY_SCORE||score>RUNTIME_ROUTING_MAX_COMPLEXITY_SCORE)return;
  this.routingDecisions.add?.(1,{processing_path:decision.path,routing_reason:decision.reason,policy_version:String(RUNTIME_ROUTING_POLICY_VERSION),complexity_score:String(score)});
 });}
 // QIR-003 bounded foreground intelligence source outcome. Four FINITE
 // dimensions only - 2 sources x 5 outcomes x 2 paths x 1 policy version - so
 // cardinality is bounded by construction: any value outside the exact frozen
 // registries is DROPPED rather than emitted. The whole call is fail-soft and
 // can never alter a gather outcome or the turn.
 recordForegroundIntelligenceSource(source:'MEMORY'|'HYPOTHESIS',outcome:string,path:string):void{this.safeVoid(()=>{
  if(!FOREGROUND_INTELLIGENCE_SOURCES.has(source))return;
  if(!FOREGROUND_INTELLIGENCE_SOURCE_OUTCOMES.has(outcome))return;
  if(!isRuntimeRoutingPath(path))return;
  this.foregroundIntelligenceSourceOutcomes.add?.(1,{source,outcome,processing_path:path,policy_version:FOREGROUND_INTELLIGENCE_POLICY_VERSION});
 });}
 // QIR-004 integrated context budget source decision. Four FINITE dimensions
 // only, and validation is TOTAL over the source/outcome PAIR - 14 legal pairs
 // x 2 paths x 1 policy version - so cardinality is bounded by construction and
 // no impossible combination can ever be emitted. An unknown source, an unknown
 // outcome, an illegal source/outcome pair, or an unrecognized processing path
 // is DROPPED rather than emitted. The whole call is fail-soft and can never
 // alter a budget decision, the assembled request, or the turn.
 recordContextBudgetSourceDecision(source:string,outcome:string,path:string):void{this.safeVoid(()=>{
  if(!CONTEXT_BUDGET_SOURCES.has(source))return;
  if(!CONTEXT_BUDGET_OUTCOMES.has(outcome))return;
  if(!CONTEXT_BUDGET_LEGAL_SOURCE_OUTCOMES.get(source)?.has(outcome))return;
  if(!isRuntimeRoutingPath(path))return;
  this.contextBudgetSourceDecisions.add?.(1,{source,outcome,processing_path:path,policy_version:CONTEXT_BUDGET_POLICY_VERSION});
 });}
 // QIR-004 integrated context budget byte measurement. The numeric byte count
 // is the histogram VALUE and is never encoded as a label; the four label
 // dimensions are finite - 6 components x 3 measurements x 2 paths x 1 policy
 // version. A non-finite, negative or non-integer measurement is DROPPED.
 recordContextBudgetBytes(component:string,measurement:string,path:string,bytes:number):void{this.safeVoid(()=>{
  if(!CONTEXT_BUDGET_COMPONENTS.has(component))return;
  if(!CONTEXT_BUDGET_MEASUREMENTS.has(measurement))return;
  if(!isRuntimeRoutingPath(path))return;
  if(!Number.isSafeInteger(bytes)||bytes<0)return;
  this.contextBudgetBytes.record?.(bytes,{component,measurement,processing_path:path,policy_version:CONTEXT_BUDGET_POLICY_VERSION});
 });}
 // QIR-006 bounded foreground formal Question selection outcome. At most four
 // FINITE dimensions - 5 outcomes x 2 paths x 1 policy version, plus a bounded
 // empty reason attached ONLY to the LEGITIMATE_EMPTY outcome - so cardinality
 // is bounded by construction: any value outside the exact frozen registries
 // is DROPPED rather than emitted, and an empty reason supplied with any other
 // outcome drops the whole emission as an impossible combination. The whole
 // call is fail-soft and can never alter a selection outcome or the turn.
 recordQuestionForegroundSelection(outcome:string,path:string,emptyReason?:string):void{this.safeVoid(()=>{
  if(!QUESTION_FOREGROUND_OUTCOMES.has(outcome))return;
  if(!isRuntimeRoutingPath(path))return;
  if(emptyReason!==undefined&&(outcome!=='LEGITIMATE_EMPTY'||!QUESTION_FOREGROUND_EMPTY_REASONS.has(emptyReason)))return;
  if(outcome==='LEGITIMATE_EMPTY'&&emptyReason===undefined)return;
  this.questionForegroundSelections.add?.(1,{outcome,processing_path:path,policy_version:QUESTION_FOREGROUND_POLICY_VERSION,...(emptyReason!==undefined?{empty_reason:emptyReason}:{})});
 });}
 // QIR-005 post-response provider-budget decision. Four FINITE dimensions only
 // - 3 provider-backed effects x 3 decisions x 2 paths x 1 policy version - and
 // the effect and decision registries are the SAME frozen QIR-005 registries the
 // production gate uses, so a fourth provider-backed effect or an invented
 // decision cannot be emitted even by accident. No execution id, session id,
 // turn id, user id, Evidence/Hypothesis id, effect result payload, user text,
 // error text, provider/vendor/model name, token or secret can ever become a
 // label here, and no numeric slot count is encoded as one. AUTHORIZED is
 // emitted only after a slot was actually spent by a successful durable claim;
 // EXHAUSTED is emitted before any provider transport. The whole call is
 // fail-soft and can never alter a budget decision, a claim, or the execution.
 recordPostResponseProviderBudget(effect:string,decision:string,path:string|null):void{this.safeVoid(()=>{
  if(!POST_RESPONSE_PROVIDER_EFFECT_KEYS.has(effect))return;
  if(!POST_RESPONSE_PROVIDER_BUDGET_DECISION_KEYS.has(decision))return;
  if(typeof path!=='string'||!isRuntimeRoutingPath(path))return;
  this.postResponseProviderBudgetDecisions.add?.(1,{effect,decision,processing_path:path,policy_version:POST_RESPONSE_PROVIDER_BUDGET_POLICY_VERSION});
 });}
 // PROD-OPS-01 background operational outcome. At most four FINITE dimensions -
 // the legal domain/operation/outcome relation above, one policy version, and a
 // bounded failure class attached ONLY to retry_pending (and required there).
 // Anything else is DROPPED. The whole call is fail-soft: it never throws and
 // never alters a deletion, an export or an Understanding answer.
 recordOperationalOutcome(domain:string,operation:string,outcome:string,failureClass?:string):void{this.safeVoid(()=>{
  if(!OPERATIONAL_OUTCOMES.get(domain)?.get(operation)?.has(outcome))return;
  if(outcome==='retry_pending'?failureClass===undefined||!OPERATIONAL_FAILURE_CLASSES.has(failureClass):failureClass!==undefined)return;
  this.operationalOutcomes.add?.(1,{domain,operation,outcome,policy_version:OPERATIONS_POLICY_VERSION,...(failureClass!==undefined?{failure_class:failureClass}:{})});
 });}
 // PROD-OPS-01 aggregate privacy / export state. The count (and, for a stuck
 // state, the oldest age in whole seconds) are gauge VALUES; the labels are the
 // legal domain/state pair and the policy version. An illegal pair, a negative,
 // fractional or unsafe number, or an age offered for a state without one is
 // DROPPED. Fail-soft.
 // S8B-07 CP1-B: one Replay health gauge; an unknown metric or a negative, fractional or unsafe value is DROPPED.
 recordReplayHealth(metric:string,value:number):void{this.safeVoid(()=>{
  if(!REPLAY_HEALTH_METRICS.has(metric)||!Number.isSafeInteger(value)||value<0)return;
  this.replayHealth.record?.(value,{metric,policy_version:OPERATIONS_POLICY_VERSION});
 });}
 recordPrivacyOperationState(domain:string,state:string,count:number,oldestAgeSeconds?:number):void{this.safeVoid(()=>{
  const hasAge=PRIVACY_OPERATION_STATES.get(domain)?.get(state);
  if(hasAge===undefined||!Number.isSafeInteger(count)||count<0)return;
  if(hasAge?!Number.isSafeInteger(oldestAgeSeconds)||(oldestAgeSeconds as number)<0:oldestAgeSeconds!==undefined)return;
  const labels={domain,state,policy_version:OPERATIONS_POLICY_VERSION};
  this.privacyOperationStateCounts.record?.(count,labels);
  if(hasAge)this.privacyOperationOldestAges.record?.(oldestAgeSeconds as number,labels);
 });}
 // PROD-OPS-01 recent export preparation failures by the closed class migration
 // 0132 records. The count is the VALUE; the class is one of four. Fail-soft.
 recordPrivacyExportRecentFailures(failureClass:string,count:number):void{this.safeVoid(()=>{
  if(!PRIVACY_EXPORT_FAILURE_CLASSES.has(failureClass)||!Number.isSafeInteger(count)||count<0)return;
  this.privacyExportRecentFailures.record?.(count,{failure_class:failureClass,policy_version:OPERATIONS_POLICY_VERSION});
 });}
 // AI-COST-01 accounting boundary outcome: begin (success | failure | unattributed) and settle (success | failure).
 // A settle failure leaves the call PENDING in the ledger, where the stale summary finds it. Fail-soft.
 recordAiProviderCallAccounting(stage:string,outcome:string):void{this.safeVoid(()=>{
  if(!AI_USAGE_ACCOUNTING_OUTCOMES.get(stage)?.has(outcome))return;
  this.aiUsageAccounting.add?.(1,{stage,outcome,policy_version:AI_USAGE_POLICY_VERSION});
 });}
 // AI-COST-01 one settled provider attempt: a call count by provider / feature / outcome / usage completeness, and the
 // reported quantity of each normalized kind as the VALUE of a token counter. An unreported kind emits nothing - never
 // a zero. Anything outside the registries is DROPPED. Fail-soft.
 recordAiProviderCallSettlement(provider:string,featureFamily:string,outcome:string,usage:NormalizedAiUsage):void{this.safeVoid(()=>{
  if(!AI_USAGE_PROVIDERS.has(provider)||!AI_USAGE_FEATURE_FAMILIES.has(featureFamily)||!AI_USAGE_OUTCOMES.has(outcome))return;
  if(usage?.completeness!=='COMPLETE'&&usage?.completeness!=='INCOMPLETE'&&usage?.completeness!=='ABSENT')return;
  this.aiUsageProviderCalls.add?.(1,{provider,feature_family:featureFamily,outcome,usage_completeness:usage.completeness,policy_version:AI_USAGE_POLICY_VERSION});
  if(usage.completeness==='ABSENT')return;
  for(const[kind,quantity]of Object.entries(usage.quantities)){
   if(!AI_USAGE_KIND_LABELS.has(kind)||!Number.isSafeInteger(quantity)||(quantity as number)<0)continue;
   this.aiUsageTokens.add?.(quantity as number,{provider,feature_family:featureFamily,usage_kind:kind,policy_version:AI_USAGE_POLICY_VERSION});
  }
 });}
 // S8B-02 CP1 (D-2) one settled VOICE provider attempt: the same call count with the usage source as its own label, the
 // token kinds on the token counter and AUDIO_INPUT_MS on its own millisecond counter, each labelled by source. Only a
 // kind of the operation's own partition is emitted, GATEWAY_MEASURED only for a Speechmatics operation; anything else is
 // DROPPED. The text method above is unchanged and never carries a voice family. Fail-soft.
 recordAiVoiceProviderCallSettlement(provider:string,operation:string,featureFamily:string,outcome:string,usageSource:string,usage:NormalizedAiVoiceUsage):void{this.safeVoid(()=>{
  if(!AI_VOICE_OPERATIONS.get(provider)?.has(operation)||!AI_VOICE_FAMILY_LABELS.has(featureFamily)||!AI_USAGE_OUTCOMES.has(outcome))return;
  if(!AI_USAGE_SOURCE_LABELS.has(usageSource)||(usageSource==='GATEWAY_MEASURED'&&!AI_GATEWAY_MEASURABLE.has(operation)))return;
  if(usage?.completeness!=='COMPLETE'&&usage?.completeness!=='INCOMPLETE'&&usage?.completeness!=='ABSENT')return;
  this.aiUsageProviderCalls.add?.(1,{provider,feature_family:featureFamily,outcome,usage_completeness:usage.completeness,usage_source:usageSource,policy_version:AI_USAGE_POLICY_VERSION});
  if(usage.completeness==='ABSENT')return;
  const partition:readonly string[]=AI_VOICE_COMPLETE_USAGE_KINDS[operation as keyof typeof AI_VOICE_COMPLETE_USAGE_KINDS];
  for(const[kind,quantity]of Object.entries(usage.quantities)){
   if(!partition.includes(kind)||!Number.isSafeInteger(quantity)||(quantity as number)<0)continue;
   const labels={provider,feature_family:featureFamily,usage_kind:kind,usage_source:usageSource,policy_version:AI_USAGE_POLICY_VERSION};
   if(kind==='AUDIO_INPUT_MS')this.aiUsageAudioInput.add?.(quantity as number,labels);else this.aiUsageTokens.add?.(quantity as number,labels);
  }
 });}
 // AI-COST-01 aggregate accounting state (migration 0135 summary): the count, and for stale_pending the oldest age in
 // whole seconds, are gauge VALUES. An unknown state, a bad number or an age offered for a state without one is DROPPED.
 recordAiUsageOperationsState(state:string,count:number,oldestAgeSeconds?:number):void{this.safeVoid(()=>{
  const hasAge=AI_USAGE_OPERATION_STATES.get(state);
  if(hasAge===undefined||!Number.isSafeInteger(count)||count<0)return;
  if(hasAge?!Number.isSafeInteger(oldestAgeSeconds)||(oldestAgeSeconds as number)<0:oldestAgeSeconds!==undefined)return;
  const labels={state,policy_version:AI_USAGE_POLICY_VERSION};
  this.aiUsageOperationStateCounts.record?.(count,labels);
  if(hasAge)this.aiUsageOperationOldestAges.record?.(oldestAgeSeconds as number,labels);
 });}
 recordHypothesisContext(outcome:'available'|'consumed'|'empty'|'rejected'|'failed',path:string,contractVersion=1,_candidateCount?:number,_includedCount?:number):void{this.safeVoid(()=>this.hypothesisContextOutcomes.add?.(1,{outcome,processing_path:path,contract_version:String(contractVersion)}));}
 recordHypothesisGenerationEligibility(outcome:'eligible'|'not_eligible'|'ambiguous'|'safety_ineligible'|'no_evidence'|'replay_skipped'|'failed',path?:string):void{this.safeVoid(()=>this.hypothesisEligibilityOutcomes.add?.(1,{outcome,...(path?{processing_path:path}:{}),contract_version:'1'}));}
 recordHypothesisIntentExtraction(outcome:'authorized'|'authority_rejected'|'provider_unavailable'|'provider_timeout'|'invalid_provider_output'|'provider_failed'|'skipped_not_eligible'|'skipped_replay',path?:string):void{this.safeVoid(()=>this.hypothesisIntentExtractionOutcomes.add?.(1,{outcome,...(path?{processing_path:path}:{}),contract_version:'1'}));}
 recordHypothesisGenerationRequestAssembly(outcome:'ready'|'not_ready'|'invariant_rejected',path?:string):void{this.safeVoid(()=>this.hypothesisGenerationRequestAssemblyOutcomes.add?.(1,{outcome,...(path?{processing_path:path}:{}),contract_version:'1'}));}
 recordControlledHypothesisGeneration(outcome:'invoked'|'accepted_nonzero'|'accepted_zero'|'generator_unavailable'|'generator_timeout'|'invalid_generator_output'|'generation_failed',path?:string):void{this.safeVoid(()=>this.controlledHypothesisGenerationOutcomes.add?.(1,{outcome,...(path?{processing_path:path}:{}),contract_version:'1'}));}
 recordPostGenerationConfidence(outcome:'skipped_zero_accepted'|'evaluated_all'|'evaluated_partial'|'evaluated_none',path:string,acceptedCount:number,evaluatedCount:number):void{this.safeVoid(()=>this.postGenerationConfidenceOutcomes.add?.(1,{outcome,processing_path:path,contract_version:'1',accepted_count:acceptedCount,evaluated_count:evaluatedCount}));}
 recordPublisherOperation(operation:'connect'|'claim'|'publish'|'ack'|'retry'|'quarantine'|'rearm'|'close',outcome:'success'|'failure'|'conflict'):void{this.safeVoid(()=>this.publisherOperations.add?.(1,{operation,outcome,transport:'redis_streams'}));}
 recordPostResponseDispatch(operation:'connect'|'read'|'reclaim'|'ack'|'event'|'authority'|'execution'|'effect',outcome:string):void{this.safeVoid(()=>this.postResponseDispatchOperations.add?.(1,{operation,outcome,contract_version:'1'}));}
 recordPostResponseReadinessWait(reason:'predecessor'|'pending'|'not_established',outcome:'ready'|'never',waitedMs:number):void{this.safeVoid(()=>this.postResponseReadinessWaits.record?.(Math.max(0,Math.round(waitedMs)),{reason,outcome,contract_version:'1'}));}
 private async span<T>(name:string,dimensions:Record<string,string|undefined>,work:()=>Promise<T>|T):Promise<T>{const start=this.now();return this.traceOnce(name,this.spanAttributes(dimensions),work,(span,outcome)=>{this.safeVoid(()=>span.setAttribute('qandeel.outcome',outcome));if(outcome==='error')this.safeVoid(()=>span.setStatus({code:SpanStatusCode.ERROR}));this.safeVoid(()=>this.engineDuration.record?.(this.now()-start,this.metricAttributes(dimensions)));});}
 private async providerSpan<T>(provider:string,model:string,path:string,timeout:number,work:()=>Promise<T>,readUsage?:(value:T)=>Usage|undefined):Promise<T>{const dimensions={provider,model,processing_path:path},start=this.now();this.safeVoid(()=>this.providerCalls.add?.(1,dimensions));try{return await this.traceOnce('qandeel.provider',this.spanAttributes({...dimensions,timeout:String(timeout)}),work,(span,outcome,value)=>{this.safeVoid(()=>span.setAttribute('qandeel.outcome',outcome));if(outcome==='error'){this.safeVoid(()=>span.setStatus({code:SpanStatusCode.ERROR}));this.safeVoid(()=>this.providerErrors.add?.(1,{...dimensions,outcome:'error'}));}else{const usage=this.safe(()=>readUsage?.(value as T),undefined);if(usage){this.safeVoid(()=>this.inputTokens.add?.(usage.inputTokens,dimensions));this.safeVoid(()=>this.outputTokens.add?.(usage.outputTokens,dimensions));}}});}finally{this.safeVoid(()=>this.providerDuration.record?.(this.now()-start,dimensions));}}
 private async traceOnce<T>(name:string,attributes:Attributes,work:()=>Promise<T>|T,finish:(span:Span,outcome:'success'|'error',value?:T)=>void):Promise<T>{let workPromise:Promise<T>|undefined;const runOnce=()=>workPromise??=Promise.resolve().then(work);try{return await this.tracer.startActiveSpan(name,{attributes},async span=>{try{const value=await runOnce();this.safeVoid(()=>finish(span,'success',value));return value;}catch(error){this.safeVoid(()=>finish(span,'error'));throw error;}finally{this.safeVoid(()=>span.end());}});}catch(error){if(workPromise)return workPromise;return runOnce();}}
 private scoped<T>(telemetryWork:()=>Promise<T>,work:()=>Promise<T>|T):Promise<T>{let workPromise:Promise<T>|undefined;const once=()=>workPromise??=Promise.resolve().then(work);try{const result=telemetryWork();return Promise.resolve(result).catch(error=>workPromise?workPromise:Promise.reject(error));}catch{return once();}}
 private spanAttributes(extra:Record<string,string|undefined>):Attributes{return this.safe(()=>{const current=this.correlation.current(),result:Attributes={};if(current)for(const[key,value]of Object.entries(current))if(value)result[`qandeel.${key}`]=value;for(const[key,value]of Object.entries(extra))if(value!==undefined)result[`qandeel.${key}`]=value;return result;},{});}
 private metricAttributes(values:Record<string,string|undefined>):Attributes{const allowed=new Set(['engine','provider','model','processing_path','outcome']),result:Attributes={};for(const[key,value]of Object.entries(values))if(allowed.has(key)&&value!==undefined)result[key]=value;return result;}
 private now():number{return this.safe(()=>performance.now(),0);}private safe<T>(operation:()=>T,fallback:T):T{try{return operation();}catch{return fallback;}}private safeVoid(operation:()=>void):void{try{operation();}catch{}}
 private noopSpan():Span{return{setAttribute:()=>this.noopSpan(),setStatus:()=>this.noopSpan(),end:()=>undefined}as unknown as Span;}
}
