import { Injectable, Optional } from '@nestjs/common';
import { currentAiUsageAttribution, runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { loadBrainRoleConfig } from '../model-router/brain-provider';
import { escapeBrainData, type StructuredBrainClient } from '../model-router/structured-brain-client';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { TelemetryService } from '../observability/telemetry.service';

/**
 * R3 WP4-A (the Product Owner's decision of 2026-12-31): what is forgotten does not come back, so when Luna's reply read the person's message as a
 * yes to a question that is open about forgetting, Luna is asked once more, by itself, whether it answers that question. Only then: never for an ordinary
 * message, a refusal, a correction, or a request that is carried out directly. She is not told what the reply read. Anything but a plain SETTLED - another
 * answer, a failure, no time - is no agreement: nothing is forgotten and the question stays open. There is no third judgement and no second attempt.
 */
export const FORGETTING_CONSENT_INSTRUCTIONS: string = 'You asked this person whether something you keep of them should be forgotten, and they have just written. Nothing is changed yet, and what is forgotten does not come back. Decide one thing: is their message an answer to that question? SETTLED when they plainly agree to it, in whatever words, also when they speak of something else as well. OPEN when their yes, or their joy, belongs as well or better to something else they say. When you cannot tell, it is OPEN.';

const SCHEMA = Object.freeze({ type: 'object', additionalProperties: false, required: ['decision'], properties: { decision: { enum: ['SETTLED', 'OPEN'], type: 'string' } } });
const BOUNDS = { timeoutMs: 8_000, maxOutputTokens: 32 } as const;
/** How many of the messages right before theirs go along: the question is among them, or is given by its items. */
const EARLIER = 4;

export interface ForgettingConsentQuestion {
  /** What would be forgotten, as the question's items read; empty where no model may be given it now. */
  readonly items: readonly string[];
  /** The conversation as the reply was given it, oldest first, without the person's message. */
  readonly earlier: ReadonlyArray<{ readonly role: 'USER' | 'ASSISTANT'; readonly content: string }>;
  readonly message: string;
}

@Injectable()
export class ForgettingConsentService {
  private client: StructuredBrainClient | undefined;

  constructor(@Optional() private readonly telemetry?: TelemetryService) {}

  /** For the specs: the client in place of the selected brain. */
  static over(client: StructuredBrainClient): ForgettingConsentService {
    const service = new ForgettingConsentService();
    service.client = client;
    return service;
  }

  async agrees(question: ForgettingConsentQuestion): Promise<boolean> {
    let outcome: 'settled' | 'open' | 'failed' = 'failed';
    try {
      this.client ??= createStructuredBrain('FORGETTING_CONSENT', loadBrainRoleConfig(process.env, 'FORGETTING_CONSENT', BOUNDS), 'CONVERSATION_REPLY', productionAiProviderCallAccounting());
      const client = this.client;
      const ask = () => client.complete({
        instructions: FORGETTING_CONSENT_INSTRUCTIONS, schema: SCHEMA, maxTokens: BOUNDS.maxOutputTokens,
        data: `<open_question>${escapeBrainData({
          ...(question.items.length > 0 ? { wouldBeForgotten: question.items } : {}),
          earlier: question.earlier.slice(-EARLIER).map(({ role, content: words }) => ({ from: role === 'USER' ? 'THEM' : 'YOU', words })),
          theirMessage: question.message,
        })}</open_question>`,
      }, { timeout: BOUNDS.timeoutMs, maxRetries: 0, signal: AbortSignal.timeout(BOUNDS.timeoutMs) });
      // It is part of this turn's reply, and is booked as such: the ledger wants a reply's path.
      const turn = currentAiUsageAttribution();
      const { content } = await (turn ? runWithAiUsageAttribution({ ...turn, processingPath: turn.processingPath ?? 'FAST' }, ask) : ask());
      const answer: unknown = JSON.parse(content ?? '');
      const decision = (answer as { decision?: unknown } | null)?.decision;
      outcome = decision === 'SETTLED' ? 'settled' : decision === 'OPEN' ? 'open' : 'failed';
    } catch { /* no agreement */ }
    this.telemetry?.recordOperationalOutcome('FORGETTING_CONSENT', 'decide', outcome);
    return outcome === 'settled';
  }
}
