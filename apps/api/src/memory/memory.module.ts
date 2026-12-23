import { Module } from '@nestjs/common';
import { MemoryDataApiService } from './memory-data-api.service';
import { MemoryRepository } from './memory.repository';
import { MemoryRetrievalIndexRepository } from './memory-retrieval-index.repository';
import { MemoryRuntimeService } from './memory-runtime.service';
import { MemoryRetrieverService } from './memory-retriever.service';
import { MemoryWriteEvaluatorService } from './memory-write-evaluator.service';
import { EvidenceService } from './evidence.service';
import { MemoryControlRepository } from './memory-control.repository';
import { MemoryControlService } from './memory-control.service';
import { CognitionModule } from '../cognition/cognition.module';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { ActiveKnowledgeContextService } from './active-knowledge-context';
import { PersonalReplyKnowledgeService } from './personal-reply-knowledge.service';

@Module({
  imports: [CognitionModule],
  providers: [
    MemoryDataApiService, MemoryRepository, MemoryRetrievalIndexRepository, MemoryRuntimeService, MemoryRetrieverService,
    MemoryWriteEvaluatorService, EvidenceService, MemoryControlRepository, MemoryControlService,
    SupabaseServiceRoleApiService, ActiveKnowledgeContextService,
    // ISR-01 Stage 5: the Personal reply's knowledge. One instance, so a conversation's text and call turns share what is in play.
    PersonalReplyKnowledgeService,
  ],
  exports: [MemoryDataApiService, MemoryRuntimeService, MemoryRetrieverService, EvidenceService, MemoryControlService, PersonalReplyKnowledgeService],
})
export class MemoryModule {}
