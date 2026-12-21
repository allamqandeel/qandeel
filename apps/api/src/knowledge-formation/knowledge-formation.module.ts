import { Module } from '@nestjs/common';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { BackgroundIntelligenceModule } from '../background-intelligence/background-intelligence.module';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { loadPersonalUnderstandingCaptureBrainConfig } from '../personal-understanding/personal-understanding-capture-provider.config';
import { PersonalUnderstandingModule } from '../personal-understanding/personal-understanding.module';
import { PersonalUnderstandingCaptureProviderError } from '../personal-understanding/personal-understanding.types';
import { BrainKnowledgeFormationProvider } from './brain-knowledge-formation.provider';
import { CognitionModule } from '../cognition/cognition.module';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { KnowledgeFormationEpisodeHost } from './knowledge-formation-episode.host';
import { KnowledgeFormationService } from './knowledge-formation.service';
import { KNOWLEDGE_FORMATION_PROVIDER, type KnowledgeFormationProvider } from './knowledge-formation.types';

/**
 * ISR-01 Stage 4: the formation provider is the capture's composition (same role, configuration, accounting purpose and
 * consent binding) under the formation instructions. Construction is deferred to the first formation, as every structured
 * provider's is. Under test there is no provider: a formation answers as a deterministic provider failure (forms nothing).
 */
export function createConfiguredKnowledgeFormationProvider(environment: NodeJS.ProcessEnv = process.env): KnowledgeFormationProvider {
  if (environment.NODE_ENV === 'test') return { form: async () => { throw new PersonalUnderstandingCaptureProviderError('PROVIDER_ERROR'); } };
  const config = loadPersonalUnderstandingCaptureBrainConfig(environment);
  return new BrainKnowledgeFormationProvider(config, createStructuredBrain('PERSONAL_UNDERSTANDING_CAPTURE', config, 'PERSONAL_UNDERSTANDING_CAPTURE', productionAiProviderCallAccounting()));
}

@Module({
  imports: [BackgroundIntelligenceModule, PersonalUnderstandingModule, CognitionModule],
  providers: [KnowledgeFormationService, SupabaseServiceRoleApiService, KnowledgeFormationEpisodeHost, {
    provide: KNOWLEDGE_FORMATION_PROVIDER,
    useFactory: (): KnowledgeFormationProvider => {
      let resolved: KnowledgeFormationProvider | undefined;
      return { form: async (request, readings) => { resolved ??= createConfiguredKnowledgeFormationProvider(process.env); return resolved.form(request, readings); } };
    },
  }],
  exports: [KnowledgeFormationService],
})
export class KnowledgeFormationModule {}
