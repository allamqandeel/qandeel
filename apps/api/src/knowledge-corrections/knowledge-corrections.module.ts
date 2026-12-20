import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { SupabaseAuthService } from '../auth/supabase-auth.service';
import { CognitionModule } from '../cognition/cognition.module';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { KnowledgeCorrectionsController } from './knowledge-corrections.controller';
import { KnowledgeCorrectionsService } from './knowledge-corrections.service';

/**
 * ISR-01 Stage 3 (contract §2.5, WP3.2): the person's corrections of their topics and the quiet notes, behind the server
 * flag ANDEEL_KNOWLEDGE_CORRECTIONS (off by default, D-S3-5). It consumes the cognition gate (STEWARDSHIP's mode) and
 * the one act writer (0281) through the server channel; it owns no intelligence and calls no provider.
 */
@Module({
  imports: [CognitionModule],
  controllers: [KnowledgeCorrectionsController],
  providers: [SupabaseAuthService, SupabaseAuthGuard, SupabaseServiceRoleApiService, KnowledgeCorrectionsService],
})
export class KnowledgeCorrectionsModule {}
