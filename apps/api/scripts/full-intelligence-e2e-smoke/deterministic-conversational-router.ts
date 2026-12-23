// Smoke-only deterministic conversational ModelRouter double for the Full
// Intelligence End-to-End Runtime smoke. It stands in ONLY for the paid
// conversational provider transport behind the existing ModelRouter contract:
// every request it receives was assembled by the REAL ConversationOrchestrator
// from real database state, and what it records as sent is produced by the REAL
// production renderModelRequest, the one renderer both provider adapters use —
// never re-implemented here. For a World reply that is composeServerGuidance(request);
// for a Personal reply (ISR-01 Stage 5, CA-S5-01) it is the Personal instructions
// and the one data item that stands before the person's message.
//
// The double performs no network call, no provider SDK call, reads no provider
// key, and adds no Recommendation/HIM/Hypothesis/Question policy of its own: it
// records the exact request, records the exact server-owned text, and
// returns one fixed benign assistant text. Call counts are observable so the
// smoke can prove exactly one conversational call per foreground turn and
// exactly two calls in total.
import { renderModelRequest } from '../../src/model-router/personal-request';
import {
  type ModelRouter,
  type ModelRouterRequest,
  type ModelRouterResult,
} from '../../src/model-router/model-router.types';

export interface RecordedConversationalCall {
  readonly request: ModelRouterRequest;
  /** Everything server-owned the provider is sent for this request, exactly as rendered: the instructions, then the data item. */
  readonly serverGuidance: string;
}

export class DeterministicConversationalModelRouter implements ModelRouter {
  readonly calls: RecordedConversationalCall[] = [];

  constructor(private readonly fixedAssistantContent: string) {}

  get callCount(): number {
    return this.calls.length;
  }

  async generate(request: ModelRouterRequest): Promise<ModelRouterResult> {
    const rendered = renderModelRequest(request);
    const serverGuidance = [rendered.instructions, ...rendered.messages.filter(({ role }) => role === 'DATA').map(({ content }) => content)].join('\n\n');
    this.calls.push({
      request: structuredClone(request) as ModelRouterRequest,
      serverGuidance,
    });
    return {
      content: this.fixedAssistantContent,
      routingMetadata: { path: request.path },
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  }
}
