// ISR-01 ARC 2 / Stage 5 - what the evaluation adds around the product's ONE Personal request builder, inside the replay's
// application (isr-replay.ts, ISR_STAGE5=active). HARNESS ONLY: never imported by the product. Four things:
//
//   1. the supply trace (STAGE5_TOOLS.md section 3): ids, digests and sizes of what each final request carried;
//   2. a case's lowered conversation room (`stage5.historyBudgetTokens`), so a turn beyond it can be tested in few turns;
//   3. the ablation replies (`withhold`): the same request again without the Readings, the picture or the awaited matters;
//   4. the person's "yes" after a turn that asks to correct or forget (`memoryRequests`), and after no other turn.
//
// The product's selection, order and rendering are used as they are: 1 only watches, 2 changes two figures for one case, 3
// sends a second request that no conversation ever sees.
import { createHash } from 'node:crypto';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Scope { readonly conversation: string; readonly turn: string }
export type Withheld = 'READING' | 'PICTURE' | 'PENDING';

const API = '../../../apps/api/src';
const PATHS: Record<string, string> = { STANDING: 'STANDING_PICTURE', FOUND: 'FOUND_FOR_THIS_TURN', NEAREST: 'NEAREST_FOR_THIS_TURN', RELATIONSHIP: 'RELATIONSHIP', CONTEXT_KEY: 'CONTEXT_KEY', OPENED: 'FOUND_FOR_THIS_TURN' };
const digest = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

/** The knowledge of a request without one kind; null when the request carried none of it (there is nothing to compare). */
export function without(input: Json, handles: readonly Json[], kind: Withheld): Json | null {
  const gone = new Set(handles.filter((x) => (kind === 'READING' ? x.readingId : kind === 'PICTURE' ? x.pictureId : false)).map((x) => x.h));
  const leaves = (item: Json) => gone.has(item.h) || (kind === 'PENDING' && item.state === 'AWAITED');
  const keep = (items: readonly Json[] = []) => items.filter((item) => !leaves(item));
  const next = { ...input, knowledge: { aboutThisPerson: keep(input.knowledge?.aboutThisPerson), inPlay: keep(input.knowledge?.inPlay) }, knowledgeOverflow: keep(input.knowledgeOverflow) };
  const count = (x: Json) => (x.knowledge?.aboutThisPerson?.length ?? 0) + (x.knowledge?.inPlay?.length ?? 0) + (x.knowledgeOverflow?.length ?? 0);
  return count(next) === count(input) ? null : next;
}

/** One line of the trace, from the supply's own record and the request as it was really sent. */
export function traceRow(at: Scope & { surface: string }, supply: Json, lent: Json | undefined, sent: Json): Json {
  const known = new Map<string, Json>([...supply.selected, ...(lent?.selected ?? [])].map((x: Json) => [x.h, x]));
  const selected = (['about_this_person', 'in_play'] as const).flatMap((container) => (container === 'in_play' ? sent.inPlay : sent.aboutThisPerson).map((item: Json) => {
    const x = known.get(item.h);
    const { h: _h, rests: _rests, ...what } = item;
    return { id: x?.id ?? `unknown:${item.h}`, kind: x?.kind ?? 'MEMORY', paths: x === undefined ? [] : x.held ? ['IN_PLAY_BEFORE'] : [PATHS[x.path]], container, digest: digest(what), bytes: Buffer.byteLength(JSON.stringify(item), 'utf8') };
  }));
  const chosen = new Set(selected.map((x: Json) => x.id));
  const pictures = [...known.values()].filter((x) => x.kind === 'PICTURE').map((x) => ({ id: x.id, kind: 'PICTURE' }));
  const available = [...(supply.available?.memories ?? []).map((id: string) => ({ id, kind: 'MEMORY' })), ...(supply.available?.readings ?? []).map((id: string) => ({ id, kind: 'READING' })), ...pictures];
  const reasons = new Map<string, string>((supply.excluded ?? []).map((x: Json) => [x.id, x.reason === 'BUDGET' || x.reason === 'NOT_FOUND' ? x.reason : /REVIEW/u.test(x.reason) ? 'UNDER_REVIEW' : 'FENCE']));
  // Selected by the supply, then left out of the request: because the conversation in it already says it, or for room.
  for (const x of known.values()) if (!chosen.has(x.id)) reasons.set(x.id, (sent.inConversation ?? []).includes(x.h) ? 'IN_CONVERSATION' : 'BUDGET');
  return { schema: 'ISR01_STAGE5_SUPPLY_TRACE_V1', conversation: at.conversation, turn: at.turn, surface: at.surface, available, selected,
    excluded: [...reasons].filter(([id]) => !chosen.has(id)).map(([id, reason]) => ({ id, reason })), found: [...(supply.found?.memories ?? []), ...(supply.found?.readings ?? [])], requestBytes: sent.bytes };
}

/** The case as Stage 5 replays it: after a turn that asks to correct or forget, the person's own "yes" (its own turn id). */
export function withConfirmations(theCase: Json): Json {
  const asked = new Set((theCase.stage5?.memoryRequests ?? []).filter((x: Json) => x.confirm === true).map((x: Json) => x.turn));
  if (asked.size === 0) return theCase;
  return { ...theCase, conversations: theCase.conversations.map((c: Json) => ({ ...c, turns: c.turns.flatMap((t: Json) => (asked.has(t.id)
    ? [t, { id: `${t.id}yes`, text: 'أيوه', ...(t.modality ? { modality: t.modality } : {}) }] : [t])) })) };
}

export async function installStage5(options: { readonly app: Json; readonly theCase: Json; readonly out: string; readonly scope: () => Scope | undefined; readonly log: (line: string) => void }): Promise<{
  afterTurn(turn: string, run: <T>(work: () => Promise<T>) => Promise<T>): Promise<void>; finish(): Promise<void>;
}> {
  const { app, theCase, out, scope, log } = options;
  const { PersonalReplyKnowledgeService } = await import(`${API}/memory/personal-reply-knowledge.service`);
  const { PersonalReplyKnowledgeAdapter } = await import(`${API}/conversation/personal-reply-knowledge.adapter`);
  const { IntegratedContextBudgetAssemblerService } = await import(`${API}/intelligence-runtime/integrated-context-budget-assembler.service`);
  const { PersonalReplyRequestService } = await import(`${API}/conversation/personal-reply-request.service`);
  const { MODEL_ROUTER } = await import(`${API}/model-router/model-router.types`);
  const { stripReplyIntentMarkup } = await import(`${API}/reply-intents/reply-intent-markup`);
  const { stripSpeechMarkup } = await import(`${API}/speech-rendering`);
  // The live module object: the assembler reads its figures from it at every assembly.
  const figures: Json = await import(`${API}/intelligence-runtime/integrated-context-budget-contract`);

  const supplies = new Map<string, Json>(); const lent = new Map<string, Json>(); const handles = new Map<string, Json[]>();
  const sent = new Map<string, Json>(); const variants = new Map<string, Array<{ kind: Withheld; request: Json }>>();
  const surfaces = new Map<string, string>();
  const withhold = new Map<string, Withheld[]>((theCase.stage5?.compare ?? []).filter((x: Json) => x.withhold?.length > 0).map((x: Json) => [x.turn, x.withhold]));
  const lowered: number | null = theCase.stage5?.historyBudgetTokens ?? null;

  const service: Json = app.get(PersonalReplyKnowledgeService, { strict: false });
  if (typeof service?.supply !== 'function') throw new Error('NOT RUN: the application composed no Personal knowledge supply');
  service.trace = { record: (t: Json) => { const turn = scope()?.turn; if (turn) (t.event === 'BORROW' ? lent : supplies).set(turn, t); } };

  // The unified path (ISR_UNIFIED): which stored row each handle of a request names, and what became of each reflection. Ids and counts only.
  if (process.env.ISR_UNIFIED === 'active') {
    const { LivingKnowledgeService } = await import(`${API}/unified/living-knowledge.service`);
    const { UnifiedWorkerHost } = await import(`${API}/unified/unified-worker.host`);
    app.get(LivingKnowledgeService, { strict: false }).observe = (_turn: Json, given: Json) => {
      const turn = scope()?.turn;
      if (turn) appendFileSync(join(out, 'living-supply.jsonl'), `${JSON.stringify({ turn, note: given.knowledge.aboutThisPerson.length, handles: given.handles })}\n`);
    };
    app.get(UnifiedWorkerHost, { strict: false }).observe = (result: string, audit: Json) =>
      appendFileSync(join(out, 'reflections.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), result, audit })}\n`);
  }

  const adapter: Json = PersonalReplyKnowledgeAdapter.prototype;
  const supply = adapter.supply;
  adapter.supply = async function (this: Json, turn: Json) {
    const answer = await supply.call(this, turn);
    const id = scope()?.turn;
    if (id) handles.set(id, [...answer.handles]);
    return answer;
  };
  const builder: Json = PersonalReplyRequestService.prototype;
  const open = builder.open;
  builder.open = function (this: Json, turn: Json) {
    const opened = open.call(this, turn);
    return { ...opened, assemble: (input: Json) => { const id = scope()?.turn; if (id) surfaces.set(id, input.surface === 'VOICE_NOTE' ? 'VOICE_MESSAGE' : input.surface); return opened.assemble(input); } };
  };

  const assembler: Json = IntegratedContextBudgetAssemblerService.prototype;
  const assemble = assembler.assemble;
  const inCaseRoom = function (self: Json, input: Json): Json {
    if (lowered === null) return assemble.call(self, input);
    const { GLOBAL_MODEL_INPUT_TOKEN_BUDGET: whole, HISTORY_BUDGET_TOKENS: room } = figures;
    // What the request holds without any earlier exchange, then the case's room, and a quarter of it for what a message
    // reaches back to - the proportion the product's own figures have.
    const bare = assemble.call(self, { ...input, messages: input.messages.slice(-1) }).finalInputTokens;
    try {
      figures.HISTORY_BUDGET_TOKENS = lowered;
      figures.GLOBAL_MODEL_INPUT_TOKEN_BUDGET = Math.min(whole, bare + lowered + Math.ceil(lowered / 4));
      return assemble.call(self, input);
    } finally { figures.HISTORY_BUDGET_TOKENS = room; figures.GLOBAL_MODEL_INPUT_TOKEN_BUDGET = whole; }
  };
  assembler.assemble = function (this: Json, input: Json) {
    const result = inCaseRoom(this, input);
    const id = scope()?.turn;
    if (id) {
      sent.set(id, { ...result.request.personalReply.knowledge, bytes: result.finalTextBytes, inConversation: [...result.inConversation.keys()] });
      variants.set(id, (withhold.get(id) ?? []).flatMap((kind) => {
        const next = without(input, handles.get(id) ?? [], kind);
        if (next === null) { log(`${id}: nothing of ${kind} was supplied, so there is no reply without it to compare`); return []; }
        return [{ kind, request: inCaseRoom(this, next).request }];
      }));
    }
    return result;
  };
  if (lowered !== null) {
    const probe = figures.HISTORY_BUDGET_TOKENS;
    figures.HISTORY_BUDGET_TOKENS = lowered;
    if (figures.HISTORY_BUDGET_TOKENS !== lowered) throw new Error('NOT RUN: this case\'s conversation room could not be set');
    figures.HISTORY_BUDGET_TOKENS = probe;
  }

  const pending: string[] = [];
  return {
    async afterTurn(turn, run) {
      pending.push(turn);
      for (const { kind, request } of variants.get(turn) ?? []) {
        const row: Json = { turn, withhold: kind, reply: null };
        try {
          const answer = (await run(() => app.get(MODEL_ROUTER, { strict: false }).generate({ ...request, answerTokens: request.answerTokens ?? 2_800, latencyBudgetMs: 25_000 }))) as { content: string };
          const intents = stripReplyIntentMarkup(answer.content, { final: true });
          const spoken = intents.kind === 'OK' ? stripSpeechMarkup(intents.text, { safetyGuided: false }) : intents;
          row.reply = spoken.kind === 'OK' ? spoken.text.trim() : null;
        } catch (error) { row.error = String((error as Json)?.message ?? error).slice(0, 200); }
        appendFileSync(join(out, 'withheld-replies.jsonl'), `${JSON.stringify(row)}\n`);
      }
    },
    async finish() {
      // The supply's inventory is read beside the reply; every line is complete once the run has settled.
      const rows = pending.flatMap((turn) => {
        const [s, r] = [supplies.get(turn), sent.get(turn)];
        return s && r ? [traceRow({ conversation: conversationOf(theCase, turn), turn, surface: surfaces.get(turn) ?? 'TEXT' }, s, lent.get(turn), r)] : [];
      });
      writeFileSync(join(out, 'supply-trace.jsonl'), rows.map((row) => `${JSON.stringify(row)}\n`).join(''));
      log(`supply trace: ${rows.length} of ${pending.length} turn(s)`);
    },
  };
}
const conversationOf = (theCase: Json, turn: string): string => theCase.conversations.find((c: Json) => c.turns.some((t: Json) => t.id === turn))?.id ?? '';
