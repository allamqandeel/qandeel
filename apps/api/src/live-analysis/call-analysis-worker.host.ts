import { Inject, Injectable, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { CallAttentionRepository } from '../live-attention/call-attention.repository';
import { LIVE_CALL_ATTENTION, signallingAttentionSettlement } from '../live-attention/live-attention.provider';
import type { LiveCallAttention } from '../voice/call-turn/live-call-attention.port';
import { LiveCallReplyService } from '../conversation/live-call-reply.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { ConversationSemanticEstablishmentService } from '../live-focus/conversation-semantic-establishment.service';
import { LiveCallAnalysisSignal } from '../voice/call-turn/live-call-analysis.signal';
import { TelemetryService } from '../observability/telemetry.service';
import { POST_RESPONSE_REDIS_CONSUMER, type PostResponseRedisConsumer } from '../post-response-intelligence/post-response-intelligence.types';
import type { BackgroundPermitGate } from './background-permits';
import { CallAnalysisRepository } from './call-analysis.repository';
import { CallAnalysisWorker, callAnalysisStart, type CallAnalysisObservation } from './call-analysis.worker';

/** S8B-05 CP3: the shared background permits of this process (A1 §3). */
export const BACKGROUND_PERMIT_GATE = Symbol('BACKGROUND_PERMIT_GATE');

/** CTKL-01 T6-B R3: the claim bound (callAnalysisClaimBoundMs), derived by ConversationModule from the layers' configured timeouts. */
export const CALL_ANALYSIS_CLAIM_BOUND_MS = Symbol('CALL_ANALYSIS_CLAIM_BOUND_MS');

/**
 * CTKL-01 T6-B (frontier wake, B1): a live analysis item that settled for good is announced on the post-response lane-done
 * channel, so every instance's consumer re-checks that person's deliveries waiting on their semantic frontier at once
 * instead of at its next readiness backoff step. In-process wiring of the existing publisher; best effort only - a lost or
 * refused publication (no Redis, not connected) changes nothing: the backoff remains the fallback. The payload is the
 * person's opaque id only, as for every other lane-done announcement.
 */
export function laneDoneFrontierWake(redis?: Pick<PostResponseRedisConsumer, 'publishLaneDone'> | null): ((userId: string) => void) | undefined {
  const publish = redis?.publishLaneDone?.bind(redis);
  if (!publish) return undefined;
  return (userId) => {
    try {
      void publish(userId).catch(() => undefined);
    } catch {
      // Refused before any publication: the consumer's backoff applies.
    }
  };
}

/**
 * CTKL-01 T6-B (B4 observability): the worker's settlements, counted by the queue state they left (PARKED among them), and
 * the claims whose heartbeat stopped (LOST, or at its bound). Content-free: a domain, an operation and a state - never a
 * person, session, turn, word or failure text.
 */
export function callAnalysisTelemetry(telemetry?: Pick<TelemetryService, 'recordOperationalOutcome'> | null): ((observation: CallAnalysisObservation) => void) | undefined {
  if (!telemetry) return undefined;
  return (observation) => {
    if (observation.kind === 'SETTLED' && observation.queueState !== null) {
      telemetry.recordOperationalOutcome('CALL_ANALYSIS', 'settle', observation.queueState.toLowerCase());
    } else if (observation.kind === 'HEARTBEAT') {
      telemetry.recordOperationalOutcome('CALL_ANALYSIS', 'claim_heartbeat', observation.outcome.toLowerCase());
    } else if (observation.kind === 'RECOVERY_WAKE') {
      // CTKL-01 T6-B R3: one count per recovery signal that woke parked items (never the sessions or how many).
      telemetry.recordOperationalOutcome('CALL_ANALYSIS', 'recovery_wake', 'woken');
    }
  };
}

/** The worker runs in every API instance except a test process, and can be switched off by configuration. */
export function callAnalysisWorkerEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  return environment.NODE_ENV !== 'test' && environment.LIVE_CALL_ANALYSIS_WORKER !== 'off';
}

/**
 * S8B-05 CP3: hosts the Durable Ordered Analysis Worker for the module's lifetime and registers it into VoiceModule's
 * LiveCallAnalysisSignal, so the live call's kicks reach it without a database call on the voice path. Several instances
 * may host it at once; migration 0191's claim keeps one active worker per session.
 */
@Injectable()
export class CallAnalysisWorkerHost implements OnModuleInit, OnModuleDestroy {
  private worker: CallAnalysisWorker | null = null;

  constructor(
    private readonly serviceApi: SupabaseServiceRoleApiService,
    private readonly semantic: ConversationSemanticEstablishmentService,
    @Inject(BACKGROUND_PERMIT_GATE) private readonly permits: BackgroundPermitGate,
    private readonly reply: LiveCallReplyService,
    private readonly signal: LiveCallAnalysisSignal,
    @Inject(CALL_ANALYSIS_CLAIM_BOUND_MS) private readonly claimBoundMs: number,
    // INTEL-LIVE-01 CP1: present only while the provisional attention lane is ON; its halves are then settled here.
    @Optional() @Inject(LIVE_CALL_ATTENTION) private readonly attention?: LiveCallAttention | null,
    // CTKL-01 T6-B: the post-response lane-done publisher (frontier wake) and the content-free counters (B4).
    @Optional() @Inject(POST_RESPONSE_REDIS_CONSUMER) private readonly laneDone?: PostResponseRedisConsumer | null,
    @Optional() private readonly telemetry?: TelemetryService | null,
  ) {}

  onModuleInit(): void {
    if (!callAnalysisWorkerEnabled()) return;
    this.worker = new CallAnalysisWorker({
      store: new CallAnalysisRepository(this.serviceApi),
      semantic: this.semantic,
      permits: this.permits,
      safety: this.reply,
      start: callAnalysisStart(),
      maxClaimHoldMs: this.claimBoundMs,
      attentionSettlement: this.attention ? signallingAttentionSettlement(new CallAttentionRepository(this.serviceApi), this.attention) : undefined,
      frontierSettled: laneDoneFrontierWake(this.laneDone),
      observe: callAnalysisTelemetry(this.telemetry),
    });
    this.signal.bind(this.worker);
    this.worker.start();
  }

  async onModuleDestroy(): Promise<void> {
    this.signal.bind(null);
    await this.worker?.stop();
    this.worker = null;
  }
}
