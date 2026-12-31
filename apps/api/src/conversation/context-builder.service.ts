import { Injectable } from '@nestjs/common';
import type { ModelRouterContextMessage } from '../model-router/model-router.types';
import type { ContextBuilder } from './context-builder.types';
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

    return [
      ...authoritativeExchanges.flatMap(({ userTurn, assistantTurn }) => [
        { role: 'USER' as const, content: userTurn.content },
        // R3 WP3: a reply the person stopped before any of it, or heard nothing of, has no words to give the model.
        ...(assistantTurn.content === '' ? [] : [{ role: 'ASSISTANT' as const, content: assistantTurn.content }]),
      ]),
      { role: 'USER' as const, content: sourceTurn.content },
    ];
  }
}
