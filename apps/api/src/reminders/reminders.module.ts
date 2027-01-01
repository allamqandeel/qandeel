import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { SupabaseAuthService } from '../auth/supabase-auth.service';
import { SupabaseDataApiService } from '../conversation/supabase-data-api.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { ObservabilityModule } from '../observability/observability.module';
import { RemindersController } from './reminders.controller';
import { RemindersService } from './reminders.service';
import { RemindersWorker } from './reminders.worker';

/** R3 WP5 — reminders the person asked for. Exports the service the Personal conversation (typed, voice note, live call) uses. */
@Module({
  imports: [ObservabilityModule],
  controllers: [RemindersController],
  providers: [SupabaseAuthService, SupabaseAuthGuard, SupabaseDataApiService, SupabaseServiceRoleApiService, RemindersService, RemindersWorker],
  exports: [RemindersService],
})
export class RemindersModule {}
