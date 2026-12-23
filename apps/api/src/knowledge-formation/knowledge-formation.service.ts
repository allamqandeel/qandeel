// ISR-01 ARC 2 / Stage 4, Step 2: Personal Knowledge Formation, ITEM level. One model call for one person turn, in the
// post-response execution's durable UNDERSTANDING_CAPTURE_PROVIDER effect (its claim, attempt fence, recovery and budget
// are the dispatcher's, unchanged). It reads through the capture's own preparation and writes nothing itself: the
// dispatcher hands the verified command to the ONE atomic 0288 command. It never reads a topic.
import { Inject, Injectable } from '@nestjs/common';
import type { BackgroundIntelligenceExecutionContext } from '../background-intelligence/background-intelligence-authority.service';
import { BackgroundIntelligenceEnrichmentService } from '../background-intelligence/background-intelligence-enrichment.service';
import {
  isTransportInterruption, PersonalUnderstandingCaptureService, type PersonalUnderstandingCapturePlan,
} from '../personal-understanding/personal-understanding-capture.service';
import {
  EMPTY_FORMATION, KNOWLEDGE_FORMATION_PROVIDER, MAX_FORMATION_KNOWN_READINGS,
  type FormationKnownReading, type KnowledgeFormationCommand, type KnowledgeFormationProvider,
} from './knowledge-formation.types';
import { pruneFormation, verifyFormation } from './knowledge-formation.verifier';

export interface KnowledgeFormationPlan {
  readonly capture: PersonalUnderstandingCapturePlan;
  readonly readings: readonly FormationKnownReading[];
}

@Injectable()
export class KnowledgeFormationService {
  constructor(
    private readonly capture: PersonalUnderstandingCaptureService,
    private readonly data: BackgroundIntelligenceEnrichmentService,
    @Inject(KNOWLEDGE_FORMATION_PROVIDER) private readonly provider: KnowledgeFormationProvider,
  ) {}

  /** The capture's own preparation (its pre-screen, voice band, known items, recent turns) plus the person's live Readings. */
  async prepare(context: BackgroundIntelligenceExecutionContext, currentUserContent: string, now = new Date()): Promise<KnowledgeFormationPlan | undefined> {
    const capture = await this.capture.prepare(context, currentUserContent, now);
    if (!capture) return undefined;
    if (capture.message === null) return { capture, readings: [] };
    const readings = (await this.data.listReliableActiveHypotheses(context))
      .filter((reading) => reading.origin === 'SYSTEM_GENERATED' && reading.statement.trim().length > 0)
      .slice(0, MAX_FORMATION_KNOWN_READINGS)
      .map((reading, index) => ({ handle: `r${index + 1}`, readingId: reading.id, version: reading.version, status: reading.status,
        statement: reading.statement, attachedEvidenceIds: [...reading.supporting_evidence_ids, ...reading.contradicting_evidence_ids] }));
    return { capture, readings };
  }

  /** The ONE provider call and the server's verification. A deterministic provider failure forms nothing and still completes. */
  async propose(plan: KnowledgeFormationPlan, now = new Date()): Promise<KnowledgeFormationCommand> {
    // A plan with no message to read (backfill, settling, a LOW voice turn) is the capture's, unchanged.
    if (plan.capture.message === null) return { capture: await this.capture.propose(plan.capture, now), formation: EMPTY_FORMATION };
    let output;
    try {
      output = await this.provider.form(this.capture.request(plan.capture), plan.readings);
    } catch (error) {
      if (isTransportInterruption(error)) throw error;
      return { capture: this.capture.unproposed(plan.capture, true), formation: EMPTY_FORMATION };
    }
    const capture = this.capture.verified(plan.capture, output.capture, now);
    // A voice turn moves no Reading and opens no matter below HIGH: what was heard uncertainly is not grounds for either.
    if (plan.capture.voiceBand === 'MEDIUM' || plan.capture.voiceBand === 'LOW') return { capture, formation: EMPTY_FORMATION };
    return { capture, formation: verifyFormation(output.extras, output.capture, capture, { message: plan.capture.message, known: plan.capture.known, readings: plan.readings }) };
  }

  /** The same command without facts about someone else (the database refused a person label): nothing cites what is not written. */
  withoutOtherPeople(command: KnowledgeFormationCommand): KnowledgeFormationCommand {
    const capture = this.capture.withoutOtherPeople(command.capture);
    return { capture, formation: pruneFormation(command.formation, command.capture, capture) };
  }
}
