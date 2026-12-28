// QAN-BL-INTEL-52: what a person ordinarily says is not skipped by the background as a Memory command.
import { interpretMemoryControl } from '../memory/memory-control.interpreter';
import { MemoryWriteEvaluatorService } from '../memory/memory-write-evaluator.service';
import { BackgroundIntelligenceEnrichmentService } from './background-intelligence-enrichment.service';

const SAID = ['مش عايز حاجة. كنت عايز أقولها لحد مش هيعيط', 'أنا مش بعرف أقول لأ للناس، ودي مشكلتي من زمان.', 'مش جايلي نوم. ماما صحتني ٣ مرات، مرتين عشان القطرة ومرة عشان المخدة.', "I don't like my job, I like the people",
  'لأ مش عادي. اشتريت ترمس لوحدي وما عرفتش آكله.'];

describe('INTEL-52: authorized background understanding', () => {
  /** Only what stands between the words and the evidence is under test; the rest of the service is never reached. */
  const enrichment = () => {
    const service = Object.create(BackgroundIntelligenceEnrichmentService.prototype) as BackgroundIntelligenceEnrichmentService;
    const listEligibleEvidence = jest.fn().mockResolvedValue([]);
    Object.assign(service, { assert: () => undefined, evaluator: new MemoryWriteEvaluatorService(), listEligibleEvidence });
    return { service, listEligibleEvidence };
  };
  it.each(SAID)('«%s» goes on to what the person allowed', async (said) => {
    const { service, listEligibleEvidence } = enrichment();
    const { eligibility } = await service.evaluateGenerationEligibility({} as never, said, 'ALLOW');
    expect(listEligibleEvidence).toHaveBeenCalledTimes(1);
    expect(eligibility).toEqual({ status: 'NOT_ELIGIBLE', reason: 'NO_ELIGIBLE_EVIDENCE' });
    await expect(service.evaluateAndWriteMemory({} as never, said, 1)).resolves.not.toMatchObject({ reason: 'MEMORY_CONTROL_COMMAND' });
  });
  it('an explicit request about the Memory is still the foreground\'s alone', async () => {
    const { service, listEligibleEvidence } = enrichment();
    expect(interpretMemoryControl('انسى إني ساكن في أكتوبر')).not.toBeNull();
    expect((await service.evaluateGenerationEligibility({} as never, 'انسى إني ساكن في أكتوبر', 'ALLOW')).eligibility).toEqual({ status: 'NOT_ELIGIBLE', reason: 'NO_TRIGGER' });
    expect(listEligibleEvidence).not.toHaveBeenCalled();
  });
});
