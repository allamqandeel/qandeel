import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ModelRouterContextMessage, ModelRouterRequest, ProcessingPath } from '../model-router/model-router.types';
import { inputTokenUnits, INPUT_TOKEN_ESTIMATE_SCALE, MESSAGE_OVERHEAD_TOKEN_UNITS, REQUEST_OVERHEAD_TOKEN_UNITS, tokensFromUnits } from '../model-router/input-token-estimate';
import type { PersonalKnowledgeItem, PersonalReplyKnowledge, PlacedKnowledge } from '../model-router/personal-reply-context.types';
import { renderAboutThisPerson, renderHumanIntelligence, renderInPlay, renderModelRequest, renderMoment, renderPersonalCore, renderPlaced, renderToldEarlier, type ToldEarlier } from '../model-router/personal-request';
import { TelemetryService } from '../observability/telemetry.service';
import {
  EARLIER_EXCHANGES_BUDGET_TOKENS, HISTORY_STEP_TOKENS, RECENTLY_BROUGHT_EXCHANGES, GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES, GLOBAL_MODEL_INPUT_TOKEN_BUDGET, HISTORY_BUDGET_TOKENS, HUMAN_INTELLIGENCE_BUDGET_TOKENS,
  IntegratedContextBudgetInvariantError, MEMORY_BUDGET_TOKENS, MODEL_OUTPUT_RESERVE_TOKENS, READINGS_BUDGET_TOKENS,
  type IntegratedContextAssemblyInput, type IntegratedContextAssemblyResult, type IntegratedContextBudgetOutcome,
  type IntegratedContextBudgetSource, type IntegratedContextSourceDecision,
} from './integrated-context-budget-contract';

/** What a piece of text costs, in both units: estimate units (admission) and UTF-8 bytes (resource ceiling). */
interface Cost { readonly units: number; readonly bytes: number }
const NOTHING: Cost = { units: 0, bytes: 0 };
const add = (...costs: readonly Cost[]): Cost => costs.reduce((sum, cost) => ({ units: sum.units + cost.units, bytes: sum.bytes + cost.bytes }), NOTHING);
const textCost = (text: string): Cost => ({ units: inputTokenUnits(text), bytes: Buffer.byteLength(text, 'utf8') });
const messageCost = (content: string): Cost => add(textCost(content), { units: MESSAGE_OVERHEAD_TOKEN_UNITS, bytes: 0 });
/** A reply the person stopped or never heard has no words: it is no message to the model. What the person says is never empty. */
const hasWords = ({ role, content }: ModelRouterContextMessage): boolean => role === 'USER' || content !== '';
const tokens = (count: number): number => count * INPUT_TOKEN_ESTIMATE_SCALE;

/**
 * The conversation's shape, proven over runtime values: whole USER / ASSISTANT exchanges, then the person's message,
 * which is exactly the one the turn was claimed for. Any mismatch fails the turn; nothing is repaired or dropped.
 */
function validateConversation(messages: unknown, currentUserContent: unknown): ReadonlyArray<ModelRouterContextMessage> {
  if (typeof currentUserContent !== 'string' || !Array.isArray(messages) || messages.length % 2 !== 1) throw new IntegratedContextBudgetInvariantError();
  messages.forEach((message: unknown, index) => {
    const record = (message ?? {}) as Record<string, unknown>;
    if (record.role !== (index % 2 === 0 ? 'USER' : 'ASSISTANT') || typeof record.content !== 'string') throw new IntegratedContextBudgetInvariantError();
  });
  const conversation = messages as ReadonlyArray<ModelRouterContextMessage>;
  if (conversation[conversation.length - 1].content !== currentUserContent) throw new IntegratedContextBudgetInvariantError();
  return conversation;
}

function knowledgeCost(knowledge: PersonalReplyKnowledge): Cost {
  return add(textCost(renderAboutThisPerson(knowledge.aboutThisPerson)), textCost(renderInPlay(knowledge.inPlay)));
}

/**
 * Which exchange each placed item stands in: the newest exchange, not newer than the one after it, whose message holds its words
 * whole (a call joins several spoken turns, a line each). One that is found nowhere has no place.
 */
function placesOf(placed: readonly PlacedKnowledge[], exchanges: ReadonlyArray<{ readonly messages: readonly ModelRouterContextMessage[] }>): ReadonlyMap<number, readonly PersonalKnowledgeItem[]> {
  const at = new Map<number, readonly PersonalKnowledgeItem[]>();
  let index = exchanges.length - 1;
  for (let newest = placed.length - 1; newest >= 0; newest -= 1) {
    const { said, items } = placed[newest];
    let found = index;
    while (found >= 0 && !`\n${exchanges[found].messages[0].content}\n`.includes(`\n${said}\n`)) found -= 1;
    if (found < 0) continue;
    index = found;
    at.set(found, [...items, ...(at.get(found) ?? [])]);
  }
  return at;
}

/** An understanding names only the supplied items it rests on; a handle the reply does not carry says nothing. */
function handlesOnly(supplied: ReadonlySet<string>): (item: PersonalKnowledgeItem) => PersonalKnowledgeItem {
  const clean = (item: PersonalKnowledgeItem): PersonalKnowledgeItem => {
    if (!item.rests || item.rests.every((h) => supplied.has(h))) return item;
    const { rests, ...others } = item;
    const kept = rests.filter((h) => supplied.has(h));
    return kept.length > 0 ? { ...others, rests: kept } : others;
  };
  return clean;
}

/**
 * The one place a Personal reply's request is assembled, on every surface (QIR-004 as amended by CA-S5-07).
 *
 * The instructions, the moment and the person's message are always whole. The conversation and what is known each have a
 * guaranteed room; what the others leave unused goes to older exchanges first, then to knowledge that already qualified.
 * It selects nothing by meaning, reads nothing, calls nothing and persists nothing: pure synchronous CPU work.
 */
@Injectable()
export class IntegratedContextBudgetAssemblerService {
  constructor(private readonly telemetry: TelemetryService) {}

  assemble(input: IntegratedContextAssemblyInput): IntegratedContextAssemblyResult {
    const conversation = validateConversation(input.messages, input.currentUserContent);
    const current = conversation[conversation.length - 1];
    const core = add(
      { units: REQUEST_OVERHEAD_TOKEN_UNITS, bytes: 0 },
      messageCost(renderPersonalCore({ behavioralGuidance: input.instructions, safetyGuidance: input.safetyGuidance })),
      messageCost(renderMoment(input.moment)),
      messageCost(current.content),
    );
    const global: Cost = { units: tokens(GLOBAL_MODEL_INPUT_TOKEN_BUDGET), bytes: GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES };
    let used = core;
    if (used.units > global.units || used.bytes > global.bytes) throw new IntegratedContextBudgetInvariantError();
    const fits = (cost: Cost): boolean => used.units + cost.units <= global.units && used.bytes + cost.bytes <= global.bytes;

    // Human Intelligence is whole or absent: a part of it would change what the rest means.
    const humanCost = textCost(renderHumanIntelligence(input.humanIntelligence));
    const human = input.humanIntelligence !== undefined && humanCost.units <= tokens(HUMAN_INTELLIGENCE_BUDGET_TOKENS) && fits(humanCost) ? input.humanIntelligence : undefined;
    if (human) used = add(used, humanCost);

    // The conversation, newest exchange first and contiguous: an older one never replaces a newer one that did not fit.
    const exchanges: Array<{ messages: readonly ModelRouterContextMessage[]; cost: Cost }> = [];
    for (let index = 0; index < conversation.length - 1; index += 2) {
      const messages = [conversation[index], conversation[index + 1]];
      exchanges.push({ messages, cost: add(...messages.filter(hasWords).map((message) => messageCost(message.content))) });
    }
    // What earlier messages brought, beside them. It is what is known, not the conversation, and is never charged to it.
    const placedAt = placesOf(input.knowledgePlaced ?? [], exchanges);
    const standingAt = new Set<number>();
    let standingCost = NOTHING;
    let oldest = exchanges.length;
    let historyCost = NOTHING;
    let toldEarlierCost = NOTHING;
    const reached = new Set<number>();
    // What is before the last page is there only to be reached back to: the page is the conversation itself.
    const first = Math.max(0, exchanges.length - (input.conversationPage ?? exchanges.length));
    const toldOf = (index: number): ToldEarlier => { const [user, reply] = exchanges[index].messages; return { they: user.content, you: reply.content }; };
    const told = (): ToldEarlier[] => [...exchanges.keys()].filter((index) => reached.has(index)).map(toldOf);
    const toldCost = (): Cost => textCost(renderToldEarlier(told()));
    const extendHistory = (limitUnits: number): void => {
      while (oldest > first) {
        const { cost } = exchanges[oldest - 1];
        if (historyCost.units + cost.units > limitUnits || !fits(cost)) return;
        historyCost = add(historyCost, cost);
        used = add(used, cost);
        oldest -= 1;
      }
    };

    // What is known: the standing picture, then what is in play, in the order the supply gave them. One item too large for
    // the room left does not keep a smaller one out.
    let knowledge: PersonalReplyKnowledge = { aboutThisPerson: [], inPlay: [] };
    let heldCost = NOTHING;
    const companions = new Map((input.knowledgeTogether ?? []).flatMap((group) => group.map((h) => [h, group] as const)));
    const offered = input.knowledge ?? { aboutThisPerson: [], inPlay: [] };
    const overflow = input.knowledgeOverflow ?? [];
    type Placed = { readonly block: keyof PersonalReplyKnowledge; readonly item: PersonalKnowledgeItem };
    const placed = (block: keyof PersonalReplyKnowledge, items: readonly PersonalKnowledgeItem[]): Placed[] => items.map((item) => ({ block, item }));
    const again = new Map<PersonalKnowledgeItem, number>();
    for (const { items } of input.knowledgePlaced ?? []) for (const item of items) if (input.knowledgePlacedAgain?.has(item.h) || companions.has(item.h)) again.set(item, [...placedAt].find(([, held]) => held.includes(item))?.[0] ?? -1);
    const everything = [...placed('aboutThisPerson', offered.aboutThisPerson), ...placed('inPlay', offered.inPlay), ...placed('inPlay', [...again.keys()]), ...placed('inPlay', overflow)];
    // Where each message of the conversation stands, by digest: read only when an item names the messages it came from.
    const saidAt = new Map<string, number[]>();
    if (input.knowledgeSaidIn?.size) conversation.slice(0, -1).forEach(({ content }, index) => {
      const digest = createHash('sha256').update(content, 'utf8').digest('hex');
      saidAt.set(digest, [...(saidAt.get(digest) ?? []), Math.floor(index / 2)]);
    });
    const inWindow = (index: number): boolean => index >= oldest;
    const carried = (index: number): boolean => index < 0 || inWindow(index) || reached.has(index);
    /** Beside the message that brought it, in this request. */
    const inItsPlace = (item: PersonalKnowledgeItem): boolean => { const index = again.get(item); return index !== undefined && standingAt.has(index); };
    // Every message it came from is in the request, each with the exchange before it, which is what it answers.
    const inConversation = ({ h }: PersonalKnowledgeItem): boolean => {
      const digests = input.knowledgeSaidIn?.get(h) ?? [];
      return digests.length > 0 && digests.every((digest) => {
        const places = saidAt.get(digest) ?? [];
        return places.length > 0 && places.every((index) => carried(index) && carried(index - 1));
      });
    };
    const held = new Set<PersonalKnowledgeItem>();
    const admit = (candidates: readonly Placed[], limitUnits: number): void => {
      const tried = new Set<PersonalKnowledgeItem>();
      for (const first of candidates) {
        if (held.has(first.item) || tried.has(first.item) || inConversation(first.item) || inItsPlace(first.item)) continue;
        // Facts of one unsettled slot are carried together or not at all, wherever each was offered: one alone would read
        // as settled.
        const group = companions.get(first.item.h);
        const unit = group ? everything.filter(({ item }) => group.includes(item.h)) : [first];
        unit.forEach(({ item }) => tried.add(item));
        const joining = (block: keyof PersonalReplyKnowledge) => unit.filter((one) => one.block === block).map(({ item }) => item);
        const next = { aboutThisPerson: [...knowledge.aboutThisPerson, ...joining('aboutThisPerson')], inPlay: [...knowledge.inPlay, ...joining('inPlay')] };
        const cost = knowledgeCost(next);
        const added = { units: cost.units - heldCost.units, bytes: cost.bytes - heldCost.bytes };
        if (cost.units > limitUnits || !fits(added)) continue;
        used = add(used, added);
        knowledge = next;
        heldCost = cost;
        unit.forEach(({ item }) => held.add(item));
      }
    };

    /** The newest first; one message's too large for the room left does not keep a smaller one out. */
    const stand = (from: number, limitUnits: number): void => {
      for (let index = exchanges.length - 1; index >= from; index -= 1) {
        const items = placedAt.get(index);
        if (!items || standingAt.has(index) || !inWindow(index)) continue;
        const cost = messageCost(renderPlaced(items));
        if (heldCost.units + standingCost.units + cost.units > limitUnits || !fits(cost)) continue;
        standingCost = add(standingCost, cost);
        used = add(used, cost);
        standingAt.add(index);
      }
    };
    // Here only to go together with another: never a reason of its own to be sent.
    const alone = everything.filter(({ item }) => !again.has(item) || (input.knowledgePlacedAgain?.has(item.h) ?? false));

    extendHistory(tokens(HISTORY_BUDGET_TOKENS));
    const known = tokens(MEMORY_BUDGET_TOKENS + READINGS_BUDGET_TOKENS);
    admit(alone.filter(({ item }) => !overflow.includes(item)), known);
    stand(exchanges.length - RECENTLY_BROUGHT_EXCHANGES, known);
    // The one pass over what is left: the conversation first, then what its older messages brought, then the knowledge that had no room.
    const guaranteed = oldest;
    extendHistory(Number.POSITIVE_INFINITY);
    if (oldest > 0) {
      const leaveOut = (): void => {
        const { cost } = exchanges[oldest];
        historyCost = { units: historyCost.units - cost.units, bytes: historyCost.bytes - cost.bytes };
        used = { units: used.units - cost.units, bytes: used.bytes - cost.bytes };
        oldest += 1;
      };
      // Older exchanges the person's message reaches back to have their own room: a long conversation stays usable beyond its room, as an
      // in-call retrieval already keeps it. They replace none of the guaranteed ones.
      const room: Cost = { units: tokens(EARLIER_EXCHANGES_BUDGET_TOKENS), bytes: 0 };
      while (input.earlierExchanges && oldest < guaranteed && !fits(room)) leaveOut();
      // R3 WP4-B: a conversation longer than its room begins where the request before it began, most times, so that it can be reused: of
      // the exchanges one step holds, at the one whose words come first by digest. It stays while the room moves past others.
      let [start, best, passed] = [oldest, '', NOTHING];
      for (let index = oldest; index < guaranteed && passed.units <= tokens(HISTORY_STEP_TOKENS); index += 1) {
        const digest = createHash('sha256').update(exchanges[index].messages.map(({ content }) => content).join('\n'), 'utf8').digest('hex');
        if (best === '' || digest < best) [start, best] = [index, digest];
        passed = add(passed, exchanges[index].cost);
      }
      while (oldest < start) leaveOut();
      let earlier = NOTHING;
      const older = Array.from({ length: oldest }, (_, index) => { const { they, you } = toldOf(index); return { user: they, reply: you }; });
      for (const index of new Set(input.earlierExchanges?.(older) ?? [])) {
        if (older[index] === undefined) throw new IntegratedContextBudgetInvariantError();
        reached.add(index);
        const cost = toldCost();
        const more = { units: cost.units - earlier.units, bytes: cost.bytes - earlier.bytes };
        if (cost.units > room.units || !fits(more)) { reached.delete(index); continue; }
        used = add(used, more);
        earlier = cost;
      }
      toldEarlierCost = earlier;
    }
    // Beyond its room only the last messages keep what they brought beside them: older ones would come and go with what is left, and the
    // conversation after them would be new to the provider each time.
    if (oldest === 0) stand(0, Number.POSITIVE_INFINITY);
    admit(alone, Number.POSITIVE_INFINITY);
    // The conversation may have grown past an item's messages after the item was admitted.
    const alreadyThere = everything.filter(({ item }) => inConversation(item)).map(({ item }) => item);
    const needed = (item: PersonalKnowledgeItem): boolean => !alreadyThere.includes(item) && !inItsPlace(item);
    const beforeHandles = knowledgeCost(knowledge);
    knowledge = { aboutThisPerson: knowledge.aboutThisPerson.filter(needed), inPlay: knowledge.inPlay.filter(needed) };
    const itemsHeld = knowledge.aboutThisPerson.length + knowledge.inPlay.length + alreadyThere.length;
    const itemsOffered = offered.aboutThisPerson.length + offered.inPlay.length + overflow.length;

    const longer = oldest > 0;
    const kept = [...exchanges.keys()].filter(inWindow);
    const context = kept.flatMap((index) => exchanges[index].messages.filter(hasWords));
    const inPlace = kept.flatMap((index) => (standingAt.has(index) ? [{ at: context.indexOf(exchanges[index].messages[0]), items: placedAt.get(index)! }] : []));
    const clean = handlesOnly(new Set([...knowledge.aboutThisPerson, ...knowledge.inPlay, ...inPlace.flatMap(({ items }) => items)].map((item) => item.h)));
    knowledge = { aboutThisPerson: knowledge.aboutThisPerson.map(clean), inPlay: knowledge.inPlay.map(clean) };
    const standing = inPlace.map(({ at, items }) => ({ at, items: items.map(clean) }));
    const placedCost = (blocks: typeof inPlace) => add(...blocks.map(({ items }) => textCost(renderPlaced(items))));
    const [placedBefore, placedAfter] = [placedCost(inPlace), placedCost(standing)];
    const slimmer: Cost = { units: placedAfter.units - placedBefore.units, bytes: placedAfter.bytes - placedBefore.bytes };
    used = add(used, slimmer);
    standingCost = add(standingCost, slimmer);
    const memoryCost = knowledgeCost(knowledge);
    used = add(used, { units: memoryCost.units - beforeHandles.units, bytes: memoryCost.bytes - beforeHandles.bytes });

    const request: ModelRouterRequest = {
      task: 'CONVERSATIONAL_RESPONSE',
      path: input.path,
      complexity: 'LOW',
      behavioralGuidance: input.instructions,
      ...(input.safetyGuidance !== undefined ? { safetyGuidance: input.safetyGuidance } : {}),
      context: [...context, current],
      ...(human ? { humanIntelligence: human } : {}),
      personalReply: { instructionSet: input.instructionSet, knowledge, ...(standing.length > 0 ? { placed: standing } : {}),
        ...(reached.size > 0 ? { toldEarlier: told() } : {}), ...(longer ? { passing: RECENTLY_BROUGHT_EXCHANGES } : {}), moment: input.moment },
      ...(input.answerTokens !== undefined ? { answerTokens: input.answerTokens } : {}),
      locale: input.locale,
      modality: 'TEXT',
      latencyBudgetMs: input.latencyBudgetMs,
      costBudget: 'LOW',
      safetyLevel: 'STANDARD',
    };

    // The accounting identity: what was admitted is exactly what the adapters will render. Any drift fails the turn.
    const rendered = renderModelRequest(request);
    const final = add({ units: REQUEST_OVERHEAD_TOKEN_UNITS, bytes: 0 }, messageCost(rendered.instructions), ...rendered.messages.map((message) => messageCost(message.content)));
    if (!Number.isSafeInteger(final.units) || final.units !== used.units || final.bytes !== used.bytes) throw new IntegratedContextBudgetInvariantError();

    const allHistory = add(...exchanges.map((exchange) => exchange.cost));
    const allKnowledge = add(knowledgeCost({ aboutThisPerson: offered.aboutThisPerson, inPlay: [...offered.inPlay, ...overflow] }), ...[...placedAt.values()].map((items) => messageCost(renderPlaced(items))));
    const outcome = (held: number, of: number): IntegratedContextBudgetOutcome => (of === 0 ? 'NOT_PRESENT' : held === of ? 'INCLUDED_FULL' : held === 0 ? 'OMITTED_BUDGET' : 'PARTIALLY_RETAINED');
    const decision = (source: IntegratedContextBudgetSource, result: IntegratedContextBudgetOutcome, offeredCost: Cost, retained: Cost): IntegratedContextSourceDecision => ({
      source, outcome: result, offeredBytes: offeredCost.bytes, retainedBytes: retained.bytes, offeredTokens: tokensFromUnits(offeredCost.units), retainedTokens: tokensFromUnits(retained.units),
    });
    const decisions = [
      decision('HISTORY', outcome(exchanges.length - oldest + reached.size, exchanges.length), allHistory, add(historyCost, toldEarlierCost)),
      decision('MEMORY', outcome(itemsHeld, itemsOffered), allKnowledge, add(memoryCost, standingCost)),
      decision('HUMAN_INTELLIGENCE', outcome(human ? 1 : 0, input.humanIntelligence ? 1 : 0), humanCost, human ? humanCost : NOTHING),
    ];
    this.recordTelemetry(input.path, core.bytes, final.bytes, decisions);
    const finalInputTokens = tokensFromUnits(final.units);
    const outputReserveTokens = MODEL_OUTPUT_RESERVE_TOKENS[input.path];
    return {
      request, mandatoryCoreBytes: core.bytes, finalTextBytes: final.bytes, mandatoryCoreTokens: tokensFromUnits(core.units), finalInputTokens,
      outputReserveTokens, finalRequestTokens: finalInputTokens + outputReserveTokens, decisions,
      inConversation: new Map(alreadyThere.map(({ h }) => [h, (input.knowledgeSaidIn?.get(h) ?? [])
        .map((digest) => conversation[(saidAt.get(digest) as number[])[0] * 2].content).join('\n')])),
    };
  }

  /** Bounded, fail-soft telemetry: finite labels and byte counts only, never content or an identifier. */
  private recordTelemetry(path: ProcessingPath, coreBytes: number, finalBytes: number, decisions: ReadonlyArray<IntegratedContextSourceDecision>): void {
    try {
      this.telemetry.recordContextBudgetBytes('MANDATORY_CORE', 'RETAINED', path, coreBytes);
      for (const decision of decisions) {
        this.telemetry.recordContextBudgetSourceDecision(decision.source, decision.outcome, path);
        this.telemetry.recordContextBudgetBytes(decision.source, 'OFFERED', path, decision.offeredBytes);
        this.telemetry.recordContextBudgetBytes(decision.source, 'RETAINED', path, decision.retainedBytes);
      }
      this.telemetry.recordContextBudgetBytes('FINAL_TOTAL', 'FINAL', path, finalBytes);
    } catch { /* telemetry never changes the turn */ }
  }
}
