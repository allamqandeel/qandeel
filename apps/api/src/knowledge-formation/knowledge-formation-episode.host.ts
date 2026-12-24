// ISR-01 ARC 2 / Stage 4, Step 2: hosts the episode-level formation pass for the module's lifetime.
//
// INERT BY DEFAULT, as the consolidation worker's host is: it runs only where it is switched ON
// (`ISR_FORMATION_EPISODE_WORKER=on`), never in a test process. Even switched on it does nothing for a person whose
// READING_FORMATION is not ACTIVE: the database's claim offers nothing for them. Several instances may host it at once:
// 0288's claim (a unique watermark row, a lease, an attempt fence) gives a stretch to one of them.
import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { loadPersonalUnderstandingCaptureBrainConfig } from '../personal-understanding/personal-understanding-capture-provider.config';
import { BrainKnowledgeEpisodeProvider, formOneEpisode, KNOWLEDGE_FORMATION_EPISODE_POLICY, type EpisodeFormationDeps } from './knowledge-formation-episode';

export function formationEpisodeWorkerEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  return environment.NODE_ENV !== 'test' && environment.ISR_FORMATION_EPISODE_WORKER === 'on';
}

/**
 * The episode silence this host waits. The policy's five minutes unless configuration names another whole number of
 * milliseconds the database's claim accepts (one minute to one day); anything else is ignored, never guessed at.
 */
export function formationEpisodeQuietMs(environment: NodeJS.ProcessEnv = process.env): number {
  const value = /^\d{5,8}$/u.test(environment.ISR_FORMATION_EPISODE_QUIET_MS ?? '') ? Number(environment.ISR_FORMATION_EPISODE_QUIET_MS) : NaN;
  return value >= 60_000 && value <= 86_400_000 ? value : KNOWLEDGE_FORMATION_EPISODE_POLICY.quietMs;
}

/** How many new Memories make a stretch due while the conversation goes on (workload). The policy's, unless configuration names 1-1000. */
export function formationEpisodeAccumulated(environment: NodeJS.ProcessEnv = process.env): number {
  const value = /^\d{1,4}$/u.test(environment.ISR_FORMATION_EPISODE_ACCUMULATED ?? '') ? Number(environment.ISR_FORMATION_EPISODE_ACCUMULATED) : NaN;
  return value >= 1 && value <= 1_000 ? value : KNOWLEDGE_FORMATION_EPISODE_POLICY.accumulated;
}

@Injectable()
export class KnowledgeFormationEpisodeHost implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running: Promise<void> | null = null;
  private provider: BrainKnowledgeEpisodeProvider | undefined;

  constructor(private readonly serviceApi: SupabaseServiceRoleApiService, private readonly gate: CognitionGateService) {}

  onModuleInit(): void {
    if (!formationEpisodeWorkerEnabled()) return;
    this.timer = setInterval(() => { this.running ??= this.ask().finally(() => { this.running = null; }); }, KNOWLEDGE_FORMATION_EPISODE_POLICY.intervalMs);
    this.timer.unref?.();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }

  /** One ask: a bounded number of stretches, one at a time. Never throws. */
  async ask(): Promise<void> {
    const deps: EpisodeFormationDeps = {
      rpc: (name, body) => this.serviceApi.rpc(name, body),
      permitted: async (userId) => (await this.gate.begin(userId)).permitted,
      usable: (userId, kind, ids) => this.gate.usable(userId, kind, ids),
      // Lazy: the adapter and its credential are read on the first stretch read, never at bootstrap.
      read: (material) => (this.provider ??= this.compose()).read(material),
    };
    const policy = { ...KNOWLEDGE_FORMATION_EPISODE_POLICY, quietMs: formationEpisodeQuietMs(), accumulated: formationEpisodeAccumulated() };
    for (let taken = 0; taken < policy.perAsk; taken += 1) {
      if (await formOneEpisode(deps, policy) === 'NONE') return;
    }
  }

  private compose(): BrainKnowledgeEpisodeProvider {
    const config = loadPersonalUnderstandingCaptureBrainConfig(process.env);
    return new BrainKnowledgeEpisodeProvider(config, createStructuredBrain('PERSONAL_UNDERSTANDING_CAPTURE', config, 'PERSONAL_UNDERSTANDING_CAPTURE', productionAiProviderCallAccounting()));
  }
}
