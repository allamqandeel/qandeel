import { ConversationUnitCommitmentService } from './conversation-unit-commitment.service';
import {
  CU_BOUNDARY_EVALUATOR_VERSION,
  CU_COMMITMENT_POLICY_VERSION,
  CommitmentRejectedError,
  type CommitmentSource,
} from './conversation-unit.types';
import { codePointLength, sliceByCodePoints } from './cu-anchor-mapper';
import { CU_SEGMENTATION_PROMPT_VERSION } from './cu-segmentation-provider.config';
import { FakeCuSegmentationProvider } from './fake-cu-segmentation.provider';

const E1 = 'أنا سبت الشغل امبارح. وبالمناسبة أحمد كلمني. ممكن نرجع لموضوع السفر؟';
const E9 = 'فاهمك، بس مش مقتنع إن ده السبب.';

const SOURCE: CommitmentSource = {
  sessionId: '33333333-3333-4333-8333-333333333333',
  userId: '44444444-4444-4444-8444-444444444444',
  turnId: '55555555-5555-4555-8555-555555555555',
  role: 'USER',
  status: 'COMPLETED',
  channel: 'TEXT',
  content: E1,
  sourceFrontier: 0,
};

const ids = (...values: string[]) => {
  let index = 0;
  return () => values[index++] ?? `99999999-9999-4999-8999-${String(index).padStart(12, '0')}`;
};

const service = (provider: FakeCuSegmentationProvider) =>
  new ConversationUnitCommitmentService(provider, 'OPENAI', 'gpt-5-mini');

const rejection = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof CommitmentRejectedError) return error.reason;
    throw error;
  }
  throw new Error('expected a commitment rejection');
};

/**
 * INTEL-RECOVERY-01: a segmentation that cannot be used commits the turn as ONE whole-turn unit from the frontier, and
 * reports the content-free cause. Returns that cause.
 */
const wholeTurn = async (provider: FakeCuSegmentationProvider, source: CommitmentSource = SOURCE): Promise<string> => {
  const causes: string[] = [];
  const batch = await service(provider).evaluate(source, { onWholeTurn: (cause) => causes.push(cause) });
  expect(batch.units).toHaveLength(1);
  expect(batch.units[0].spanStart).toBe(source.sourceFrontier);
  expect(batch.units[0].spanEnd).toBe(codePointLength(source.content));
  expect(causes).toHaveLength(1);
  return causes[0];
};

describe('committed CU constitution', () => {
  it('turns one completed turn into multiple independently addressable units (Stage 1.2 E1)', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([
      { text: 'أنا سبت الشغل امبارح.', occurrence: 1 },
      { text: 'وبالمناسبة أحمد كلمني.', occurrence: 1 },
      { text: 'ممكن نرجع لموضوع السفر؟', occurrence: 1 },
    ]);
    const batch = await service(provider).evaluate(SOURCE, {
      batchId: '66666666-6666-4666-8666-666666666666',
      newUnitId: ids('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
    });

    expect(batch.units).toHaveLength(3);
    expect(batch.units.map((unit) => sliceByCodePoints(E1, { start: unit.spanStart, end: unit.spanEnd }))).toEqual([
      'أنا سبت الشغل امبارح.',
      'وبالمناسبة أحمد كلمني.',
      'ممكن نرجع لموضوع السفر؟',
    ]);
    expect(batch.evaluatorVersion).toBe(CU_BOUNDARY_EVALUATOR_VERSION);
    expect(batch.policyVersion).toBe(CU_COMMITMENT_POLICY_VERSION);
    expect(batch.segmentationPromptVersion).toBe(CU_SEGMENTATION_PROMPT_VERSION);
  });

  it('carries no wording, role, speaker state, modality, digest, ordinal, SP or fingerprint to the database', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([{ text: E1, occurrence: 1 }]);
    const batch = await service(provider).evaluate(SOURCE);
    expect(Object.keys(batch.units[0]).sort()).toEqual(['spanEnd', 'spanStart', 'unitId']);
    expect(JSON.stringify(batch)).not.toMatch(
      /committedText|committed_text|sourceRole|source_role|speakerState|speaker_state|modality|sha256|digest|ordinal|fingerprint|sessionPosition|liveHead/u,
    );
  });

  it('keeps a multi-function contribution as one unit (Stage 1.2 CU-04 / E9)', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([
      { text: 'فاهمك،', occurrence: 1 },
      { text: 'بس مش مقتنع إن ده السبب.', occurrence: 1 },
    ]);
    const batch = await service(provider).evaluate({ ...SOURCE, content: E9 });
    // Acknowledgment and challenge are two contributions, not four labelled copies.
    expect(batch.units).toHaveLength(2);
    expect(new Set(batch.units.map((unit) => unit.unitId)).size).toBe(2);
  });

  it('accepts the legal zero-CU result without inventing a unit', async () => {
    const batch = await service(FakeCuSegmentationProvider.withAnchors([])).evaluate(SOURCE);
    expect(batch.units).toEqual([]);
  });

  it('is reusable for a retry: the same prepared batch keeps its identities', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([{ text: E1, occurrence: 1 }]);
    const batch = await service(provider).evaluate(SOURCE, {
      batchId: '77777777-7777-4777-8777-777777777777',
      newUnitId: ids('dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
    });
    expect(batch.batchId).toBe('77777777-7777-4777-8777-777777777777');
    expect(batch.units[0].unitId).toBe('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
  });
});

// FIX-T03A1-01 end to end: a later forward batch whose single unit names a
// repetition beyond the batch cardinality is a legitimate commitment candidate.
describe('high occurrence indexes survive the whole evaluator (FIX-T03A1-01)', () => {
  const PHRASE = 'أحمد كلمني.';
  const SEVENTY = Array.from({ length: 70 }, () => PHRASE).join(' ');
  const stride = codePointLength(PHRASE) + 1;
  const startOfOccurrence = (n: number) => (n - 1) * stride;

  it('evaluates a single-unit batch at occurrence 65 after a frontier past the 64th', async () => {
    const frontier = startOfOccurrence(64) + codePointLength(PHRASE);
    const provider = FakeCuSegmentationProvider.withAnchors([{ text: PHRASE, occurrence: 65 }]);
    const batch = await service(provider).evaluate({ ...SOURCE, content: SEVENTY, sourceFrontier: frontier });

    expect(batch.units).toHaveLength(1);
    expect(batch.units[0].spanStart).toBe(startOfOccurrence(65));
    expect(batch.units[0].spanStart).toBeGreaterThanOrEqual(frontier);
    expect(sliceByCodePoints(SEVENTY, { start: batch.units[0].spanStart, end: batch.units[0].spanEnd })).toBe(PHRASE);
    // The provider was asked for at most 64 UNITS; that never bounded the
    // occurrence it was allowed to name.
    expect(provider.requests[0].maxUnits).toBe(64);
  });

  it('never commits an occurrence the source cannot support (RE-ANCHORED: the whole turn is kept instead)', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([{ text: PHRASE, occurrence: 71 }]);
    expect(await wholeTurn(provider, { ...SOURCE, content: SEVENTY })).toBe('SEGMENTATION_OCCURRENCE_OUT_OF_RANGE');
  });
});

describe('eligibility gate (the four INPUT-01 conditions, fail-fast)', () => {
  it('refuses provisional, cancelled, failed and superseded source', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([{ text: E1, occurrence: 1 }]);
    for (const status of ['RECEIVED', 'GENERATING', 'STREAMING', 'CANCELLED', 'FAILED', 'SUPERSEDED']) {
      expect(await rejection(service(provider).evaluate({ ...SOURCE, status }))).toBe('SOURCE_TURN_NOT_COMMITTABLE');
    }
    expect(provider.requests).toHaveLength(0);
  });

  it('refuses a SYSTEM source turn', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([]);
    expect(await rejection(service(provider).evaluate({ ...SOURCE, role: 'SYSTEM' }))).toBe('UNSUPPORTED_SOURCE_ROLE');
    expect(provider.requests).toHaveLength(0);
  });

  it('refuses a non-TEXT modality', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([]);
    expect(await rejection(service(provider).evaluate({ ...SOURCE, channel: 'VOICE' }))).toBe(
      'UNSUPPORTED_SOURCE_MODALITY',
    );
    expect(provider.requests).toHaveLength(0);
  });
});

// RE-ANCHORED (INTEL-RECOVERY-01, the Product Owner's "intelligence freedom" review, 2026-12-02): the rule "never
// collapse a turn to one CU" made a malformed or misplaced segmentation discard what the person said. An outage is still
// retryable and commits nothing; an unusable segmentation now keeps the whole turn as one unit. Invented wording is still
// never committed: the unit is the person's own text, never the provider's.
describe('fail-closed outage, whole-turn recovery', () => {
  it('commits nothing when the provider is unreachable or slow (retryable)', async () => {
    for (const failure of ['UNAVAILABLE', 'TIMEOUT', 'PROVIDER_ERROR'] as const) {
      expect(await rejection(service(FakeCuSegmentationProvider.failing(failure)).evaluate(SOURCE))).toBe(
        'SEGMENTATION_UNAVAILABLE',
      );
    }
  });

  it('keeps the whole turn when the answer is malformed', async () => {
    expect(await wholeTurn(FakeCuSegmentationProvider.failing('INVALID_STRUCTURED_OUTPUT'))).toBe('SEGMENTATION_INVALID_OUTPUT');
  });

  it('never commits invented wording: a paraphrase keeps the whole turn in the speaker words', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([{ text: 'I left my job yesterday', occurrence: 1 }]);
    expect(await wholeTurn(provider)).toBe('SEGMENTATION_NON_EXTRACTIVE_ANCHOR');
  });

  it('keeps the whole turn for out-of-order anchors', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([
      { text: 'ممكن نرجع لموضوع السفر؟', occurrence: 1 },
      { text: 'أنا سبت الشغل امبارح.', occurrence: 1 },
    ]);
    expect(await wholeTurn(provider)).toBe('SEGMENTATION_ANCHOR_BEFORE_CURSOR');
  });

  it('applies the committed source frontier: the whole-turn unit starts at it, never before', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([{ text: 'أنا سبت الشغل امبارح.', occurrence: 1 }]);
    const frontier = codePointLength('أنا سبت الشغل امبارح.');
    expect(await wholeTurn(provider, { ...SOURCE, sourceFrontier: frontier })).toBe('SEGMENTATION_ANCHOR_BEFORE_CURSOR');
  });

  it('PROVIDER_FREE asks no provider and keeps the whole turn', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([{ text: 'أنا سبت الشغل امبارح.', occurrence: 1 }]);
    const causes: string[] = [];
    const batch = await service(provider).evaluate(SOURCE, { mode: 'PROVIDER_FREE', onWholeTurn: (c) => causes.push(c) });
    expect(provider.requests).toHaveLength(0);
    expect(batch.units).toHaveLength(1);
    expect(causes).toEqual(['PROVIDER_FREE']);
  });

  it('permits a later suffix evaluation after the frontier', async () => {
    const provider = FakeCuSegmentationProvider.withAnchors([{ text: 'ممكن نرجع لموضوع السفر؟', occurrence: 1 }]);
    const frontier = codePointLength('أنا سبت الشغل امبارح.');
    const batch = await service(provider).evaluate({ ...SOURCE, sourceFrontier: frontier });
    expect(batch.units[0].spanStart).toBeGreaterThanOrEqual(frontier);
  });
});
