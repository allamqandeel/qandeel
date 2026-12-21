// ISR-01 ARC 2 / Stage 4, Step 2: the formation call. It is the Open Understanding capture call (same role, client,
// accounting purpose, consent binding, timeout and output bound; the capture instructions first, byte for byte, so the
// stable prefix is shared) with ONE added instruction block and three added answer keys. `parse` enforces shape only; what
// is kept is decided by the capture's semantic verifier and by `knowledge-formation.verifier.ts`, never by this answer.
import { HYPOTHESIS_DOMAINS, HYPOTHESIS_TYPES } from '../hypothesis/hypothesis.types';
import { escapeBrainData, isBrainProviderNotCovered, isBrainTimeout, isBrainUnavailable, type StructuredBrainClient } from '../model-router/structured-brain-client';
import { captureInstructions, captureSchema, parseOutput, providerData, validRequest } from '../personal-understanding/brain-personal-understanding-capture.provider';
import type { PersonalUnderstandingCaptureBrainConfig } from '../personal-understanding/personal-understanding-capture-provider.config';
import { PersonalUnderstandingCaptureProviderError, type PersonalUnderstandingCaptureRequestV3 } from '../personal-understanding/personal-understanding.types';
import {
  FORMATION_PENDING_STATES, FORMATION_STANDINGS, MAX_FORMATION_KNOWN_READINGS, MAX_FORMATION_MOVE_EVIDENCE, MAX_FORMATION_MOVES,
  MAX_FORMATION_NEW_READINGS, MAX_FORMATION_PENDING, MAX_FORMATION_READING_CHARS, MAX_FORMATION_READING_EVIDENCE,
  type FormationKnownReading, type KnowledgeFormationExtras, type KnowledgeFormationOutput, type KnowledgeFormationProvider,
} from './knowledge-formation.types';

const READING_HANDLE = /^r(?:[1-9]|1[0-2])$/u;
const EVIDENCE_HANDLE = /^(?:k(?:[1-9]|[1-3][0-9]|40)|f[1-6])$/u;
const READING_KEYS = ['contradicts', 'domain', 'statement', 'supports', 'type'];
const MOVE_KEYS = ['contradicts', 'handle', 'standing', 'supports'];
const PENDING_KEYS = ['ref', 'state'];
const EXTRA_KEYS = ['pending', 'readingMoves', 'readings'] as const;

/** Prompt `isr-01-knowledge-formation-v1`: model-facing provider text, never shown to the person. */
export const KNOWLEDGE_FORMATION_INSTRUCTIONS = [
  'You also keep QANDEEL\'s understanding of this person alive. The known items are what the person has said; knownReadings (handles r1-r12) are QANDEEL\'s current understandings of them: tentative readings of what is going on in their life, each resting on things they said. In the three keys below, cite evidence by handle only: a known item (k1-k40) or a fact of this answer (f1 is the first item of your facts array, f2 the second, and so on).',
  'readingMoves: for each known Reading that currentUserText bears on, give its handle; supports (handles of items or facts that newly support it); contradicts (handles that newly go against it); and standing, how the Reading stands now with everything you can see: UNCHANGED, STRONGER (clearly better supported than before), MIXED (real support and real contradiction together), WEAKER (its support has thinned or been undercut), or NO_LONGER_HOLDS (the person\'s own words show it is not true, or no longer true). A Reading the message does not bear on gets no entry. One remark is not a pattern: do not strengthen a Reading on a passing mood or a single ambiguous word.',
  'readings: only when what the person has said, across this message and the known items, now adds up to an understanding that is not already a known Reading, propose it: statement (one or two plain sentences in the person\'s own language, tentative, about their situation, relationships, motives or decisions; never a diagnosis, never a personality label, never something sensitive they did not say themselves), type, domain, supports (at least two handles when you can; it rests on what they said, not on your guess) and contradicts. Most messages form no new Reading: an empty array is the normal answer. Never restate a known Reading in other words; move it instead.',
  'pending: a pending matter is something in the person\'s life that is waiting on an outcome they are likely to come back to: a result, an answer, a decision not yet taken, an appointment, an attempt whose ending is not known. For a fact of this answer that is such a matter give {ref: its f-handle, state: OPEN}. When currentUserText tells how a known item\'s awaited matter turned out give {ref: its k-handle, state: RESOLVED}; when the person has let it go or it no longer applies give DROPPED. Ordinary facts, wishes with no step taken and finished events are not pending.',
].join(' ');

export function formationInstructions(request: PersonalUnderstandingCaptureRequestV3): string {
  return `${captureInstructions(request)} ${KNOWLEDGE_FORMATION_INSTRUCTIONS}`;
}

export function formationData(request: PersonalUnderstandingCaptureRequestV3, readings: readonly FormationKnownReading[]): object {
  return { ...providerData(request), knownReadings: readings.map((reading) => ({ handle: reading.handle, standing: reading.status, statement: reading.statement })) };
}

export function formationSchema(request: PersonalUnderstandingCaptureRequestV3, readings: readonly FormationKnownReading[]): object {
  const base = captureSchema(request) as { required: string[]; properties: Record<string, unknown> };
  const cited = [...request.known.map((item) => item.handle), 'f1', 'f2', 'f3', 'f4', 'f5', 'f6'];
  const evidence = (max: number) => ({ type: 'array', maxItems: max, items: { type: 'string', enum: cited } });
  return {
    ...base, required: [...base.required, ...EXTRA_KEYS],
    properties: {
      ...base.properties,
      readings: { type: 'array', maxItems: MAX_FORMATION_NEW_READINGS, items: { type: 'object', additionalProperties: false, required: [...READING_KEYS],
        properties: { statement: { type: 'string', minLength: 1, maxLength: MAX_FORMATION_READING_CHARS }, type: { type: 'string', enum: [...HYPOTHESIS_TYPES] },
          domain: { type: 'string', enum: [...HYPOTHESIS_DOMAINS] }, supports: evidence(MAX_FORMATION_READING_EVIDENCE), contradicts: evidence(MAX_FORMATION_READING_EVIDENCE) } } },
      readingMoves: { type: 'array', maxItems: Math.min(MAX_FORMATION_MOVES, readings.length), items: { type: 'object', additionalProperties: false, required: [...MOVE_KEYS],
        properties: { handle: { type: 'string', enum: readings.map((reading) => reading.handle) }, supports: evidence(MAX_FORMATION_MOVE_EVIDENCE),
          contradicts: evidence(MAX_FORMATION_MOVE_EVIDENCE), standing: { type: 'string', enum: [...FORMATION_STANDINGS] } } } },
      pending: { type: 'array', maxItems: MAX_FORMATION_PENDING, items: { type: 'object', additionalProperties: false, required: [...PENDING_KEYS],
        properties: { ref: { type: 'string', enum: cited }, state: { type: 'string', enum: [...FORMATION_PENDING_STATES] } } } },
    },
  };
}

function exactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...keys].sort());
}
const handles = (value: unknown, max: number): boolean =>
  Array.isArray(value) && value.length <= max && value.every((handle) => typeof handle === 'string' && EVIDENCE_HANDLE.test(handle));

/** Shape only. The three formation keys are split off; the rest is the capture answer, parsed by the capture's own parser. */
export function parseFormation(content: string | undefined, request: PersonalUnderstandingCaptureRequestV3, readings: readonly FormationKnownReading[]): KnowledgeFormationOutput {
  const invalid = () => new PersonalUnderstandingCaptureProviderError('INVALID_STRUCTURED_OUTPUT');
  if (content === undefined) throw invalid();
  let value: unknown;
  try { value = JSON.parse(content); } catch { throw invalid(); }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalid();
  const { readings: proposed, readingMoves, pending, ...capture } = value as Record<string, unknown>;
  if (!Array.isArray(proposed) || !Array.isArray(readingMoves) || !Array.isArray(pending) ||
      proposed.length > MAX_FORMATION_NEW_READINGS || readingMoves.length > Math.min(MAX_FORMATION_MOVES, readings.length) || pending.length > MAX_FORMATION_PENDING ||
      !proposed.every((reading) => exactKeys(reading, READING_KEYS) && typeof reading.statement === 'string' && reading.statement.trim().length > 0 &&
        [...reading.statement].length <= MAX_FORMATION_READING_CHARS && (HYPOTHESIS_TYPES as readonly unknown[]).includes(reading.type) &&
        (HYPOTHESIS_DOMAINS as readonly unknown[]).includes(reading.domain) && handles(reading.supports, MAX_FORMATION_READING_EVIDENCE) &&
        handles(reading.contradicts, MAX_FORMATION_READING_EVIDENCE)) ||
      !readingMoves.every((move) => exactKeys(move, MOVE_KEYS) && typeof move.handle === 'string' && READING_HANDLE.test(move.handle) &&
        (FORMATION_STANDINGS as readonly unknown[]).includes(move.standing) && handles(move.supports, MAX_FORMATION_MOVE_EVIDENCE) &&
        handles(move.contradicts, MAX_FORMATION_MOVE_EVIDENCE)) ||
      !pending.every((entry) => exactKeys(entry, PENDING_KEYS) && typeof entry.ref === 'string' && EVIDENCE_HANDLE.test(entry.ref) &&
        (FORMATION_PENDING_STATES as readonly unknown[]).includes(entry.state))) throw invalid();
  return { capture: parseOutput(JSON.stringify(capture), request), extras: { readings: proposed, readingMoves, pending } as unknown as KnowledgeFormationExtras };
}

/** Composed only with the capture's accounted client (the provider module). One call per formation, zero retries. */
export class BrainKnowledgeFormationProvider implements KnowledgeFormationProvider {
  constructor(
    private readonly config: PersonalUnderstandingCaptureBrainConfig,
    private readonly client: StructuredBrainClient,
  ) {}

  async form(request: PersonalUnderstandingCaptureRequestV3, readings: readonly FormationKnownReading[]): Promise<KnowledgeFormationOutput> {
    // Formation reads a message: the backfill-only request stays the capture's.
    if (!validRequest(request) || request.currentUserText === null || readings.length > MAX_FORMATION_KNOWN_READINGS ||
        readings.some((reading) => !READING_HANDLE.test(reading.handle))) throw new PersonalUnderstandingCaptureProviderError('INVALID_STRUCTURED_OUTPUT');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await this.client.complete({
        instructions: formationInstructions(request),
        schema: formationSchema(request, readings),
        data: `<personal_understanding_data>${escapeBrainData(formationData(request, readings))}</personal_understanding_data>`,
        maxTokens: this.config.maxOutputTokens,
      }, { timeout: this.config.timeoutMs, maxRetries: 0, signal: controller.signal });
      return parseFormation(response.content, request, readings);
    } catch (error) {
      if (error instanceof PersonalUnderstandingCaptureProviderError) throw error;
      if (isBrainProviderNotCovered(error)) throw new PersonalUnderstandingCaptureProviderError('PROVIDER_NOT_COVERED');
      if (controller.signal.aborted || isBrainTimeout(error)) throw new PersonalUnderstandingCaptureProviderError('TIMEOUT');
      if (isBrainUnavailable(error)) throw new PersonalUnderstandingCaptureProviderError('UNAVAILABLE');
      throw new PersonalUnderstandingCaptureProviderError('PROVIDER_ERROR');
    } finally {
      clearTimeout(timer);
    }
  }
}
