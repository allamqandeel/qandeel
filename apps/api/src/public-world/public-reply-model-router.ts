// S8A-05 CP4 — the one composition of the Public QANDEEL reply's Model Router (Controlled Amendment A-5(d)).
//
//   NODE_ENV=test   the Model Router's own deterministic test seam;
//   otherwise       the selected brain (CROSS-TOPIC-KNOWLEDGE-LINKS-01, 2026-12-04: MODEL_PROVIDER names OPENAI, GPT-6 Luna,
//                   or DEEPSEEK; no default, no fallback) through its ONE router, behind its SYNTHETIC_ONLY qualification
//                   gate, and through the ONE AI-COST-01 accounting boundary under its own feature family PUBLIC_QANDEEL_REPLY
//                   (migration 0182), paid by the human who invoked @qandeel (the generator's attribution scope). It is built
//                   on the first attempt, so the API starts without a credential; where the brain may not run (a production
//                   process, an undeclared mode, no key, no selection) every attempt is refused before any request, and the
//                   post's QANDEEL state is UNAVAILABLE — no QANDEEL words are invented.
//
// The Public World module hands it to the Public generator alone (no second MODEL_ROUTER provider is registered), so the
// Personal and Shared replies keep the application router (CONVERSATION_REPLY), the application's MODEL_ROUTER stays the
// only one in the container, and the Public generator keeps reading the provider-neutral port.
//
// ISR-01 AI-01 (G2 Final Acceptance Directions, 2026-12-15; 0265): every attempt first asks the PUBLIC_WORLD disclosure
// (provider-disclosure-binding.ts): the invoking human's agreement to the current Public World text naming the selected
// provider. Not covered: no request is sent (PROVIDER_NOT_COVERED) and the post's QANDEEL state is UNAVAILABLE, as for any
// refused attempt - no new words. Until a text is installed the answer is covered: unchanged.
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { FakeModelRouter } from '../model-router/fake-model-router';
import { deferredModelRouter } from '../model-router/model-router.module';
import type { ModelRouter } from '../model-router/model-router.types';
import { bindModelRouterToDisclosure } from '../model-router/provider-disclosure-binding';
import { replyRouterFor } from '../model-router/reply-router.factory';

export function createPublicQandeelModelRouter(environment: NodeJS.ProcessEnv = process.env): ModelRouter {
  if (environment.NODE_ENV === 'test') return new FakeModelRouter();
  return bindModelRouterToDisclosure(
    deferredModelRouter(() => replyRouterFor(environment).forPublicQandeel(undefined, productionAiProviderCallAccounting())), 'PUBLIC_WORLD', undefined, environment);
}
