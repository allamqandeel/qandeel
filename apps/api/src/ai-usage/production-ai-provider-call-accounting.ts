import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { correlation } from '../observability/shared-correlation';
import { TelemetryService } from '../observability/telemetry.service';
import { AiProviderCallAccounting } from './ai-provider-call-accounting';
import { SupabaseAiProviderCallLedger } from './ai-provider-call-ledger.repository';
import { withProviderReachability } from './provider-reachability';

// AI-COST-01 - the ONE production accounting boundary, shared by every production provider composition (the Model
// Router, the four semantic bindings and the three post-response adapters). It is created on first use, never at
// import, so starting the API and running unrelated tests read no credential and open no connection. It writes
// through the explicit service-role channel, reads the request correlation already in scope (session and user turn)
// and emits bounded telemetry.
//
// CTKL-01 TASK 6 OC-B (QAN-BL-INTEL-14): its signals also tell the process when a provider ANSWERED (a SUCCEEDED
// settlement; provider-reachability.ts) - the evidence a parked call analysis item waits for. The telemetry and the
// ledger are unchanged.

let accounting: AiProviderCallAccounting | undefined;

export function productionAiProviderCallAccounting(): AiProviderCallAccounting {
  accounting ??= new AiProviderCallAccounting(
    new SupabaseAiProviderCallLedger(new SupabaseServiceRoleApiService()),
    withProviderReachability(new TelemetryService(correlation)),
    () => correlation.current(),
  );
  return accounting;
}
