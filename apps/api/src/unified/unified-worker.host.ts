// ISR-01 ARC 2 / Stage 5, Steps 2 and 3; the one path since Stage 6A (0304): hosts REFLECT (reflection/), which forms the knowledge of
// everyone who agreed, the moment of what Luna meant to come back to them about (initiative/, 0309), and finding the words of a matter they asked to forget (forgotten-words.ts), which protects everybody (0301):
// until the words are found, everything they could be in is withheld. It runs in every process but a test one. Several instances may
// host both at once.
import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { ConversationEpisodeRepository } from '../conversation/conversation-episode.repository';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { ConsolidationRepository } from '../interpretation/consolidation/consolidation.repository';
import { loadInterpretationBrainConfig } from '../interpretation/interpretation-provider.config';
import { StewardshipRepository } from '../interpretation/stewardship/stewardship.repository';
import { BACKGROUND_PERMIT_GATE } from '../live-analysis/call-analysis-worker.host';
import type { BackgroundPermitGate } from '../live-analysis/background-permits';
import { loadBrainRole } from '../model-router/brain-provider';
import type { StructuredBrainClient } from '../model-router/structured-brain-client';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { classifyOperationalFailure } from '../observability/operational-failure';
import { TelemetryService } from '../observability/telemetry.service';
import { loadPersonalUnderstandingCaptureBrainConfig } from '../personal-understanding/personal-understanding-capture-provider.config';
import { INITIATIVE_POLICY, initiativeOnce, type InitiativeResult } from '../initiative/initiative.worker';
import { reflectOnce, REFLECTION_POLICY, type ReflectionDeps, type ReflectionResult } from '../reflection/reflection.worker';
import { personCachePurge } from '../cognition/person-cache-purge';
import { forgettingAsked } from './forgetting-asked';
import { findForgottenWords } from './forgotten-words';

/** The silence after which a conversation is reflected on: the policy's five minutes unless configuration names 1 s to 1 day. */
export function reflectionQuietMs(environment: NodeJS.ProcessEnv = process.env): number {
  const value = /^\d{4,8}$/u.test(environment.ISR_REFLECTION_QUIET_MS ?? '') ? Number(environment.ISR_REFLECTION_QUIET_MS) : NaN;
  return value >= 1_000 && value <= 86_400_000 ? value : REFLECTION_POLICY.quietMs;
}

/** The largest answers of these calls (one transaction over a whole stretch) need longer than the channel's five seconds. */
const DATABASE_TIMEOUT_MS = 20_000;

/** R3 WP4-A (0326): how often an operator is told what waits to be learned, and the closed list of its causes. */
const WAITING_SCAN_MS = 5 * 60_000;
export const LEARNING_WAITING_CAUSES = ['NOT_PROCESSED', 'RUNNING_LONG', 'NOT_ANALYSED', 'READY_NOT_TAKEN', 'RETRYING'] as const;
const NOT_LEARNED: Partial<Record<ReflectionResult, string>> = { LEFT_FOR_RETRY: 'left_for_retry', DISCARDED: 'discarded', LOST: 'lost' };

@Injectable()
export class UnifiedWorkerHost implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running: Promise<void> | null = null;
  private initiating: Promise<void> | null = null;
  private forgetting: Promise<void> | null = null;
  private again = false;
  private scanned = 0;
  private scanning: Promise<void> | null = null;
  private unlisten: (() => void) | null = null;
  private reflecting: StructuredBrainClient | undefined;
  private moment: StructuredBrainClient | undefined;
  private naming: { client: StructuredBrainClient; timeoutMs: number; maxOutputTokens: number } | undefined;
  /** Content-free: what the last reflections came to (an operator's proof reads it; nothing in the product does). */
  observe: ((result: ReflectionResult, audit: Readonly<Record<string, number>>) => void) | undefined;
  observeInitiative: ((result: InitiativeResult, why: string | null) => void) | undefined;

  constructor(
    private readonly serviceApi: SupabaseServiceRoleApiService,
    private readonly gate: CognitionGateService,
    private readonly episodes: ConversationEpisodeRepository,
    @Inject(BACKGROUND_PERMIT_GATE) private readonly permits: BackgroundPermitGate,
    private readonly telemetry: TelemetryService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') return;
    this.unlisten = forgettingAsked.listen(() => { void this.forget(); });
    this.timer = setInterval(() => {
      void this.forget();
      this.running ??= this.reflect().finally(() => { this.running = null; });
      this.initiating ??= this.initiate().finally(() => { this.initiating = null; });
      if (Date.now() - this.scanned >= WAITING_SCAN_MS) { this.scanned = Date.now(); this.scanning ??= this.reportWaiting().finally(() => { this.scanning = null; }); }
    }, REFLECTION_POLICY.intervalMs);
    this.timer.unref?.();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.unlisten?.();
    await Promise.all([this.running, this.initiating, this.forgetting, this.scanning]);
  }

  /** Finds the words of every request that waits. A request asked for while this runs is found by the round after it. */
  forget(): Promise<void> {
    this.again = true;
    this.forgetting ??= (async () => {
      while (this.again) {
        this.again = false;
        for (let round = 0; round < REFLECTION_POLICY.perAsk; round += 1) {
          const done = await findForgottenWords({ rpc: (name, body) => this.serviceApi.rpc(name, body), client: () => (this.naming ??= this.composeNaming()), purge: (userId) => { personCachePurge.purgePerson(userId); } });
          if (done === 'NONE' || done === 'FAILED') break;
        }
      }
    })().catch(() => undefined).finally(() => { this.forgetting = null; });
    return this.forgetting;
  }

  /** One ask: a bounded number of reflections, one at a time. Never throws. */
  async reflect(): Promise<void> {
    const policy = { ...REFLECTION_POLICY, quietMs: reflectionQuietMs() };
    for (let taken = 0; taken < policy.perAsk; taken += 1) {
      const result = await reflectOnce(this.deps(), policy);
      if (result === 'NONE' || result === 'NOT_NOW') return;
    }
  }

  /** What waits to be learned longer than it should, by cause: counts and ages for an operator, nobody's name, id or word. Never throws. */
  async reportWaiting(): Promise<void> {
    try {
      const rows = await this.serviceApi.rpc<unknown>('server_learning_waiting_v1', {}, { timeoutMs: DATABASE_TIMEOUT_MS });
      if (!Array.isArray(rows)) throw new Error('LEARNING_WAITING_ANSWER_INVALID');
      const found = new Map((rows as { cause?: unknown; turns?: unknown; oldest_seconds?: unknown }[]).map((row) => [row.cause, row]));
      for (const cause of LEARNING_WAITING_CAUSES) {
        const row = found.get(cause);
        this.telemetry.recordPrivacyOperationState('LEARNING', cause.toLowerCase(), Number(row?.turns ?? 0), Number(row?.oldest_seconds ?? 0));
      }
      this.telemetry.recordOperationalOutcome('LEARNING', 'operations_scan', 'success');
    } catch (error) {
      this.telemetry.recordOperationalOutcome('LEARNING', 'operations_scan', classifyOperationalFailure(error) === 'TRANSPORT' ? 'transport_failure' : 'integrity_failure');
    }
  }

  /** Stage 6B: what Luna meant to come back to somebody about, when its moment has come. One at a time. Never throws. */
  async initiate(): Promise<void> {
    for (let taken = 0; taken < INITIATIVE_POLICY.perAsk; taken += 1) {
      const result = await initiativeOnce({
        rpc: (name, body) => this.serviceApi.rpc(name, body, { timeoutMs: DATABASE_TIMEOUT_MS }), gate: this.gate, permits: this.permits,
        client: () => (this.moment ??= createStructuredBrain('INITIATIVE', { ...loadBrainRole(process.env, 'INITIATIVE'), timeoutMs: INITIATIVE_POLICY.timeoutMs, maxOutputTokens: INITIATIVE_POLICY.maxOutputTokens },
          'PERSONAL_UNDERSTANDING_CAPTURE', productionAiProviderCallAccounting())),
        observe: (outcome, why) => this.observeInitiative?.(outcome, why),
      });
      if (result === 'NONE' || result === 'NOT_NOW') return;
    }
  }

  private deps(): ReflectionDeps {
    const config = loadPersonalUnderstandingCaptureBrainConfig(process.env);
    return {
      rpc: (name, body) => this.serviceApi.rpc(name, body, { timeoutMs: DATABASE_TIMEOUT_MS }),
      gate: this.gate,
      permits: this.permits,
      // Lazy: the adapter and its credential are read on the first stretch, never at bootstrap.
      client: () => (this.reflecting ??= createStructuredBrain('PERSONAL_UNDERSTANDING_CAPTURE', config, 'PERSONAL_UNDERSTANDING_CAPTURE', productionAiProviderCallAccounting())),
      topics: {
        store: new ConsolidationRepository(this.serviceApi),
        stewardship: new StewardshipRepository(this.serviceApi),
        endedEpisode: async (userId, sessionId) => {
          const last = (await this.episodes.read(userId, sessionId)).at(-1);
          return last === undefined || last.isOpen ? null : last.episodeId;
        },
        brain: { providerName: config.provider, providerModel: config.model, reasoningEffort: config.reasoningEffort },
      },
      observe: (result, audit) => {
        const outcome = audit.CLAIM_FAILED ? 'claim_failed' : NOT_LEARNED[result];
        if (outcome !== undefined) this.telemetry.recordOperationalOutcome('LEARNING', 'reflect', outcome);
        this.observe?.(result, audit);
      },
    };
  }

  private composeNaming(): { client: StructuredBrainClient; timeoutMs: number; maxOutputTokens: number } {
    const config = loadInterpretationBrainConfig(process.env);
    return { client: createStructuredBrain('INTERPRETATION', config, 'INTERPRETATION', productionAiProviderCallAccounting()), timeoutMs: config.timeoutMs, maxOutputTokens: config.maxOutputTokens };
  }
}
