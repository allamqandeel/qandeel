import { CommitmentRejectedError } from '../conversation-unit/conversation-unit.types';
import { CuSegmentationProviderError } from '../conversation-unit/cu-segmentation-provider.types';
import { heldThreadLayerCode } from '../thread-lifecycle/conversation-thread-lifecycle-establishment.service';
import { ThreadContinuityRejectedError } from '../thread-lifecycle/thread-continuity.types';
import { ThreadEstablishmentRejectedError } from '../thread-establishment/thread-establishment.types';
import { ThreadEstablishmentProviderError } from '../thread-establishment/thread-establishment-provider.types';
import { ThreadContinuityProviderError } from '../thread-lifecycle/thread-continuity-provider.types';
import { FocusResolutionProviderError } from '../conversational-focus/focus-resolution-provider.types';
import { ConversationSemanticIntegrityError, ConversationSemanticUnavailableError } from './conversation-semantic-runtime.types';
import { PROVIDER_FREE_AFTER, diagnosticCodes, providerCodeOf, semanticFailureClass } from './semantic-failure-class';

const unavailable = (cause: unknown) => new ConversationSemanticUnavailableError('PROVIDER_UNAVAILABLE', { cause });
const carried = (code: string) => Object.assign(new CommitmentRejectedError('SEGMENTATION_UNAVAILABLE'), { providerCode: code });

describe('INTEL-RECOVERY-01: provider-neutral failure classes', () => {
  it('separates an unreachable provider, a slow one and one that answered unusably', () => {
    expect(semanticFailureClass(unavailable(carried('UNAVAILABLE')))).toBe('PROVIDER_UNREACHABLE');
    expect(semanticFailureClass(unavailable(carried('TIMEOUT')))).toBe('PROVIDER_TIMEOUT');
    expect(semanticFailureClass(unavailable(carried('PROVIDER_ERROR')))).toBe('PROVIDER_REJECTED');
    expect(semanticFailureClass(unavailable(new CuSegmentationProviderError('TIMEOUT')))).toBe('PROVIDER_TIMEOUT');
    expect(semanticFailureClass(unavailable(new ThreadEstablishmentRejectedError('INVALID_PROMOTION_PATH')))).toBe('PROVIDER_REJECTED');
  });

  it('never reports QANDEEL\'s own input, a moving context, deferral or transport as the provider', () => {
    expect(semanticFailureClass(new ConversationSemanticUnavailableError('SEMANTIC_INPUT_REJECTED'))).toBe('INTERNAL');
    expect(semanticFailureClass(new ConversationSemanticUnavailableError('STALE_CONTEXT_RETRY_EXHAUSTED'))).toBe('STALE');
    expect(semanticFailureClass(new ConversationSemanticUnavailableError('BACKGROUND_CAPACITY_DEFERRED'))).toBe('DEFERRED');
    expect(semanticFailureClass(new ConversationSemanticUnavailableError('FOREGROUND_WORK_DEFERRED'))).toBe('DEFERRED');
    expect(semanticFailureClass(new ConversationSemanticUnavailableError('TRANSPORT_UNAVAILABLE'))).toBe('TRANSPORT');
    expect(semanticFailureClass(new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT'))).toBe('STRUCTURAL');
    expect(semanticFailureClass(new Error('socket hang up'))).toBe('TRANSPORT');
  });

  it('bounds only what more attempts would pay for without helping; an unreachable provider is waited for', () => {
    expect([...PROVIDER_FREE_AFTER].sort()).toEqual(['INTERNAL', 'PROVIDER_REJECTED', 'PROVIDER_TIMEOUT', 'STALE']);
  });

  it('reads the carried provider code through the cause chain, and nothing from an unrelated error', () => {
    expect(providerCodeOf(unavailable(carried('TIMEOUT')))).toBe('TIMEOUT');
    expect(providerCodeOf(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBeNull();
  });

  it('diagnostics hold codes only: words, lower case and duplicates are dropped, at most 64 kept', () => {
    expect(diagnosticCodes(['FOCUS_GROUNDING_PROMOTED', 'كافيه', 'opening a cafe', 'FOCUS_GROUNDING_PROMOTED', 'A B'])).toEqual(['FOCUS_GROUNDING_PROMOTED']);
    expect(diagnosticCodes(Array.from({ length: 100 }, (_, i) => `C${i}`))).toHaveLength(64);
    expect(diagnosticCodes([`WHOLE_TURN_${'X'.repeat(80)}`])[0]).toHaveLength(64);
  });
});

describe('INTEL-RECOVERY-01: an unusable Thread-layer proposal is held, never guessed and never a refusal of the exchange', () => {
  it('holds proposal-shaped rejections and lets input, integrity and outage propagate', () => {
    expect(heldThreadLayerCode(new ThreadEstablishmentRejectedError('INVALID_PROVIDER_PAYLOAD'))).toBe('THREAD_ESTABLISHMENT_HELD_INVALID_PROVIDER_PAYLOAD');
    expect(heldThreadLayerCode(new ThreadEstablishmentRejectedError('UNKNOWN_EVIDENCE_CU'))).toBe('THREAD_ESTABLISHMENT_HELD_UNKNOWN_EVIDENCE_CU');
    expect(heldThreadLayerCode(new ThreadEstablishmentRejectedError('THREAD_PROVIDER_UNAVAILABLE'))).toBeNull();
    expect(heldThreadLayerCode(new ThreadEstablishmentRejectedError('INVALID_EVALUATION_INPUT'))).toBeNull();
    expect(heldThreadLayerCode(new ThreadContinuityRejectedError('INVALID_PROVIDER_PAYLOAD'))).toBe('THREAD_CONTINUITY_HELD_INVALID_PROVIDER_PAYLOAD');
    expect(heldThreadLayerCode(new ThreadContinuityRejectedError('CONTINUITY_PROVIDER_UNAVAILABLE'))).toBeNull();
    expect(heldThreadLayerCode(new ThreadContinuityRejectedError('INVALID_EVALUATION_INPUT'))).toBeNull();
    expect(heldThreadLayerCode(new Error('x'))).toBeNull();
  });
});

describe('INTEL-RECOVERY-01: provider interchangeability (portability)', () => {
  // Every semantic provider port speaks the same neutral code vocabulary; whichever adapter stands behind a port, the
  // class - and so what QANDEEL does next - is decided by the code alone, never by which provider answered.
  const ports = [
    (code: 'UNAVAILABLE' | 'TIMEOUT' | 'INVALID_STRUCTURED_OUTPUT') => new CuSegmentationProviderError(code),
    (code: 'UNAVAILABLE' | 'TIMEOUT' | 'INVALID_STRUCTURED_OUTPUT') => new FocusResolutionProviderError(code),
    (code: 'UNAVAILABLE' | 'TIMEOUT' | 'INVALID_STRUCTURED_OUTPUT') => new ThreadEstablishmentProviderError(code),
    (code: 'UNAVAILABLE' | 'TIMEOUT' | 'INVALID_STRUCTURED_OUTPUT') => new ThreadContinuityProviderError(code),
  ];
  it.each([
    ['UNAVAILABLE', 'PROVIDER_UNREACHABLE'], ['TIMEOUT', 'PROVIDER_TIMEOUT'], ['INVALID_STRUCTURED_OUTPUT', 'PROVIDER_REJECTED'],
  ] as const)('%s classifies as %s behind every port, raw or carried by its rejection', (code, expected) => {
    for (const port of ports) {
      expect(semanticFailureClass(unavailable(port(code)))).toBe(expected);
      expect(semanticFailureClass(unavailable(Object.assign(new Error('rejected'), { providerCode: port(code).code })))).toBe(expected);
    }
  });

  it('the provider-neutral runtime modules import no provider adapter', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('node:fs') as typeof import('node:fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('node:path') as typeof import('node:path');
    const neutral = [
      'live-focus/semantic-failure-class.ts', 'live-focus/conversation-semantic-establishment.service.ts',
      'live-analysis/call-analysis.worker.ts', 'conversational-focus/focus-resolution-proposal-reader.ts',
    ];
    for (const file of neutral) {
      const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
      const imports = [...source.matchAll(/from '([^']+)'/gu)].map((m) => m[1]!);
      expect(imports.filter((i) => /deepseek|openai|anthropic|gemini/iu.test(i))).toEqual([]);
    }
  });
});
