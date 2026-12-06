import { Module } from '@nestjs/common';
import { FakeHypothesisCandidateGenerator } from './fake-hypothesis-candidate.generator';
import { BrainHypothesisCandidateGenerator } from './brain-hypothesis-candidate.generator';
import { loadHypothesisCandidateGenerationBrainConfig } from './hypothesis-candidate-generator-provider.config';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { HYPOTHESIS_CANDIDATE_GENERATOR, type BoundHypothesisCandidateGenerator } from './hypothesis-candidate-generator-provider.types';

export function createConfiguredHypothesisCandidateGenerator(
  environment: NodeJS.ProcessEnv = process.env,
): BoundHypothesisCandidateGenerator {
  if (environment.NODE_ENV === 'test') return new FakeHypothesisCandidateGenerator();
  // AI-COST-01: every generation attempt passes the one accounting boundary. S8A-03: DeepSeek Flash, behind the
  // SYNTHETIC_ONLY qualification gate; this is the adapter's only composition.
  const config = loadHypothesisCandidateGenerationBrainConfig(environment);
  return new BrainHypothesisCandidateGenerator(config, createStructuredBrain('HYPOTHESIS_CANDIDATE_GENERATION', config, 'HYPOTHESIS_CANDIDATE_GENERATION', productionAiProviderCallAccounting()));
}

/**
 * Defers candidate-generator construction to the first generation. Same repair as
 * `deferredModelRouter`: Nest calls `useFactory` at bootstrap, so reading a provider key there
 * made a provider credential a precondition of STARTING the API — and therefore of serving auth,
 * Session, temporal and projection, none of which generate a hypothesis candidate.
 *
 * Selection and validation are unchanged. An absent or invalid credential still throws the same
 * error, at the first generation. Generation still fails closed.
 */
export function deferredHypothesisCandidateGenerator(
  resolve: () => BoundHypothesisCandidateGenerator,
): BoundHypothesisCandidateGenerator {
  let resolved: BoundHypothesisCandidateGenerator | undefined;
  return {
    // `async` so a construction failure reaches the caller as a rejection, never as a synchronous
    // throw from a Promise-returning method.
    generate: async (request) => {
      resolved ??= resolve();
      return resolved.generate(request);
    },
  };
}

@Module({
  providers: [{
    provide: HYPOTHESIS_CANDIDATE_GENERATOR,
    useFactory: () => deferredHypothesisCandidateGenerator(() => createConfiguredHypothesisCandidateGenerator(process.env)),
  }],
  exports: [HYPOTHESIS_CANDIDATE_GENERATOR],
})
export class HypothesisCandidateGeneratorProviderModule {}
