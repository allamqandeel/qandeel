import { EvidenceService, MAX_ELIGIBLE_EVIDENCE } from '../memory/evidence.service';
import { HypothesisGenerationEligibilityService, hypothesisInputBounded } from './hypothesis-generation-eligibility.service';
import { MAX_HYPOTHESIS_TRIGGER_INPUT_CHARS } from './hypothesis-generation-trigger-classification.types';

// RE-ANCHORED (INTEL-RECOVERY-01, QRE-01 P9, 2026-12-02): eligibility no longer asks a keyword classifier whether a
// message "is a trigger". The earlier cases that mapped NO_TRIGGER / AMBIGUOUS classifier outputs to non-eligibility
// encoded the rejected restriction and are replaced by the structural rules below; reflective intent is the Intent
// model's judgement (see hypothesis-generation-intent-extraction.service.spec.ts, NO_REFLECTIVE_INTENT).
describe('HypothesisGenerationEligibilityService', () => {
  let evidence: jest.Mocked<EvidenceService>;
  let service: HypothesisGenerationEligibilityService;

  const eligibleEvidence = { evidenceId: 'memory:10000000-0000-4000-8000-000000000001' };

  beforeEach(() => {
    evidence = { listEligibleForUser: jest.fn().mockResolvedValue([eligibleEvidence]) } as never;
    service = new HypothesisGenerationEligibilityService(evidence);
  });

  it('is eligible for ALLOW + a bounded message + canonical eligible Evidence, in any phrasing or dialect', async () => {
    for (const text of ['Why do I repeat this?', 'هو أنا ليه كل ما أقرب من حد بحس إني عايز أهرب؟', 'I keep thinking about the café idea']) {
      await expect(service.evaluate('user', 'token', text, 'ALLOW')).resolves.toEqual({ status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' });
    }
    expect(evidence.listEligibleForUser).toHaveBeenCalledWith('user', 'token');
  });

  it('rejects when no eligible Evidence exists', async () => {
    evidence.listEligibleForUser.mockResolvedValue([]);
    await expect(service.evaluate('user', 'token', 'Why do I repeat this?', 'ALLOW')).resolves.toEqual({
      status: 'NOT_ELIGIBLE', reason: 'NO_ELIGIBLE_EVIDENCE',
    });
  });

  it('keeps only structural text bounds: empty, or longer than the Intent input bound', async () => {
    await expect(service.evaluate('user', 'token', '   ', 'ALLOW')).resolves.toEqual({ status: 'NOT_ELIGIBLE', reason: 'NO_TRIGGER' });
    await expect(service.evaluate('user', 'token', 'x'.repeat(MAX_HYPOTHESIS_TRIGGER_INPUT_CHARS + 1), 'ALLOW'))
      .resolves.toEqual({ status: 'NOT_ELIGIBLE', reason: 'INPUT_BOUND_EXCEEDED' });
    expect(hypothesisInputBounded('x'.repeat(MAX_HYPOTHESIS_TRIGGER_INPUT_CHARS))).toBeNull();
  });

  it.each(['GUIDED', 'BLOCK'] as const)('makes %s safety-ineligible without reading Evidence', async (disposition) => {
    await expect(service.evaluate('user', 'token', 'sensitive text', disposition)).resolves.toEqual({
      status: 'NOT_ELIGIBLE', reason: 'SAFETY_INELIGIBLE',
    });
    expect(evidence.listEligibleForUser).not.toHaveBeenCalled();
  });

  it('fails closed when the Evidence read fails or violates its bounded projection invariant', async () => {
    evidence.listEligibleForUser.mockRejectedValueOnce(new Error('read failed'));
    await expect(service.evaluate('user', 'token', 'text', 'ALLOW')).resolves.toEqual({ status: 'NOT_ELIGIBLE', reason: 'EVALUATION_FAILED' });

    evidence.listEligibleForUser.mockResolvedValueOnce(Array.from({ length: MAX_ELIGIBLE_EVIDENCE + 1 }, (_, index) => ({ evidenceId: `memory:${index}` })) as never);
    await expect(service.evaluate('user', 'token', 'text', 'ALLOW')).resolves.toEqual({ status: 'NOT_ELIGIBLE', reason: 'EVALUATION_FAILED' });
  });

  it('does not copy Evidence content or identifiers into the result', async () => {
    const result = await service.evaluate('user', 'token', 'Why do I repeat this?', 'ALLOW');
    expect(JSON.stringify(result)).not.toContain('memory:');
    expect(Object.keys(result)).toEqual(['status', 'reason']);
  });

  it('returns the bounded Evidence projection and MODEL_JUDGED for eligible orchestration reuse', async () => {
    const result = await service.evaluateWithContext('user', 'token', 'Why do I repeat this?', 'ALLOW');
    expect(result).toEqual({
      eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
      triggerClassification: { classification: 'TRIGGER', reason: 'MODEL_JUDGED' },
      eligibleEvidence: [eligibleEvidence],
    });
    expect(evidence.listEligibleForUser).toHaveBeenCalledTimes(1);
  });
});

describe('INTEL-RECOVERY-01 supersession: the keyword trigger classifier is retired', () => {
  it('no longer exists, and nothing imports it', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('node:fs') as typeof import('node:fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('node:path') as typeof import('node:path');
    const retired = ['hypothesis-generation-trigger', 'classification.service'].join('-');
    expect(fs.existsSync(path.join(__dirname, `${retired}.ts`))).toBe(false);
    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts') && fs.readFileSync(full, 'utf8').includes(retired)) offenders.push(full);
      }
    };
    walk(path.join(__dirname, '..'));
    expect(offenders).toEqual([]);
  });
});
