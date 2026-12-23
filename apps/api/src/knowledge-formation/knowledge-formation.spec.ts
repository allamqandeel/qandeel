import { PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS, captureInstructions } from '../personal-understanding/brain-personal-understanding-capture.provider';
import { asSaid } from '../personal-understanding/personal-understanding-semantic.verifier';
import {
  PERSONAL_UNDERSTANDING_CAPTURE_SCHEMA_VERSION_V3, PersonalUnderstandingCaptureProviderError,
  type PersonalUnderstandingCaptureCommandV3, type PersonalUnderstandingCaptureOutputV3, type PersonalUnderstandingCaptureRequestV3, type UnderstandingKnownItem,
} from '../personal-understanding/personal-understanding.types';
import { BrainKnowledgeFormationProvider, KNOWLEDGE_FORMATION_INSTRUCTIONS, KNOWLEDGE_FORMATION_TURN_TIMEOUT_MS, formationData, formationInstructions, splitFormation } from './brain-knowledge-formation.provider';
import { KnowledgeFormationService } from './knowledge-formation.service';
import { EMPTY_FORMATION, type FormationKnownReading, type KnowledgeFormationExtras } from './knowledge-formation.types';
import { pruneFormation, standingTarget, verifyFormation } from './knowledge-formation.verifier';

const K1 = '11111111-1111-4111-8111-111111111111';
const K2 = '22222222-2222-4222-8222-222222222222';
const R1 = '33333333-3333-4333-8333-333333333333';
const N1 = '44444444-4444-4444-8444-444444444444';
const N2 = '55555555-5555-4555-8555-555555555555';
const MESSAGE = 'قدمت على شغل جديد في شركة تانية ومستني الرد. مديري لسه بيتجاهل شغلي.';
const SPAN1 = 'قدمت على شغل جديد في شركة تانية ومستني الرد';
const SPAN2 = 'مديري لسه بيتجاهل شغلي';

const known: UnderstandingKnownItem[] = [
  { handle: 'k1', memoryId: K1, type: 'PERSONAL_FACT', content: 'مديري مش بيقدر شغلي.', subject: 'SELF', personName: null, personRelation: null, temporal: 'CURRENT', ended: false, terms: [] },
  { handle: 'k2', memoryId: K2, type: 'GOAL', content: 'مستني نتيجة التحاليل.', subject: 'SELF', personName: null, personRelation: null, temporal: 'PLANNED', ended: false, terms: [] },
];
const readings: FormationKnownReading[] = [
  { handle: 'r1', readingId: R1, version: 3, status: 'ACTIVE', statement: 'يبدو أن عدم التقدير في الشغل بيدفعه يدور على مكان تاني.', attachedEvidenceIds: [`memory:${K1}`] },
];
const request: PersonalUnderstandingCaptureRequestV3 = {
  schemaVersion: PERSONAL_UNDERSTANDING_CAPTURE_SCHEMA_VERSION_V3, currentUserText: MESSAGE, recentTurns: [], memories: [],
  known: known.map((item) => ({ handle: item.handle, type: item.type, content: item.content, about: 'USER', temporal: item.temporal, ended: item.ended })),
} as PersonalUnderstandingCaptureRequestV3;
const fact = (span: string) => ({ statement: span, span, from: [], owner: 'SELF', ownerBasis: 'IN_SPAN', evidence: null, personName: null, personRelation: null, polarity: 'AFFIRMED',
  modality: 'STATED', temporal: 'CURRENT', type: 'PERSONAL_FACT', slot: null, importance: 'USEFUL', days: null, keys: [] });
const captureOutput = { facts: [fact(SPAN1), fact(SPAN2)], memories: [], context: [], commands: [] } as unknown as PersonalUnderstandingCaptureOutputV3;
const item = (memoryId: string, span: string) => ({ memoryId, type: 'PERSONAL_FACT', content: asSaid(span), importance: 0.6, expiresAt: null, slot: null, temporal: 'CURRENT',
  subject: 'SELF', terms: [], personName: null, personRelation: null });
const command = { items: [item(N1, SPAN1), item(N2, SPAN2)], index: [], reaffirmed: [], ended: [], forget: [], corrections: [], audit: [] } as unknown as PersonalUnderstandingCaptureCommandV3;
const context = { message: MESSAGE, known, readings };
const extras = (over: Partial<KnowledgeFormationExtras>): KnowledgeFormationExtras => ({ readings: [], readingMoves: [], pending: [], ...over });

describe('knowledge formation (ISR-01 Stage 4, Step 2)', () => {
  describe('the call', () => {
    it('keeps the capture instructions byte for byte as the prefix and adds one block', () => {
      expect(formationInstructions(request)).toBe(`${captureInstructions(request)} ${KNOWLEDGE_FORMATION_INSTRUCTIONS}`);
      expect(formationInstructions(request).startsWith(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS)).toBe(true);
    });
    it('sends Readings by handle, standing and statement only: no id, no version, no evidence id', () => {
      const data = JSON.stringify(formationData(readings));
      expect(data).toContain('"knownReadings"');
      expect(data).not.toContain(R1);
      expect(data).not.toContain('version');
    });
    it('extends the capture schema with exactly three required keys and cites handles by enum', async () => {
      const complete = jest.fn().mockResolvedValue({ content: JSON.stringify({ ...captureOutput, readings: [], readingMoves: [], pending: [] }) });
      await new BrainKnowledgeFormationProvider({ timeoutMs: 15_000, maxOutputTokens: 2048 } as never, { complete }).form(request, readings);
      const schema = complete.mock.calls[0][0].schema as { required: string[]; properties: Record<string, { maxItems: number; items: { properties: Record<string, { items?: { enum: string[] }; enum?: string[] }> } }> };
      expect(schema.required).toEqual(['commands', 'context', 'facts', 'memories', 'pending', 'readingMoves', 'readings']);
      expect(schema.properties.readingMoves.maxItems).toBe(1);
      expect(schema.properties.readingMoves.items.properties.handle.enum).toEqual(['r1']);
      expect(schema.properties.readings.items.properties.supports.items?.enum).toEqual(['k1', 'k2', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6']);
    });
    it('parses shape only, and refuses anything outside it', () => {
      const answer = { ...captureOutput, readings: [], readingMoves: [{ handle: 'r1', supports: ['f2'], contradicts: [], standing: 'STRONGER' }], pending: [{ ref: 'f1', state: 'OPEN' }] };
      const parsed = splitFormation(JSON.stringify(answer), readings);
      expect(JSON.parse(parsed.capture)).toEqual(captureOutput);
      expect(parsed.extras.readingMoves[0].standing).toBe('STRONGER');
      const bad = (value: object) => () => splitFormation(JSON.stringify({ ...answer, ...value }), readings);
      expect(bad({ readingMoves: [{ handle: 'r9', supports: [], contradicts: [], standing: 'STRONGER' }, { handle: 'r1', supports: [], contradicts: [], standing: 'MIXED' }] })).toThrow(PersonalUnderstandingCaptureProviderError);
      expect(bad({ pending: [{ ref: 'x1', state: 'OPEN' }] })).toThrow(PersonalUnderstandingCaptureProviderError);
      expect(bad({ readings: [{ statement: 's', type: 'NOPE', domain: 'WORK', supports: ['k1'], contradicts: [] }] })).toThrow(PersonalUnderstandingCaptureProviderError);
      expect(() => splitFormation(JSON.stringify(captureOutput), readings)).toThrow(PersonalUnderstandingCaptureProviderError);
    });
    it('aborts a slow formation at 25 s, not at the capture\'s 15 s, and reports it as the capture\'s TIMEOUT', async () => {
      jest.useFakeTimers();
      try {
        let aborted = false;
        const complete = jest.fn().mockImplementation((_input: unknown, options: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); });
        }));
        const pending = new BrainKnowledgeFormationProvider({ timeoutMs: 15_000, maxOutputTokens: 2048 } as never, { complete }).form(request, readings);
        const outcome = pending.then(() => 'ANSWERED', (error: unknown) => (error as PersonalUnderstandingCaptureProviderError).code ?? String(error));
        await jest.advanceTimersByTimeAsync(15_001);
        expect(aborted).toBe(false);
        await jest.advanceTimersByTimeAsync(10_000);
        expect(aborted).toBe(true);
        await expect(outcome).resolves.toBe('TIMEOUT');
        expect(complete).toHaveBeenCalledTimes(1);
      } finally {
        jest.useRealTimers();
      }
    });
    it('makes one request with the capture bounds and no retry; a backfill-only request is never a formation', async () => {
      const complete = jest.fn().mockResolvedValue({ content: JSON.stringify({ ...captureOutput, readings: [], readingMoves: [], pending: [] }) });
      const provider = new BrainKnowledgeFormationProvider({ timeoutMs: 15_000, maxOutputTokens: 2048 } as never, { complete });
      await provider.form(request, readings);
      expect(complete).toHaveBeenCalledTimes(1);
      expect(complete.mock.calls[0][0].maxTokens).toBe(2048);
      // The capture adapter's own request, widened: its instructions first byte for byte, its data block first, then ours.
      expect(complete.mock.calls[0][0].instructions).toBe(formationInstructions(request));
      expect(complete.mock.calls[0][0].data).toMatch(/^<personal_understanding_data>.*<\/personal_understanding_data><knowledge_formation_data>.*<\/knowledge_formation_data>$/su);
      // An answer key the capture does not know is refused by the capture's own parser, unchanged.
      const extra = jest.fn().mockResolvedValue({ content: JSON.stringify({ ...captureOutput, readings: [], readingMoves: [], pending: [], extra: 1 }) });
      await expect(new BrainKnowledgeFormationProvider({ timeoutMs: 15_000, maxOutputTokens: 2048 } as never, { complete: extra }).form(request, readings)).rejects.toBeInstanceOf(PersonalUnderstandingCaptureProviderError);
      // The formation request's own deadline (25 s); the output budget and the zero retries stay the capture's.
      expect(complete.mock.calls[0][1]).toMatchObject({ timeout: KNOWLEDGE_FORMATION_TURN_TIMEOUT_MS, maxRetries: 0 });
      expect(KNOWLEDGE_FORMATION_TURN_TIMEOUT_MS).toBe(25_000);
      await expect(provider.form({ ...request, currentUserText: null, known: [], memories: [{ handle: 'm1', type: 'PERSONAL_FACT', content: 'x' }] } as never, [])).rejects.toBeInstanceOf(PersonalUnderstandingCaptureProviderError);
      expect(complete).toHaveBeenCalledTimes(1);
    });
  });

  describe('what engineering protects', () => {
    it('resolves handles to verified ids only; evidence is attached once; the standing follows a canonical edge', () => {
      const result = verifyFormation(extras({ readingMoves: [{ handle: 'r1', supports: ['f2', 'k1', 'f2', 'f6'], contradicts: [], standing: 'STRONGER' }] }), captureOutput, command, context);
      expect(result.moves).toEqual([{ readingId: R1, expectedVersion: 3, supporting: [N2], contradicting: [], standing: 'SUPPORTED' }]);
    });
    it('a fact the capture verifier did not keep is never cited, and a move that then moves nothing is dropped', () => {
      const lean = { ...command, items: [command.items[0]] } as PersonalUnderstandingCaptureCommandV3;
      expect(verifyFormation(extras({ readingMoves: [{ handle: 'r1', supports: ['f2'], contradicts: [], standing: 'UNCHANGED' }] }), captureOutput, lean, context)).toEqual(EMPTY_FORMATION);
    });
    it('a known item the same command forgets, ends or corrects is never cited', () => {
      const forgetting = { ...command, forget: [K2] } as PersonalUnderstandingCaptureCommandV3;
      const result = verifyFormation(extras({ pending: [{ ref: 'k2', state: 'RESOLVED' }], readings: [{ statement: 'قراءة', type: 'SITUATIONAL', domain: 'WORK', supports: ['k2'], contradicts: [] }] }), captureOutput, forgetting, context);
      expect(result).toEqual(EMPTY_FORMATION);
    });
    it('forms a Reading only on resolvable support, with a server id, and never one that restates a known Reading', () => {
      const result = verifyFormation(extras({ readings: [
        { statement: 'يبدو أنه بدأ ياخد خطوة فعلية للخروج من شغله الحالي.', type: 'SITUATIONAL', domain: 'WORK', supports: ['f1', 'k1'], contradicts: [] },
        { statement: readings[0].statement, type: 'SITUATIONAL', domain: 'WORK', supports: ['f1'], contradicts: [] },
      ] }), captureOutput, command, context);
      expect(result.readings).toHaveLength(1);
      expect(result.readings[0]).toMatchObject({ supporting: [N1, K1], contradicting: [], type: 'SITUATIONAL', domain: 'WORK' });
      expect(result.readings[0].id).toMatch(/^[0-9a-f-]{36}$/u);
    });
    it('refuses a Reading that names a sensitive matter the person did not state', () => {
      const result = verifyFormation(extras({ readings: [{ statement: 'He probably has depression.', type: 'INTERPRETIVE', domain: 'GENERAL', supports: ['f1', 'f2'], contradicts: [] }] }), captureOutput, command, context);
      expect(result.readings).toEqual([]);
    });
    it('a matter opens on a fact of this message and closes on something known, never the reverse', () => {
      const result = verifyFormation(extras({ pending: [{ ref: 'f1', state: 'OPEN' }, { ref: 'k2', state: 'RESOLVED' }, { ref: 'k1', state: 'OPEN' }, { ref: 'f2', state: 'DROPPED' }, { ref: 'f1', state: 'OPEN' }] }), captureOutput, command, context);
      expect(result).toMatchObject({ pendingOpen: [N1], pendingResolved: [K2], pendingDropped: [] });
    });
    it('maps a standing onto the 0036 edges, or moves nothing', () => {
      expect(standingTarget('ACTIVE', 'STRONGER')).toBe('SUPPORTED');
      expect(standingTarget('SUPPORTED', 'STRONGER')).toBeNull();
      expect(standingTarget('WEAK', 'STRONGER')).toBe('ACTIVE');
      expect(standingTarget('MIXED', 'WEAKER')).toBe('WEAK');
      expect(standingTarget('SUPPORTED', 'NO_LONGER_HOLDS')).toBe('RETIRED');
      expect(standingTarget('ACTIVE', 'UNCHANGED')).toBeNull();
    });
    it('prunes every citation of a Memory the reduced command will not write', () => {
      const formation = { readings: [{ id: R1, statement: 's', type: 'SITUATIONAL' as const, domain: 'WORK' as const, supporting: [N2], contradicting: [] }],
        moves: [{ readingId: R1, expectedVersion: 3, supporting: [N2], contradicting: [], standing: null }, { readingId: K1, expectedVersion: 1, supporting: [N1], contradicting: [], standing: null }],
        pendingOpen: [N1, N2], pendingResolved: [K2], pendingDropped: [] };
      const after = { ...command, items: [command.items[0]] } as PersonalUnderstandingCaptureCommandV3;
      expect(pruneFormation(formation, command, after)).toEqual({ readings: [], moves: [formation.moves[1]], pendingOpen: [N1], pendingResolved: [K2], pendingDropped: [] });
    });
  });

  describe('the service', () => {
    const plan = { message: MESSAGE, backlog: [], settle: [], current: [], known, recentTurns: [] };
    const capture = (over: object = {}) => ({ prepare: jest.fn().mockResolvedValue(plan), propose: jest.fn(), request: jest.fn().mockReturnValue(request),
      verified: jest.fn().mockReturnValue(command), unproposed: jest.fn().mockReturnValue({ ...command, items: [] }), withoutOtherPeople: jest.fn(), ...over });
    const data = { listReliableActiveHypotheses: jest.fn().mockResolvedValue([
      { id: R1, version: 3, status: 'ACTIVE', origin: 'SYSTEM_GENERATED', statement: readings[0].statement, supporting_evidence_ids: [`memory:${K1}`], contradicting_evidence_ids: [] },
      { id: K2, version: 1, status: 'ACTIVE', origin: 'USER_PROPOSED', statement: 'mine', supporting_evidence_ids: [], contradicting_evidence_ids: [] }]) };
    const answer = { capture: captureOutput, extras: extras({ readingMoves: [{ handle: 'r1', supports: ['f2'], contradicts: [], standing: 'STRONGER' }], pending: [{ ref: 'f1', state: 'OPEN' }] }) };

    it('prepares the capture plan plus the system Readings only, and makes ONE provider call', async () => {
      const provider = { form: jest.fn().mockResolvedValue(answer) };
      const service = new KnowledgeFormationService(capture() as never, data as never, provider);
      const prepared = await service.prepare({} as never, MESSAGE);
      expect(prepared?.readings).toEqual(readings);
      const formed = await service.propose(prepared!);
      expect(provider.form).toHaveBeenCalledTimes(1);
      expect(formed.formation.moves).toEqual([{ readingId: R1, expectedVersion: 3, supporting: [N2], contradicting: [], standing: 'SUPPORTED' }]);
      expect(formed.formation.pendingOpen).toEqual([N1]);
    });
    it('a plan with no message is the capture, unchanged: no formation call, no Readings read', async () => {
      const own = capture({ prepare: jest.fn().mockResolvedValue({ ...plan, message: null, known: [] }), propose: jest.fn().mockResolvedValue(command) });
      const provider = { form: jest.fn() };
      const reads = { listReliableActiveHypotheses: jest.fn() };
      const service = new KnowledgeFormationService(own as never, reads as never, provider);
      const formed = await service.propose((await service.prepare({} as never, MESSAGE))!);
      expect(provider.form).not.toHaveBeenCalled();
      expect(reads.listReliableActiveHypotheses).not.toHaveBeenCalled();
      expect(formed).toEqual({ capture: command, formation: EMPTY_FORMATION });
    });
    it('a deterministic provider failure forms nothing and still completes; a transport interruption propagates for recovery', async () => {
      const failing = new KnowledgeFormationService(capture() as never, data as never, { form: jest.fn().mockRejectedValue(new PersonalUnderstandingCaptureProviderError('INVALID_STRUCTURED_OUTPUT')) });
      expect((await failing.propose({ capture: plan as never, readings })).formation).toEqual(EMPTY_FORMATION);
      const interrupted = new KnowledgeFormationService(capture() as never, data as never, { form: jest.fn().mockRejectedValue(new PersonalUnderstandingCaptureProviderError('TIMEOUT')) });
      await expect(interrupted.propose({ capture: plan as never, readings })).rejects.toBeInstanceOf(PersonalUnderstandingCaptureProviderError);
    });
    it('a voice turn below HIGH keeps the capture and forms nothing further', async () => {
      const service = new KnowledgeFormationService(capture() as never, data as never, { form: jest.fn().mockResolvedValue(answer) });
      expect((await service.propose({ capture: { ...plan, voiceBand: 'MEDIUM' } as never, readings })).formation).toEqual(EMPTY_FORMATION);
    });
  });
});
