import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { SupabaseAuthService } from '../auth/supabase-auth.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { UnderstandingFactsController } from './understanding-facts.controller';
import { UnderstandingFactsService } from './understanding-facts.service';

/** Protection & Memory Control, part 6 (0321): the facts ANDEEL keeps, on the Understanding screen, and the person's correction of one. */
@Module({
  controllers: [UnderstandingFactsController],
  providers: [SupabaseAuthService, SupabaseAuthGuard, SupabaseServiceRoleApiService, UnderstandingFactsService],
})
export class UnderstandingFactsModule {}
