import type { PersonalKnowledgeItem, PersonalReplyKnowledge, ReplyMoment } from './personal-reply-context.types';
import { composeServerGuidance, type ModelRouterContextMessage, type ModelRouterRequest } from './model-router.types';

/**
 * ISR-01 ARC 2 / Stage 5 (CA-S5-01, CA-S5-07) — what a provider is sent, for every reply and by both adapters.
 *
 * The Personal reply (`request.personalReply` present) is rendered in the approved order, stable parts first so the
 * provider can reuse its cached prefix:
 *
 *   instructions   the instruction text and the capabilities, Safety's guidance and Human Intelligence when present,
 *                  then `<about_this_person>`
 *   conversation   whole exchanges, oldest first
 *   data           ONE server item right before the person's message: `<in_play>` and `<now>`
 *   the message    the person's own words, last
 *
 * Everything inside the three containers is DATA, a JSON object per line with `<`, `>` and `&` escaped, so nothing a
 * person ever said can open or close a container. A World reply has no `personalReply` and is rendered exactly as before.
 */
export interface PersonalReplyContext {
  readonly instructionSet: string;
  readonly knowledge: PersonalReplyKnowledge;
  readonly moment: ReplyMoment;
}

export interface RenderedMessage {
  /** DATA: server-supplied information, never a speaker of the conversation (OpenAI `developer`, DeepSeek `system`). */
  readonly role: ModelRouterContextMessage['role'] | 'DATA';
  readonly content: string;
}
export interface RenderedModelRequest {
  readonly instructions: string;
  readonly messages: ReadonlyArray<RenderedMessage>;
}

export const PERSONAL_CONTAINERS = { about: 'about_this_person', inPlay: 'in_play', now: 'now' } as const;

function escaped(value: unknown): string {
  return JSON.stringify(value).replace(/&/g, '\\u0026').replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

function itemsBlock(container: string, items: readonly PersonalKnowledgeItem[]): string {
  return `<${container}>\n${items.map((item) => `${escaped(item)}\n`).join('')}</${container}>`;
}

/** The standing picture as it is appended to the instructions ('' when nothing is held). */
export function renderAboutThisPerson(items: readonly PersonalKnowledgeItem[]): string {
  return items.length === 0 ? '' : `\n\n${itemsBlock(PERSONAL_CONTAINERS.about, items)}`;
}

/** The knowledge in play as it leads the data item ('' when nothing is). */
export function renderInPlay(items: readonly PersonalKnowledgeItem[]): string {
  return items.length === 0 ? '' : `${itemsBlock(PERSONAL_CONTAINERS.inPlay, items)}\n\n`;
}

export function renderMoment(moment: ReplyMoment): string {
  return `<${PERSONAL_CONTAINERS.now}>\n${escaped(moment)}\n</${PERSONAL_CONTAINERS.now}>`;
}

const NO_GUIDANCE = composeServerGuidance({ behavioralGuidance: '' });

/** The Human Intelligence blocks exactly as every reply renders them, without the World replies' integrated charter. */
export function renderHumanIntelligence(humanIntelligence: ModelRouterRequest['humanIntelligence']): string {
  return humanIntelligence ? composeServerGuidance({ behavioralGuidance: '', humanIntelligence }).slice(NO_GUIDANCE.length) : '';
}

/** The Personal instructions before what is known about the person: the part no optional source changes. */
export function renderPersonalCore(request: Pick<ModelRouterRequest, 'behavioralGuidance' | 'safetyGuidance'>): string {
  return request.safetyGuidance
    ? `${request.behavioralGuidance}\n\nSafety guidance for this turn:\n${request.safetyGuidance}`
    : request.behavioralGuidance;
}

export function renderModelRequest(request: ModelRouterRequest): RenderedModelRequest {
  const personal = request.personalReply;
  if (!personal) return { instructions: composeServerGuidance(request), messages: request.context };
  const current = request.context[request.context.length - 1];
  return {
    instructions: renderPersonalCore(request) + renderHumanIntelligence(request.humanIntelligence) + renderAboutThisPerson(personal.knowledge.aboutThisPerson),
    messages: [
      ...request.context.slice(0, -1),
      { role: 'DATA', content: renderInPlay(personal.knowledge.inPlay) + renderMoment(personal.moment) },
      current,
    ],
  };
}
