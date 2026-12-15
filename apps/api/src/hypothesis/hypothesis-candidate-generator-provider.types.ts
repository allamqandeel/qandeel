import type { HypothesisCandidateGenerator, HypothesisCandidateProposal } from './hypothesis-generation.types';

export const HYPOTHESIS_CANDIDATE_GENERATOR = Symbol('HYPOTHESIS_CANDIDATE_GENERATOR');
export const HYPOTHESIS_CANDIDATE_GENERATION_SCHEMA_VERSION = 1 as const;

export type HypothesisCandidateGeneratorErrorCode =
  | 'UNAVAILABLE'
  | 'TIMEOUT'
  | 'INVALID_STRUCTURED_OUTPUT'
  | 'PROVIDER_ERROR'
  // ISR-01 G2 Closure (decisions §3): refused BEFORE any request - the consent in force does not name the provider.
  | 'PROVIDER_NOT_COVERED';

export class HypothesisCandidateGeneratorError extends Error {
  constructor(readonly code: HypothesisCandidateGeneratorErrorCode) {
    super('Hypothesis candidate generation provider failed.');
    this.name = 'HypothesisCandidateGeneratorError';
  }
}

export type BoundHypothesisCandidateGenerator = HypothesisCandidateGenerator;
export type HypothesisCandidateGeneratorOutput = ReadonlyArray<HypothesisCandidateProposal>;
