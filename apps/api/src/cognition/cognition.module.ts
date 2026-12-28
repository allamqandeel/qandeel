import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { SupabaseAuthService } from '../auth/supabase-auth.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { KnowledgeCorrectionsController } from '../knowledge-corrections/knowledge-corrections.controller';
import { KnowledgeCorrectionsService } from '../knowledge-corrections/knowledge-corrections.service';
import { CognitionGateService } from './cognition-gate.service';
import { CognitiveConsentController } from './cognitive-consent.controller';
import { CognitiveConsentService } from './cognitive-consent.service';
import { CognitiveErasureWorker } from './cognitive-erasure.worker';
import { PersonDeletionController } from './person-deletion.controller';
import { PersonDeletionService } from './person-deletion.service';
import { ProviderDisclosureController } from './provider-disclosure.controller';
import { ProviderDisclosureGateService, ProviderDisclosureService } from './provider-disclosure.service';
import { SensitiveInferenceReevaluationService } from './sensitive-inference-reevaluation.service';
import { UnitHearingConfidenceReader } from './unit-hearing-confidence.reader';

/**
 * INTEL-SEMANTIC-REVIEW-01 (ARC 1 stage 1) — the cognitive-analysis consent and the cognition gate. It imports no AI runtime
 * or provider. It exports the gate, which every analysing responsibility consults at its entry (contract §5.4 rule 5). WP1.0
 * (migration 0237): the erasure worker completes the person's deletions and the 30-day erasure after a withdrawal.
 * WP1.0 (0247): the person's own deletion of a topic, a Reading or a conversation (PersonDeletionController).
 * ISR-01 WP1.4 (0239): it also exports the one reader of per-unit hearing confidence (SHADOW / ACTIVE attribution only).
 * ISR-01 B-4 (0255): the re-evaluation of stored Readings and topic names against the sensitive-inference check (run before a
 * consent is granted: CognitiveConsentService.grant).
 * ISR-01 AI-01 (0265): the provider disclosures of the reply, the Shared World and the Public World (the person's routes) and
 * the Personal reply's disclosure gate (exported: the written / voice-note turn and the live call consult it before sending).
 * ISR-01 Stage 3 (0282, contract §2.5): the person's corrections of their topics and the quiet notes, with no server switch
 * (INTEL-48), composed here beside the person's own deletion (the application root stays
 * byte-frozen). They consult this module's gate and call the one act writer (0281); no provider.
 */
@Module({
  controllers: [CognitiveConsentController, PersonDeletionController, ProviderDisclosureController, KnowledgeCorrectionsController],
  providers: [SupabaseAuthService, SupabaseAuthGuard, SupabaseServiceRoleApiService, CognitiveConsentService, CognitionGateService, CognitiveErasureWorker,
    UnitHearingConfidenceReader, PersonDeletionService, SensitiveInferenceReevaluationService, ProviderDisclosureService, ProviderDisclosureGateService,
    KnowledgeCorrectionsService],
  exports: [CognitionGateService, UnitHearingConfidenceReader, SensitiveInferenceReevaluationService, ProviderDisclosureGateService],
})
export class CognitionModule {}
