import { Injectable } from '@nestjs/common';
import type { ModelRouterContextMessage } from '../model-router/model-router.types';
import type { ContextBuilder } from './context-builder.types';
import { callRetrievalTerms } from '../voice/call-turn/call-reply';
import { ConversationRepository } from './conversation.repository';
import type { ConversationTurn } from './conversation.types';

/**
 * ISR-01 Stage 5 (CA-S5-07): one read page of the conversation, newest first. It is a transport bound, not a decision about
 * how much Luna may remember: the integrated budget decides by tokens which of these exchanges the reply carries.
 */
export const CONVERSATION_READ_PAGE = 200;

@Injectable()
export class ContextBuilderService implements ContextBuilder {
  constructor(private readonly repository: ConversationRepository) {}

  async build(
    accessToken: string,
    userId: string,
    sourceTurn: ConversationTurn,
  ): Promise<ReadonlyArray<ModelRouterContextMessage>> {
    const recentExchanges = await this.repository.findRecentAuthoritativeExchanges(
      accessToken,
      sourceTurn.session_id,
      userId,
      sourceTurn.id,
      CONVERSATION_READ_PAGE,
    );

    const authoritativeExchanges = recentExchanges
      .filter(({ userTurn, assistantTurn }) =>
        userTurn.id !== sourceTurn.id &&
        userTurn.session_id === sourceTurn.session_id &&
        assistantTurn.session_id === sourceTurn.session_id &&
        userTurn.role === 'USER' &&
        assistantTurn.role === 'ASSISTANT' &&
        userTurn.status === 'COMPLETED' &&
        assistantTurn.status === 'COMPLETED' &&
        assistantTurn.source_turn_id === userTurn.id,
      )
      .sort((left, right) =>
        left.userTurn.created_at.localeCompare(right.userTurn.created_at) ||
        left.userTurn.id.localeCompare(right.userTurn.id),
      )
      .slice(-CONVERSATION_READ_PAGE);

    // R3 WP4-B: a conversation longer than the page also offers the exchanges before it that share words with this message. They stand
    // before the page and are only there to be reached back to (`conversationPage`).
    const before = authoritativeExchanges.length < CONVERSATION_READ_PAGE ? []
      : await this.repository.findExchangesSharing(accessToken, sourceTurn.session_id, CONVERSATION_READ_PAGE, callRetrievalTerms(sourceTurn.content));

    return [
      ...before.flatMap(({ user, reply }) => [{ role: 'USER' as const, content: user }, { role: 'ASSISTANT' as const, content: reply }]),
      ...authoritativeExchanges.flatMap(({ userTurn, assistantTurn }) => [
        { role: 'USER' as const, content: userTurn.content },
        // R3 WP3: a reply the person stopped before any of it, or heard nothing of, has no words. The exchange stays whole here; the
        // assembler gives the model the words there are.
        { role: 'ASSISTANT' as const, content: assistantTurn.content },
      ]),
      { role: 'USER' as const, content: sourceTurn.content },
    ];
  }
}
