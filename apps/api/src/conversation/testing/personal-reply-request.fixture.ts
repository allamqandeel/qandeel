import {
  ANDEEL_CALL_ACTION_GUIDANCE, ANDEEL_CAPABILITY_TRUTH_GUIDANCE, ANDEEL_GUIDED_INITIATIVE_GUIDANCE, ANDEEL_PREPARED_ACTION_GUIDANCE,
  ANDEEL_STANDING_PREFERENCE_GUIDANCE,
} from '../../capabilities/andeel-self-knowledge';
import { renderCapabilityKnowledge, unknownCapabilityStates, type AndeelCapabilityId, type CapabilityState, type MemoryStanding } from '../../capabilities/andeel-capability-catalogue';
import { SAFETY_HUMOUR_SUSPENSION_LINE } from '../../interaction-preferences/interaction-preference-guidance';
import {
  PERSONAL_ALWAYS_TRUE, PERSONAL_CHARACTER, PERSONAL_DATA_FIELDS, PERSONAL_IDENTITY, PERSONAL_INITIATIVE, PERSONAL_LANGUAGE, PERSONAL_SURFACE_LINE,
  type PersonalReplySurface,
} from '../personal-reply-instructions';
import type { CognitionGateService } from '../../cognition/cognition-gate.service';
import type { ProviderDisclosureGateService } from '../../cognition/provider-disclosure.service';
import { IntegratedContextBudgetAssemblerService } from '../../intelligence-runtime/integrated-context-budget-assembler.service';
import type { ModelRouterRequest } from '../../model-router/model-router.types';
import type { PersonalKnowledgeItem, SuppliedHandle } from '../../model-router/personal-reply-context.types';
import { renderModelRequest } from '../../model-router/personal-request';
import type { CorrelationService } from '../../observability/correlation.service';
import type { TelemetryService } from '../../observability/telemetry.service';
import { PersonalReplyRequestService } from '../personal-reply-request.service';
import type { PersonalReplyKnowledgeSupply, ReplyContinuityReader, SuppliedPersonalKnowledge } from '../personal-reply-request.types';

/**
 * ISR-01 Stage 5: the REAL builder of a Personal reply's request over the REAL assembler, for the conversation specs. Only
 * the reads a database would answer are doubles, and each is absent unless a spec supplies it - exactly as in a runtime
 * without that source. Nothing the builder decides (instructions, availability, budget, disclosure) is mocked.
 */
export function personalReplyRequest(input: {
  readonly telemetry: TelemetryService;
  readonly correlation: CorrelationService;
  readonly assembler?: IntegratedContextBudgetAssemblerService;
  readonly knowledge?: PersonalReplyKnowledgeSupply;
  readonly continuity?: ReplyContinuityReader;
  readonly cognition?: CognitionGateService | null;
  readonly disclosure?: ProviderDisclosureGateService | null;
}): PersonalReplyRequestService {
  return new PersonalReplyRequestService(
    input.assembler ?? new IntegratedContextBudgetAssemblerService(input.telemetry), input.telemetry, input.correlation,
    input.knowledge, input.continuity, input.cognition ?? undefined, input.disclosure ?? undefined,
  );
}

export const NOTHING_KNOWN: SuppliedPersonalKnowledge = { knowledge: { aboutThisPerson: [], inPlay: [] }, overflow: [], handles: [] };

/** One Memory in play, said by the person in writing. */
export function statedItem(h: string, statement: string, more: Partial<PersonalKnowledgeItem> = {}): PersonalKnowledgeItem {
  return { h, statement, about: 'USER', said: '2026-12-01', kind: 'STATED', state: 'CURRENT', ...more };
}
export function readingItem(h: string, statement: string, more: Partial<PersonalKnowledgeItem> = {}): PersonalKnowledgeItem {
  return { h, statement, about: 'USER', formed: '2026-12-01', kind: 'UNDERSTANDING', state: 'CURRENT', ...more };
}
export function knownInPlay(inPlay: readonly PersonalKnowledgeItem[], handles: readonly SuppliedHandle[] = [], aboutThisPerson: readonly PersonalKnowledgeItem[] = []): SuppliedPersonalKnowledge {
  return { knowledge: { aboutThisPerson, inPlay }, overflow: [], handles };
}

/** Everything a provider would be sent for this request, as one text (instructions, conversation, data, message). */
export function sentText(request: ModelRouterRequest): string {
  const { instructions, messages } = renderModelRequest(request);
  return [instructions, ...messages.map(({ content }) => content)].join('\n\n');
}

/**
 * The approved instruction text of a reply, composed here from its approved parts in the approved order (Stage 5 Product Copy
 * Gate 3.1-3.8, binding amendments 3.1 / 3.2 / 4), so a spec pins what is sent and not how the builder happens to build it.
 * `lead` is the standing-preference block; no capability is known unless given.
 */
export function approvedInstructions(input: {
  readonly lead?: string;
  readonly guided?: boolean;
  readonly surface?: PersonalReplySurface;
  readonly speech?: readonly string[];
  readonly capabilities?: Readonly<Record<AndeelCapabilityId, CapabilityState>>;
  readonly memory?: MemoryStanding;
} = {}): string {
  const surface = input.surface ?? 'TEXT';
  return [
    ...(input.lead === undefined ? [] : [input.lead]),
    PERSONAL_IDENTITY, PERSONAL_CHARACTER, PERSONAL_ALWAYS_TRUE, PERSONAL_LANGUAGE,
    ...(input.guided
      ? [ANDEEL_GUIDED_INITIATIVE_GUIDANCE, ANDEEL_CAPABILITY_TRUTH_GUIDANCE]
      : [PERSONAL_INITIATIVE, ANDEEL_CAPABILITY_TRUTH_GUIDANCE, ANDEEL_PREPARED_ACTION_GUIDANCE, ANDEEL_STANDING_PREFERENCE_GUIDANCE,
        ...(surface === 'CALL' ? [ANDEEL_CALL_ACTION_GUIDANCE] : [])]),
    PERSONAL_SURFACE_LINE[surface], ...(input.speech ?? []), PERSONAL_DATA_FIELDS,
    renderCapabilityKnowledge(input.capabilities ?? unknownCapabilityStates(), input.memory),
    ...(input.guided ? [SAFETY_HUMOUR_SUSPENSION_LINE] : []),
  ].join('\n\n');
}
