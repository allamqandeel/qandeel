import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { correlation } from '../observability/shared-correlation';
import { TelemetryService } from '../observability/telemetry.service';
import { AiProviderCallAccounting } from './ai-provider-call-accounting';
import { SupabaseAiProviderCallLedger } from './ai-provider-call-ledger.repository';

// AI-COST-01 - the ONE production accounting boundary, shared by every production provider composition (the Model
// Router, the four semantic bindings and the three post-response adapters). It is created on first use, never at
// import, so starting the API and running unrelated tests read no credential and open no connection. It writes
// through the explicit service-role channel, reads the request correlation already in scope (session and user turn)
// and emits bounded telemetry.

let accounting: AiProviderCallAccounting | undefined;

export function productionAiProviderCallAccounting(): AiProviderCallAccounting {
  accounting ??= new AiProviderCallAccounting(
    new SupabaseAiProviderCallLedger(new SupabaseServiceRoleApiService()),
    new TelemetryService(correlation),
    () => correlation.current(),
  );
  return accounting;
}
