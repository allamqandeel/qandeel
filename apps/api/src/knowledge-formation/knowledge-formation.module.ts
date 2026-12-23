import { Module } from '@nestjs/common';
import { CognitionModule } from '../cognition/cognition.module';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { KnowledgeFormationEpisodeHost } from './knowledge-formation-episode.host';

// ISR-01 Stage 5 (R-9): the capture is the turn's ONE background reading. Readings, pending matters, context keys and the
// Personal Picture are the deeper pass's alone, so this module only hosts that pass.
@Module({
  imports: [CognitionModule],
  providers: [SupabaseServiceRoleApiService, KnowledgeFormationEpisodeHost],
})
export class KnowledgeFormationModule {}
