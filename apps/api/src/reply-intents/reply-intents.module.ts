import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { SupabaseAuthService } from '../auth/supabase-auth.service';
import { SupabaseDataApiService } from '../conversation/supabase-data-api.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { ReplyIntentsController } from './reply-intents.controller';
import { ReplyIntentsRepository } from './reply-intents.repository';
import { ReplyIntentsService } from './reply-intents.service';

/**
 * RECOVERY-01 Task 9 — QANDEEL's capability truth and the reply intents ledger. It exports ONE thing: the service the
 * Personal conversation (typed, voice note, live call) reads capabilities from and records what a reply prepared with.
 * No Shared, Public or Matching module imports it: a personal action, preference or capability never enters a World.
 */
@Module({
  controllers: [ReplyIntentsController],
  providers: [SupabaseAuthService, SupabaseAuthGuard, SupabaseDataApiService, SupabaseServiceRoleApiService, ReplyIntentsRepository, ReplyIntentsService],
  exports: [ReplyIntentsService],
})
export class ReplyIntentsModule {}
