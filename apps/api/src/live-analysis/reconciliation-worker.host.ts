// ISR-01 Stage 6A (WP6A.1) - hosts the reconciliation of what calls were heard as with what they were read as, for the module's lifetime.
//
// Hosted beside the call analysis worker (`call-analysis-worker.host.ts`, whose pattern this is; `interpretation/` itself stays
// framework-agnostic). It runs wherever the API runs, except in a test process; the database offers it only the calls of people who agreed.
// Several instances may host it at once: the claim (FOR UPDATE SKIP LOCKED, a lease) gives a call to one of them.

import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { brainConsolidationBinding } from '../interpretation/consolidation/consolidation-binding';
import { ConsolidationRepository } from '../interpretation/consolidation/consolidation.repository';
import { ReconciliationWorker } from '../interpretation/consolidation/reconciliation.worker';
import type { BackgroundPermitGate } from './background-permits';
import { BACKGROUND_PERMIT_GATE } from './call-analysis-worker.host';

@Injectable()
export class ReconciliationWorkerHost implements OnModuleInit, OnModuleDestroy {
  private worker: ReconciliationWorker | null = null;

  constructor(
    private readonly serviceApi: SupabaseServiceRoleApiService,
    private readonly gate: CognitionGateService,
    @Inject(BACKGROUND_PERMIT_GATE) private readonly permits: BackgroundPermitGate,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') return;
    this.worker = new ReconciliationWorker({
      store: new ConsolidationRepository(this.serviceApi),
      gate: this.gate,
      permits: this.permits,
      // Lazy: the adapter and its credential are read on the first claimed call, never here.
      createBinding: brainConsolidationBinding(process.env, productionAiProviderCallAccounting()),
    });
    this.worker.start();
  }

  async onModuleDestroy(): Promise<void> {
    const worker = this.worker;
    this.worker = null;
    await worker?.stop();
  }
}
