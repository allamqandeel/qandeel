import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { UnifiedRetrievalService } from '../hypothesis/unified-retrieval.service';
import { MEMORY_BUDGET_TOKENS, READINGS_BUDGET_TOKENS } from '../intelligence-runtime/integrated-context-budget-contract';
import { PersonalReplyKnowledgeService, type PersonalKnowledgeSupply } from '../memory/personal-reply-knowledge.service';
import { LivingKnowledgeService } from '../unified/living-knowledge.service';
import { unifiedWorkerEnabled } from '../unified/unified-switch';
import type { PersonalKnowledgeTurn, PersonalReplyKnowledgeSupply, SuppliedPersonalKnowledge } from './personal-reply-request.types';

/**
 * The knowledge supply of the ONE Personal request builder: the turn's one query vector (shared with whatever else the turn
 * searches) and the one supply that text, voice notes and calls hold per conversation. It decides nothing.
 */
@Injectable()
export class PersonalReplyKnowledgeAdapter implements PersonalReplyKnowledgeSupply {
  constructor(private readonly knowledge: PersonalReplyKnowledgeService, private readonly retrieval: UnifiedRetrievalService,
    @Optional() private readonly living?: LivingKnowledgeService) {}

  async supply(turn: PersonalKnowledgeTurn): Promise<SuppliedPersonalKnowledge> {
    const query = this.retrieval.queryFor(turn.userId, turn.turnId, turn.content);
    // ISR-01 Stage 5, Steps 2-3: the unified path, for a person it is on for, in a process that hosts it.
    if (this.living && unifiedWorkerEnabled()) {
      const supplied = await this.living.supply(turn, query);
      if (supplied !== null) return supplied;
    }
    const supply = await this.knowledge.supply({
      userId: turn.userId, sessionId: turn.sessionId, turnText: turn.content, query,
      // No answer about coverage is a no.
      covered: turn.covered ?? Promise.resolve(false), budgetTokens: MEMORY_BUDGET_TOKENS, understandingBudgetTokens: READINGS_BUDGET_TOKENS,
      ...(turn.timeZone !== undefined ? { timeZone: turn.timeZone } : {}),
    });
    if (supply.outcome === 'UNAVAILABLE') throw new ServiceUnavailableException('PERSONAL_KNOWLEDGE_UNAVAILABLE');
    return this.supplied(supply);
  }

  private supplied(supply: PersonalKnowledgeSupply): SuppliedPersonalKnowledge {
    return {
      knowledge: supply.knowledge, overflow: supply.overflow.flat(), together: supply.together, saidIn: supply.saidIn, handles: supply.handles,
      // The assembler admitted these from the overflow: they were sent, so the conversation holds them too.
      borrowed: (handles) => this.knowledge.borrow(supply, handles),
    };
  }
}
