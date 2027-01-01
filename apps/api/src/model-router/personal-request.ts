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
 *   conversation   whole exchanges, oldest first (unified path: what a message brought stands right before it, in `<in_play>`)
 *   data           ONE server item right before the person's message: `<told_earlier>` (only in a conversation longer than its room),
 *                  `<in_play>` and `<now>`
 *   the message    the person's own words, last
 *
 * Everything inside the containers is DATA. What is known is one readable line an item (`knowledgeLine`); the moment is
 * a JSON object. `<` and `>` are escaped in both, so nothing a person ever said can open or close a container. A World reply has no `personalReply` and is rendered exactly as before.
 */
export interface PersonalReplyContext {
  readonly instructionSet: string;
  readonly knowledge: PersonalReplyKnowledge;
  /** What earlier messages brought: `at` is the index in the request's context of the message it stands right before. */
  readonly placed?: ReadonlyArray<{ readonly at: number; readonly items: readonly PersonalKnowledgeItem[] }>;
  /** Exchanges from before the conversation shown, that the person's message may be reaching back to; oldest first. */
  readonly toldEarlier?: ReadonlyArray<ToldEarlier>;
  /** The conversation is longer than its room: only this many of its newest exchanges may have knowledge beside them, which leaves with the next reply. */
  readonly passing?: number;
  readonly moment: ReplyMoment;
}
export interface ToldEarlier { readonly they: string; readonly you: string }

export interface RenderedMessage {
  /** DATA: server-supplied information, never a speaker of the conversation (OpenAI `developer`, DeepSeek `system`). */
  readonly role: ModelRouterContextMessage['role'] | 'DATA';
  readonly content: string;
}
export interface RenderedModelRequest {
  readonly instructions: string;
  /**
   * Personal reply only: `instructions` in its parts, `prefix.join('') === instructions`. The first changes only with the
   * person's preferences and availability, the second with what is held as central: an adapter whose provider reuses a
   * marked prefix marks the end of each.
   */
  readonly prefix?: readonly [string, string];
  /**
   * Personal reply only: the two earlier messages of the person (indexes) up to which the next reply repeats this request; the older one is
   * where the request before this one ended them.
   */
  readonly repeatedTo?: readonly number[];
  readonly messages: ReadonlyArray<RenderedMessage>;
}

export const PERSONAL_CONTAINERS = { about: 'about_this_person', inPlay: 'in_play', now: 'now', toldEarlier: 'told_earlier' } as const;

function escaped(value: unknown): string {
  return JSON.stringify(value).replace(/&/g, '\\u0026').replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

/** One line of text whatever the words held, so an item can neither end its line nor look like another one. */
const inline = (text: string): string => text.replace(/[\s\u0000-\u001F\u007F-\u009F]+/gu, ' ').trim()
  .replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

/**
 * One item as a readable line: `handle date [what is not the ordinary case]: the statement`. The ordinary case - the person
 * wrote it, about themselves, and it holds now - needs no words; everything else is said in words. All of it stands BEFORE
 * the statement and is the server's, so nothing inside a statement can pass for it.
 */
export function knowledgeLine(item: PersonalKnowledgeItem): string {
  const person = item.person === undefined ? undefined : inline(item.person).replace(/[[\]:;]/gu, ' ');
  const notes = [
    item.about === 'SOMEONE_ELSE' ? `about ${person ?? 'someone else'}` : item.about === 'NOT_RECORDED' ? 'whom it is about is not recorded' : '',
    item.kind === 'HEARD' ? (item.confirmed ? 'heard, then confirmed in writing' : 'heard') : '',
    item.kind === 'UNDERSTANDING' ? `your understanding${item.rests?.length ? `, from ${item.rests.join(' ')}` : ''}` : '',
    item.state === 'PLANNED' ? 'planned' : item.state === 'ENDED' ? `ended${item.learned ? `, learned ${item.learned}` : ''}` : item.state === 'PASSED' ? 'its time has passed; nothing later is recorded' : item.state === 'AWAITED' ? 'outcome awaited' : item.state === 'CONTESTED' ? 'they said they see it differently' : '',
    item.state === 'TEMPORARY' ? `temporary${item.until ? ` until ${item.until}` : ''}` : '',
    item.firstSaid ? `first said ${item.firstSaid}` : '',
    item.over ? 'you previously understood this part of their life to be over' : '',
    item.standing === 'WEAK' ? 'you hold it only weakly' : item.standing === 'MIXED' ? 'there is something for it and something against it' : '',
    item.basisChanged ? 'something it rests on has ended since' : '',
    item.unsettled ? 'another item here says otherwise' : '',
    item.setAside ? 'you had set it aside' : '',
    item.opened ? 'they opened this one to talk about it' : '',
  ].filter((note) => note !== '');
  const line = `${[item.h, item.said ?? item.formed, notes.length > 0 ? `[${notes.join('; ')}]` : undefined].filter((part) => part !== undefined).join(' ')}: ${inline(item.statement)}`;
  // The words it took the place of go with it, on a line of their own.
  return item.before === undefined ? line
    : `${line}\n${[`${item.h}a`, item.before.said, `[earlier words, until ${item.h} on ${item.before.until}]`].filter((part) => part !== undefined).join(' ')}: ${inline(item.before.statement)}`;
}

function itemsBlock(container: string, items: readonly PersonalKnowledgeItem[]): string {
  return `<${container}>\n${items.map((item) => `${knowledgeLine(item)}\n`).join('')}</${container}>`;
}

/** The standing picture as it is appended to the instructions ('' when nothing is held). */
export function renderAboutThisPerson(items: readonly PersonalKnowledgeItem[]): string {
  return items.length === 0 ? '' : `\n\n${itemsBlock(PERSONAL_CONTAINERS.about, items)}`;
}

/** The knowledge in play as it leads the data item ('' when nothing is). */
export function renderInPlay(items: readonly PersonalKnowledgeItem[]): string {
  return items.length === 0 ? '' : `${itemsBlock(PERSONAL_CONTAINERS.inPlay, items)}\n\n`;
}

const TOLD_EARLIER_NOTE = 'Earlier exchanges of this same conversation, from before the part shown above, in their own words: a search by words brought them, and they may or may not be what this message is about.';
const told = ({ they, you }: ToldEarlier): string => `${escaped({ they, you })}\n`;
/**
 * R3 WP4-B: they stand here and not before the conversation, where a different one each time changed the request from its beginning
 * and nothing of a long conversation could be reused ('' when there is none). Each exchange costs its own line.
 */
export function renderToldEarlier(exchanges: readonly ToldEarlier[] = []): string {
  return exchanges.length === 0 ? '' : `<${PERSONAL_CONTAINERS.toldEarlier}>\n${TOLD_EARLIER_NOTE}\n${exchanges.map(told).join('')}</${PERSONAL_CONTAINERS.toldEarlier}>\n\n`;
}

/** The knowledge an earlier message brought, as its own data item right before that message. */
export function renderPlaced(items: readonly PersonalKnowledgeItem[]): string {
  return itemsBlock(PERSONAL_CONTAINERS.inPlay, items);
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
  const prefix = [request.behavioralGuidance,
    renderPersonalCore(request).slice(request.behavioralGuidance.length) + renderHumanIntelligence(request.humanIntelligence)
      + renderAboutThisPerson(personal.knowledge.aboutThisPerson)] as const;
  const messages: RenderedMessage[] = [
      ...request.context.slice(0, -1).flatMap((message, index): RenderedMessage[] => {
        const placed = personal.placed?.find(({ at }) => at === index);
        return placed ? [{ role: 'DATA', content: renderPlaced(placed.items) }, message] : [message];
      }),
      { role: 'DATA', content: renderToldEarlier(personal.toldEarlier) + renderInPlay(personal.knowledge.inPlay) + renderMoment(personal.moment) },
      current,
  ];
  const said = messages.flatMap(({ role }, index) => (role === 'USER' && index < messages.length - 1 ? [index] : []));
  return { instructions: prefix.join(''), prefix, messages, repeatedTo: said.slice(0, said.length - (personal.passing ?? 0)).slice(-2) };
}
