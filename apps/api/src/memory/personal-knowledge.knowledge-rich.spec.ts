// RECOVERY-01 Task 9 v1.1 §10 — a knowledge-rich person: what the ONE MEMORY slice serves, what it leaves out and why, and
// that what it leaves out is still reachable through retrieval when it matters. Synthetic fixtures; no database, no provider.
import { MEMORY_BUDGET_BYTES } from '../intelligence-runtime/integrated-context-budget-contract';
import { memoryContextFixedBytes, renderMemoryContextGuidance, type ModelRouterMemoryContext } from '../model-router/model-router.types';
import { composeMemoryContext, CORE_BUDGET_SHARE } from './memory-retriever.service';
import type { MemoryRecord, PersonalKnowledgeSource, SemanticMemoryCandidate } from './memory.types';
import { isHistoricalKnowledge, MAX_CORE_ITEMS, MAX_CURRENT_ITEMS, projectPersonalKnowledge } from './personal-knowledge.projection';

let serial = 0;
const id = () => `00000000-0000-4000-8000-${String(++serial).padStart(12, '0')}`;
const row = (content: string, overrides: Partial<PersonalKnowledgeSource> = {}): PersonalKnowledgeSource => ({
  id: id(), type: 'PERSONAL_FACT', content, source: 'USER_STATED', importance: 0.65, created_at: '2026-06-01T00:00:00+00:00',
  expires_at: null, subject: 'SELF', slot: null, temporal: 'CURRENT', last_stated_at: '2026-06-01T00:00:00+00:00', restated_count: 0,
  ended: false, unsettled: false, ...overrides,
});
const record = (source: PersonalKnowledgeSource): MemoryRecord => ({
  id: source.id, user_id: 'user-a', scope: 'USER', type: source.type, content: source.content, source: source.source, confidence: 0.8,
  importance: source.importance, status: 'ACTIVE', version: 1, created_at: source.created_at, updated_at: source.created_at,
  expires_at: source.expires_at, supersedes_memory_id: null, subject: source.subject,
});
const hit = (source: PersonalKnowledgeSource, hits = 2): SemanticMemoryCandidate => ({ memory: record(source), hits, slot: source.slot, unsettled: source.unsettled });
const bytes = (items: readonly ModelRouterMemoryContext[]) => Buffer.byteLength(renderMemoryContextGuidance(items), 'utf8');

// One synthetic person who has told QANDEEL a lot over months (28 Memories).
const ROWS = {
  home: row('أنا ساكن في مدينة نصر.', { slot: 'RESIDENCE', restated_count: 3 }),
  job: row('أنا مهندس برمجيات.', { slot: 'OCCUPATION', restated_count: 4 }),
  employer: row('بشتغل في شركة فينتك ناشئة.', { slot: 'EMPLOYER', restated_count: 2, last_stated_at: '2026-09-01T00:00:00+00:00' }),
  bank: row('كنت بشتغل في بنك قبل كده.', { slot: 'EMPLOYER', ended: true, temporal: 'PAST' }),
  married: row('أنا متجوز من سبع سنين.', { type: 'RELATIONSHIP_CONTEXT', restated_count: 2 }),
  wife: row('مراتي اسمها ريم وبتشتغل دكتورة أسنان.', { type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', person_name: 'ريم', person_relation: 'مراتي', restated_count: 3 }),
  daughter: row('بنتي ليلى عندها ست سنين.', { subject: 'OTHER', person_name: 'ليلى', person_relation: 'بنتي', restated_count: 2 }),
  son: row('ابني آدم عنده ثلاث سنين.', { subject: 'OTHER', person_name: 'آدم', person_relation: 'ابني', restated_count: 2 }),
  mother: row('أمي عايشة لوحدها في طنطا.', { subject: 'OTHER', person_relation: 'أمي', restated_count: 1 }),
  brother: row('أخويا كريم شريكي في مشروع جانبي.', { type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', person_name: 'كريم', person_relation: 'أخويا', restated_count: 1 }),
  friend: row('صاحبي عمر بيساعدني في التسويق.', { type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', person_name: 'عمر', person_relation: 'صاحبي', restated_count: 1 }),
  launch: row('عايز أطلق منتجي الخاص خلال سنة.', { type: 'GOAL', restated_count: 3 }),
  weight: row('عايز أخس عشرة كيلو.', { type: 'GOAL', restated_count: 1 }),
  kids: row('عايز أقضي وقت أكتر مع ولادي.', { type: 'GOAL', restated_count: 2 }),
  discussFirst: row('بحب نتناقش في الفكرة كويس قبل ما نبدأ التنفيذ.', { type: 'STABLE_PREFERENCE', restated_count: 2 }),
  simpleTech: row('بفضل الشرح التقني بلغة بسيطة.', { type: 'STABLE_PREFERENCE', restated_count: 1 }),
  examples: row('بحب الأمثلة العملية.', { type: 'STABLE_PREFERENCE', restated_count: 1 }),
  coffee: row('بحب القهوة من غير سكر.', { type: 'STABLE_PREFERENCE' }),
  allergy: row('عندي حساسية من الفول السوداني.'),
  football: row('بلعب كورة كل خميس.'),
  app: row('بشتغل على تطبيق لإدارة المصاريف اسمه "مصروفي".', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', last_stated_at: '2026-11-20T00:00:00+00:00' }),
  school: row('بفكر أنقل ليلى لمدرسة تانية.', { temporal: 'PLANNED', last_stated_at: '2026-11-25T00:00:00+00:00' }),
  nights: row('قررت أبطل أشتغل بالليل.', { type: 'DECISION_COMMITMENT', last_stated_at: '2026-11-28T00:00:00+00:00' }),
  pitch: row('بجهز عرض للمستثمرين الشهر الجاي.', { temporal: 'PLANNED', last_stated_at: '2026-11-30T00:00:00+00:00' }),
  funding: row('مشروع كريم محتاج تمويل.', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', last_stated_at: '2026-11-15T00:00:00+00:00' }),
  rust: row('بتعلم Rust في وقت فراغي.', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', last_stated_at: '2026-11-10T00:00:00+00:00' }),
  flat: row('بدور على شقة أكبر.', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', last_stated_at: '2026-10-01T00:00:00+00:00' }),
  course: row('ناوي أاخد كورس إدارة منتجات.', { temporal: 'PLANNED', last_stated_at: '2026-09-15T00:00:00+00:00' }),
};
const ALL = Object.values(ROWS);

describe('RECOVERY-01 Task 9 §10 — a knowledge-rich person in the ONE MEMORY slice', () => {
  const served = composeMemoryContext('إيه رأيك نبدأ نكتب الكود على طول؟', ALL, [], []);
  const servedContents = new Set(served.map((item) => item.content));

  it('every goal and every learned way of working reaches the model on an unrelated turn, beside identity and family', () => {
    for (const key of ['launch', 'weight', 'kids', 'discussFirst', 'simpleTech', 'examples', 'home', 'job', 'employer', 'married', 'wife', 'daughter', 'son'] as const) {
      expect([key, servedContents.has(ROWS[key].content)]).toEqual([key, true]);
    }
    expect(served.filter((item) => item.tier === 'CORE')).toHaveLength(MAX_CORE_ITEMS);
    expect(served.filter((item) => item.tier === 'CURRENT')).toHaveLength(MAX_CURRENT_ITEMS);
  });

  it('stays inside the unchanged budget: CORE inside its 40 % share, the whole slice inside MEMORY_BUDGET_BYTES', () => {
    const room = MEMORY_BUDGET_BYTES - memoryContextFixedBytes();
    const core = served.filter((item) => item.tier === 'CORE');
    expect(bytes(core) - memoryContextFixedBytes()).toBeLessThanOrEqual(Math.floor(room * CORE_BUDGET_SHARE));
    expect(bytes(served)).toBeLessThanOrEqual(MEMORY_BUDGET_BYTES);
  });

  it('what is left out is left out for a named reason, never for lack of a group\'s turn', () => {
    const picture = projectPersonalKnowledge(ALL);
    const inCore = new Set(picture.core.flatMap((unit) => unit.ids));
    const inCurrent = new Set(picture.current.flatMap((unit) => unit.ids));
    const omitted = ALL.filter((source) => !servedContents.has(source.content));
    const reason = (source: PersonalKnowledgeSource) =>
      isHistoricalKnowledge(source) ? 'HISTORICAL'
        : inCore.has(source.id) || inCurrent.has(source.id) ? 'BYTES'
          : ['TEMPORARY_STATE', 'DECISION_COMMITMENT'].includes(source.type) || source.temporal !== 'CURRENT' ? 'CURRENT_BOUND' : 'CORE_BOUND';
    expect(omitted.map((source) => [source.content, reason(source)])).toEqual([
      [ROWS.bank.content, 'HISTORICAL'],
      [ROWS.mother.content, 'CORE_BOUND'], [ROWS.brother.content, 'CORE_BOUND'], [ROWS.friend.content, 'CORE_BOUND'],
      [ROWS.allergy.content, 'CORE_BOUND'], [ROWS.football.content, 'CORE_BOUND'],
      [ROWS.flat.content, 'CURRENT_BOUND'], [ROWS.course.content, 'CURRENT_BOUND'],
    ]);
    // Never for bytes here: the knowledge-rich picture fits with room to spare for RECALLED.
    expect(omitted.some((source) => reason(source) === 'BYTES')).toBe(false);
  });

  it('a fact outside CORE and CURRENT comes back through retrieval when the turn is about it, beside the whole picture', () => {
    for (const key of ['flat', 'allergy', 'brother'] as const) {
      const recalled = composeMemoryContext(`سؤال عن ${ROWS[key].content}`, ALL, [], [hit(ROWS[key])]);
      expect(recalled.find((item) => item.content === ROWS[key].content)).toEqual(expect.objectContaining({ tier: 'RECALLED' }));
      expect(recalled.filter((item) => item.tier === 'CORE')).toHaveLength(MAX_CORE_ITEMS);
      expect(bytes(recalled)).toBeLessThanOrEqual(MEMORY_BUDGET_BYTES);
    }
    // An ended fact is recalled as history, never as the present.
    const past = composeMemoryContext('كنت بشتغل فين قبل كده؟', ALL, [], [hit(ROWS.bank)]);
    expect(past.find((item) => item.content === ROWS.bank.content)).toEqual(expect.objectContaining({ tier: 'RECALLED', standing: 'HISTORICAL' }));
  });

  it('a person with one large group still fills CORE from it: turns are never reserved for an empty group', () => {
    const familyOnly = Array.from({ length: 20 }, (_, n) => row(`مراتي قالت حاجة رقم ${n}.`, { subject: 'OTHER', person_relation: 'مراتي' }));
    expect(projectPersonalKnowledge(familyOnly).core.flatMap((unit) => unit.items)).toHaveLength(MAX_CORE_ITEMS);
  });
});
