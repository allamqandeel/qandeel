// ISR-01 Stage 5 (CA-S5): the ONE builder of a Personal reply's request, composed for the real-database proofs exactly as
// ConversationModule composes it - the real assembler, the real knowledge supply (0292) behind its adapter, the real shared
// history (0293) and the real consent coverage answer (0257). A proof brings only its own service-role transport; nothing
// the builder or the supply decides is doubled here.
//
// Coverage is asked of the reply provider `MODEL_PROVIDER` selects (CognitionGateService): with none selected, or one the
// consent in force does not name, only what the person explicitly asked to be kept is supplied. A proof whose person's
// analysed knowledge must reach the request selects the provider itself; selecting calls nothing.
import { CognitionGateService } from '../../src/cognition/cognition-gate.service';
import { PersonalReplyKnowledgeAdapter } from '../../src/conversation/personal-reply-knowledge.adapter';
import { PersonalReplyRequestService } from '../../src/conversation/personal-reply-request.service';
import { ReplyContinuityRepository } from '../../src/conversation/reply-continuity.repository';
import type { SupabaseServiceRoleApiService } from '../../src/conversation/supabase-service-role-api.service';
import { UnifiedRetrievalService } from '../../src/hypothesis/unified-retrieval.service';
import { IntegratedContextBudgetAssemblerService } from '../../src/intelligence-runtime/integrated-context-budget-assembler.service';
import { PersonalReplyKnowledgeService } from '../../src/memory/personal-reply-knowledge.service';
import type { CorrelationService } from '../../src/observability/correlation.service';
import type { TelemetryService } from '../../src/observability/telemetry.service';

/** The service-role functions one Personal reply's request may call: a transport with an allow-list names exactly these. */
export const PERSONAL_REPLY_SERVICE_ROLE_RPCS = [
  // 0312: may analysed knowledge reach the reply provider in use (0257's answer), and where does the consent stand?
  'server_reply_permission_v1',
  // 0292: the one knowledge read of the turn.
  'server_personal_reply_knowledge_v1',
  // 0293: the shared history as counted facts, and what was committed to Memory since the previous reply.
  'server_reply_continuity_v1',
  // 0297: the words a model is given of this conversation's messages (ConversationRepository's history read); rows, not a value.
  'server_withheld_words_v1',
  // 0235 / 0259: the search's content-free record (only while the person's retrieval is ACTIVE).
  'server_record_cognitive_decision_v1',
  // 0251 / 0241: after a failed knowledge read only.
  'server_reply_retrieval_mode_v1',
  'server_record_cognitive_failure_v1',
  // 0317: the reply's request held nothing stored of the person.
  'server_record_turn_given_nothing_v1',
] as const;

/** Of those, the ones that return one value, not rows: PostgREST answers with the value itself. */
const SCALAR_RPCS: ReadonlySet<string> = new Set([
  'server_cognitive_provider_covered_v1', 'server_reply_permission_v1', 'server_personal_reply_knowledge_v1', 'server_reply_continuity_v1', 'server_record_cognitive_decision_v1',
  'server_open_memory_confirmation_v1', 'server_memory_correction_wording_v1', 'server_record_turn_given_nothing_v1',
]);

/**
 * What PostgREST answers for a function: a proof's transport runs `SELECT * FROM f(...)`, which yields a scalar function's
 * value as one row with one column named after the function. A real PostgREST answer passes through untouched.
 */
export function postgrestAnswer(name: string, answer: unknown): unknown {
  if (!SCALAR_RPCS.has(name) || !Array.isArray(answer) || answer.length !== 1) return answer;
  const row = answer[0] as Record<string, unknown> | null;
  return row !== null && typeof row === 'object' && Object.keys(row).length === 1 && name in row ? row[name] : answer;
}

/** A proof's service-role transport as the production client answers. */
export function personalReplyTransport(serviceApi: SupabaseServiceRoleApiService): SupabaseServiceRoleApiService {
  return {
    rpc: async (name: string, body: Record<string, unknown>, options?: { readonly timeoutMs?: number }) =>
      postgrestAnswer(name, await serviceApi.rpc<unknown>(name, body, options)),
  } as unknown as SupabaseServiceRoleApiService;
}

export function productionPersonalReply(input: {
  readonly serviceApi: SupabaseServiceRoleApiService;
  readonly telemetry: TelemetryService;
  readonly correlation: CorrelationService;
}): PersonalReplyRequestService {
  const serviceApi = personalReplyTransport(input.serviceApi);
  return new PersonalReplyRequestService(
    new IntegratedContextBudgetAssemblerService(input.telemetry), input.telemetry, input.correlation,
    // No query embedder: the search reads the turn's words, and no provider is ever asked for a vector.
    new PersonalReplyKnowledgeAdapter(new PersonalReplyKnowledgeService(serviceApi), new UnifiedRetrievalService(serviceApi)),
    new ReplyContinuityRepository(serviceApi), new CognitionGateService(serviceApi),
  );
}
