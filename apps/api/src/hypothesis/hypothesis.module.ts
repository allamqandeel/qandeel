import { Module } from '@nestjs/common';
import { MemoryModule } from '../memory/memory.module';
import { CognitionModule } from '../cognition/cognition.module';
import { HypothesisRepository } from './hypothesis.repository';
import { HypothesisServiceRoleApiService } from './hypothesis-service-role-api.service';
import { HypothesisGenerationService } from './hypothesis-generation.service';
import { HypothesisService } from './hypothesis.service';
import { ConfidenceRepository } from './confidence.repository';
import { ConfidenceService } from './confidence.service';
import { HypothesisUpdateRepository } from './hypothesis-update.repository';
import { HypothesisUpdateService } from './hypothesis-update.service';
import { HypothesisReasoningContextService } from './hypothesis-reasoning-context.service';
import { READING_CONTEXT_BUDGETS, readReadingContextBudgets } from './reading-context-budget';
import { productionReadingQueryEmbedding, READING_QUERY_EMBEDDING } from './reading-query-embedding';
import { UnifiedRetrievalService } from './unified-retrieval.service';
import { ReadingEmbeddingIndexWorker } from './reading-embedding-index.worker';
import { KnowledgeEmbeddingIndexWorker } from './knowledge-embedding-index.worker';
import { HypothesisUserSignalRepository } from './hypothesis-user-signal.repository';
import { HypothesisGenerationEligibilityService } from './hypothesis-generation-eligibility.service';
import { HypothesisGenerationIntentAuthorityService } from './hypothesis-generation-intent-authority.service';
import { HypothesisIntentExtractionProviderModule } from './hypothesis-intent-extraction-provider.module';
import { HypothesisGenerationIntentExtractionService } from './hypothesis-generation-intent-extraction.service';
import { HypothesisGenerationRequestAssemblerService } from './hypothesis-generation-request-assembler.service';
import { HypothesisCandidateGeneratorProviderModule } from './hypothesis-candidate-generator-provider.module';
import { HypothesisEvidenceAssociationAuthorityService } from './hypothesis-evidence-association-authority.service';
import { HypothesisEvidenceAssociationProviderModule } from './hypothesis-evidence-association-provider.module';
@Module({ imports: [MemoryModule, CognitionModule, HypothesisIntentExtractionProviderModule, HypothesisCandidateGeneratorProviderModule, HypothesisEvidenceAssociationProviderModule], providers: [HypothesisServiceRoleApiService, HypothesisRepository, HypothesisService, HypothesisGenerationService, ConfidenceRepository, ConfidenceService, HypothesisUpdateRepository, HypothesisUpdateService, HypothesisReasoningContextService, HypothesisUserSignalRepository, HypothesisGenerationEligibilityService, HypothesisGenerationIntentAuthorityService, HypothesisGenerationIntentExtractionService, HypothesisGenerationRequestAssemblerService, HypothesisEvidenceAssociationAuthorityService,
  // CTKL-01 (0214): the meaning-door query (null when READING_EMBEDDINGS is off) and the Reading embedding index.
  { provide: READING_QUERY_EMBEDDING, useFactory: () => productionReadingQueryEmbedding() },
  { provide: READING_CONTEXT_BUDGETS, useFactory: () => readReadingContextBudgets() }, ReadingEmbeddingIndexWorker,
  // ISR-01 WP1.7 (0243 / 0250): the unified retrieval (the reply's Reading context under ACTIVE only) and the knowledge
  // embedding index worker (claims SHADOW / ACTIVE people only; with every person LEGACY it does nothing).
  UnifiedRetrievalService, KnowledgeEmbeddingIndexWorker], exports: [HypothesisService, UnifiedRetrievalService, HypothesisGenerationService, ConfidenceService, ConfidenceRepository, HypothesisUpdateService, HypothesisReasoningContextService, HypothesisUserSignalRepository, HypothesisGenerationEligibilityService, HypothesisGenerationIntentAuthorityService, HypothesisGenerationIntentExtractionService, HypothesisGenerationRequestAssemblerService, HypothesisEvidenceAssociationAuthorityService, HypothesisCandidateGeneratorProviderModule, HypothesisEvidenceAssociationProviderModule] })
export class HypothesisModule {}
