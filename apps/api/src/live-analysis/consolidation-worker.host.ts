// ISR-01 Stage 2 (WP2.2 / WP2.3, package D) - hosts the scoped consolidation worker for the module's lifetime.
//
// Hosted beside the call analysis worker (`call-analysis-worker.host.ts`, whose pattern this is; `interpretation/` itself
// stays framework-agnostic), with one deliberate difference: it is INERT BY DEFAULT. The
// worker runs only where it is switched ON (`ISR_CONSOLIDATION_WORKER=on`), never in a test process, and `off` (or
// anything else, or nothing) leaves it off. Even switched on it does nothing for a person whose CONSOLIDATION
// responsibility is LEGACY or HELD: the database enqueues no work for them and its claim offers none.
//
// Several instances may host it at once: 0271's claim (FOR UPDATE SKIP LOCKED, a lease) gives a row to one of them.

import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import type { BackgroundPermitGate } from './background-permits';
import { BACKGROUND_PERMIT_GATE } from './call-analysis-worker.host';
import { brainConsolidationBinding } from '../interpretation/consolidation/consolidation-binding';
import { ConsolidationRepository } from '../interpretation/consolidation/consolidation.repository';
import { ConsolidationWorker } from '../interpretation/consolidation/consolidation.worker';
import { offerEndedEpisodes } from '../interpretation/consolidation/episode-boundary-offer';
import { brainStewardshipBinding } from '../interpretation/stewardship/stewardship-binding';
import { loadStewardshipMaxAsks } from '../interpretation/stewardship/stewardship-provider.config';
import { StewardshipRepository } from '../interpretation/stewardship/stewardship.repository';
import { loadStewardshipStabilityPolicy } from '../interpretation/stewardship/stewardship-stability';
import { stewardshipTopicVectorDeps } from '../interpretation/stewardship/stewardship-topic-vectors';
import { StewardshipWorker, withEpisodeSettledHook } from '../interpretation/stewardship/stewardship.worker';

/** ON only where it is explicitly switched on, and never in a test process. */
export function consolidationWorkerEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  return environment.NODE_ENV !== 'test' && environment.ISR_CONSOLIDATION_WORKER === 'on';
}

/**
 * ISR-01 Stage 3 (WP3.1): knowledge stewardship runs after an episode's consolidation settles, so it is hosted here, beside
 * the worker that settles it. Inert by default like it: ON only where BOTH are switched on (`ISR_STEWARDSHIP_WORKER=on`),
 * never in a test process. Even ON it does nothing for a person whose STEWARDSHIP responsibility is LEGACY (every hosted
 * person, D-S3-5) or HELD.
 */
export function stewardshipWorkerEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  return consolidationWorkerEnabled(environment) && environment.ISR_STEWARDSHIP_WORKER === 'on';
}

@Injectable()
export class ConsolidationWorkerHost implements OnModuleInit, OnModuleDestroy {
  private worker: ConsolidationWorker | null = null;
  private stewardship: StewardshipWorker | null = null;

  constructor(
    private readonly serviceApi: SupabaseServiceRoleApiService,
    private readonly gate: CognitionGateService,
    @Inject(BACKGROUND_PERMIT_GATE) private readonly permits: BackgroundPermitGate,
  ) {}

  onModuleInit(): void {
    if (!consolidationWorkerEnabled()) return;
    // Stage 3: a configuration error of stewardship's bounds stops the API here, at bootstrap, never on a person's work.
    const stewardshipStore = new StewardshipRepository(this.serviceApi);
    const stewardship = stewardshipWorkerEnabled()
      ? new StewardshipWorker({
          store: stewardshipStore,
          gate: this.gate,
          permits: this.permits,
          // Lazy: the adapter and its credential are read on the first signal asked, never here.
          createBinding: brainStewardshipBinding(process.env, productionAiProviderCallAccounting()),
          stability: loadStewardshipStabilityPolicy(process.env),
          maxAsksPerEpisode: loadStewardshipMaxAsks(process.env),
          // F-2 (0284): topic vectors through the Reading embedder seam (READING_EMBEDDINGS; off: read only, never computed).
          topicVectors: stewardshipTopicVectorDeps(stewardshipStore, process.env, productionAiProviderCallAccounting()),
        })
      : null;
    this.stewardship = stewardship;
    const store = new ConsolidationRepository(this.serviceApi);
    this.worker = new ConsolidationWorker({
      // An EPISODE row the database settled DONE is handed to stewardship's own queue (never run in this worker's path).
      store: stewardship === null ? store : withEpisodeSettledHook(store, (trigger) => stewardship.enqueue(trigger)),
      gate: this.gate,
      permits: this.permits,
      // Lazy: the adapter and its credential are read on the first claimed row, never here.
      createBinding: brainConsolidationBinding(process.env, productionAiProviderCallAccounting()),
      // D-4: an episode that ended with no further message is offered by this worker's own scan.
      offerEndedEpisodes: () => offerEndedEpisodes(this.serviceApi),
    });
    this.worker.start();
    stewardship?.start();
  }

  async onModuleDestroy(): Promise<void> {
    const worker = this.worker;
    const stewardship = this.stewardship;
    this.worker = null;
    this.stewardship = null;
    await worker?.stop();
    await stewardship?.stop();
  }
}
