// RECOVERY-01 Task 9 v1.1 §6 (D-T9-4A) — learned preferences stay in Living Understanding and still reach the model: a
// person's learned way of working (a STABLE_PREFERENCE Memory) travels to a NEW conversation inside what is known about the
// person, as contextual data about them, never as an explicit standing setting; an explicit setting (IP-IMP-01) renders in the
// preference block of the instructions, never as knowledge; and a learned preference that was corrected or forgotten is not
// served. RE-PINNED by ISR-01 Stage 5 (CA-S5-07): the REAL knowledge supply (0292's read, scripted) through the REAL Personal
// request builder. Synthetic fixtures; no database, no provider (the database read of the same facts is t9-memory-assemble.ts).
import { capabilityStates } from '../capabilities/andeel-capability-catalogue';
import { PERSONAL_ALWAYS_TRUE, PERSONAL_DATA_FIELDS } from '../conversation/personal-reply-instructions';
import { PersonalReplyKnowledgeAdapter } from '../conversation/personal-reply-knowledge.adapter';
import { personalReplyRequest } from '../conversation/testing/personal-reply-request.fixture';
import type { UnifiedRetrievalService } from '../hypothesis/unified-retrieval.service';
import { INTERACTION_PREFERENCE_GUIDANCE_HEADER } from '../interaction-preferences/interaction-preference-guidance';
import { DEFAULT_INTERACTION_PREFERENCES, type InteractionPreferences } from '../interaction-preferences/interaction-preferences.types';
import { renderModelRequest } from '../model-router/personal-request';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import type { CognitionGateService } from '../cognition/cognition-gate.service';
import { PersonalReplyKnowledgeService } from './personal-reply-knowledge.service';

interface Row { readonly id: string; readonly content: string; readonly core: boolean }
let serial = 0;
const row = (content: string, core = true): Row => ({ id: `00000000-0000-4000-8000-${String(++serial).padStart(12, '0')}`, content, core });

const DISCUSS = row('بحب نتناقش في الفكرة كويس قبل ما نبدأ التنفيذ.');
const SIMPLE = row('بفضل الشرح التقني بلغة بسيطة.');
const EXAMPLES = row('بحب الأمثلة العملية.', false);
const DETAIL = row('بحب الشرح المفصل خطوة بخطوة.');
const JOB = row('أنا مهندس برمجيات.');

const services: PersonalReplyKnowledgeService[] = [];
afterEach(() => { services.splice(0).forEach((service) => service.onModuleDestroy()); });

/** One turn of a NEW conversation of a person the database holds these ACTIVE rows for: the CORE ones stand, the rest are found. */
async function reply(content: string, rows: readonly Row[], preferences: InteractionPreferences = DEFAULT_INTERACTION_PREFERENCES) {
  const rpc = jest.fn(async (name: string) => (name !== 'server_personal_reply_knowledge_v1' ? null : {
    state: 'ANSWERED', organized: true, search: 'WORDS', version: 'v1', picture: [], core: rows.filter(({ core }) => core).map(({ id }) => id), unjudged: [],
    found: rows.filter(({ core }) => !core).map(({ id }) => id), nearest: [], retained: [], replaced: [], readings: [], foundReadings: [], keys: [], bundles: [],
    items: rows.map(({ id, content: statement }) => ({
      id, v: '1', content: statement, source: 'USER_STATED', subject: 'SELF', temporal: 'CURRENT', ended: false, setAside: false, awaited: false, lastStatedAt: '2026-06-01T00:00:00Z',
      createdAt: '2026-06-01T00:00:00Z', expiresAt: null, personName: null, personRelation: null, confirmed: false, mates: [], saidIn: null,
    })),
  }));
  const service = new PersonalReplyKnowledgeService({ rpc } as never);
  services.push(service);
  const correlation = new CorrelationService();
  const telemetry = new TelemetryService(correlation);
  const builder = personalReplyRequest({
    telemetry, correlation, knowledge: new PersonalReplyKnowledgeAdapter(service, { queryFor: async () => null } as unknown as UnifiedRetrievalService),
    cognition: { replyKnowledgeGate: () => ({ answer: Promise.resolve(true), covered: () => true, permission: () => ({ covered: true, state: 'GRANTED_CURRENT', justWithdrawn: false }) }) } as unknown as CognitionGateService,
  });
  const { request } = await builder.open({ userId: 'user-a', accessToken: 'token-a', sessionId: 'a-new-conversation', turnId: 'turn-a', content, role: 'REPLY' }).assemble({
    surface: 'TEXT', messages: [{ role: 'USER', content }], currentUserContent: content, preferences, safety: { disposition: 'ALLOW' }, latencyBudgetMs: 25_000,
    capabilities: { states: capabilityStates({ sharedInvitation: false, sharedBirth: false, replayCreation: true, voiceNotes: true, liveCall: true, introductions: false, publicEntry: false }), topics: [] },
  });
  const knowledge = request.personalReply!.knowledge;
  const rendered = renderModelRequest(request);
  // The standing picture travels as its own data block after the instruction text; what is in play travels with the message.
  const at = rendered.instructions.indexOf('\n<about_this_person>\n');
  const [instructions, standing] = at < 0 ? [rendered.instructions, ''] : [rendered.instructions.slice(0, at), rendered.instructions.slice(at)];
  return { items: [...knowledge.aboutThisPerson, ...knowledge.inPlay], instructions, data: [standing, ...rendered.messages.map((message) => message.content)].join('\n\n') };
}

describe('RECOVERY-01 Task 9 §6 — learned preferences reach the model, distinct from explicit settings', () => {
  it('a NEW conversation carries the learned preferences in what is known, as facts about the person', async () => {
    const { items, instructions, data } = await reply('يلا نبدأ نكتب الكود على طول', [JOB, DISCUSS, SIMPLE, EXAMPLES]);
    for (const learned of [DISCUSS, SIMPLE, EXAMPLES]) {
      expect(items).toContainEqual(expect.objectContaining({ statement: learned.content, about: 'USER', kind: 'STATED', state: 'CURRENT' }));
      // They reach the provider as data (contextual data, never instruction authority).
      expect(data).toContain(learned.content);
      expect(instructions).not.toContain(learned.content);
    }
    // And no explicit standing setting was invented from them: with every setting automatic there is no preference block.
    expect(instructions).not.toContain(INTERACTION_PREFERENCE_GUIDANCE_HEADER);
  });

  it('an explicit setting renders in the preference block, never as knowledge; the learned one stays in what is known', async () => {
    const { items, instructions, data } = await reply('اشرحلي الفرق بين REST و GraphQL', [DETAIL], { ...DEFAULT_INTERACTION_PREFERENCES, replyLength: 'ALWAYS_BRIEF' });
    const block = instructions.slice(instructions.indexOf(INTERACTION_PREFERENCE_GUIDANCE_HEADER));
    expect(instructions).toContain(INTERACTION_PREFERENCE_GUIDANCE_HEADER);
    expect(block).toContain('- Reply length: keep every reply brief');
    expect(instructions).not.toContain(DETAIL.content);
    expect(items.map((item) => item.statement)).toEqual([DETAIL.content]);
    expect(data).toContain(DETAIL.content);
    expect(data).not.toContain('Reply length');
    // The explicit setting is an instruction and comes first; the learned preference is data, which the instructions say so of.
    expect(instructions.indexOf(INTERACTION_PREFERENCE_GUIDANCE_HEADER)).toBeLessThan(instructions.indexOf(PERSONAL_DATA_FIELDS));
    expect(instructions).toContain(PERSONAL_ALWAYS_TRUE);
  });

  it('a corrected or forgotten learned preference is not served: only the rows the database still holds are read', async () => {
    // The production read (0292) answers servable rows only; after a correction or a forget the old row is not among them
    // (asserted against the database in verify-migration-0292.mjs and t9-memory-assemble.ts, probe P3). What it answers is served.
    const now = row('بقيت أفضل الإجابة المباشرة من غير مقدمات.');
    const { items } = await reply('إيه أحسن طريقة أبدأ بيها أتعلم بايثون؟', [now]);
    expect(items.map((item) => item.statement)).toEqual([now.content]);
  });
});
