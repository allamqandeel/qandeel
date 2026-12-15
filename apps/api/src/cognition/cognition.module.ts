import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { SupabaseAuthService } from '../auth/supabase-auth.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { CognitionGateService } from './cognition-gate.service';
import { CognitiveConsentController } from './cognitive-consent.controller';
import { CognitiveConsentService } from './cognitive-consent.service';
import { CognitiveErasureWorker } from './cognitive-erasure.worker';
import { UnitHearingConfidenceReader } from './unit-hearing-confidence.reader';

/**
 * INTEL-SEMANTIC-REVIEW-01 (ARC 1 stage 1) — the cognitive-analysis consent and the cognition gate. It imports no AI runtime
 * or provider. It exports the gate, which every analysing responsibility consults at its entry (contract §5.4 rule 5). WP1.0
 * (migration 0237): the erasure worker completes the person's deletions and the 30-day erasure after a withdrawal.
 * ISR-01 WP1.4 (0239): it also exports the one reader of per-unit hearing confidence (SHADOW / ACTIVE attribution only).
 */
@Module({
  controllers: [CognitiveConsentController],
  providers: [SupabaseAuthService, SupabaseAuthGuard, SupabaseServiceRoleApiService, CognitiveConsentService, CognitionGateService, CognitiveErasureWorker,
    UnitHearingConfidenceReader],
  exports: [CognitionGateService, UnitHearingConfidenceReader],
})
export class CognitionModule {}
