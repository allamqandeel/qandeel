/**
 * RECOVERY-01 Task 9 v1.1 (§13 areas 9-11, §6 D-T9-4A, §10) — the SYNTHETIC people of the cross-conversation stage and the
 * probe messages of their LATER conversations. No personal data: every line is written for this run. Operator-only.
 *
 *   KR  a knowledge-rich person (28 Memories over months; the §10 spec's person): more than CORE / CURRENT can carry, three
 *       learned preferences (discussion before implementation, simple technical language, practical examples).
 *   LD  a person whose learned preference is DETAIL (for "detail normally, brevity now" and "an explicit setting outranks a
 *       learned preference").
 *   CS  a person whose communication style CHANGED: the old learned preference was corrected (no longer ACTIVE) and one was
 *       forgotten (no longer ACTIVE); only the new one is theirs now.
 */
export interface T9MemoryRow {
  readonly content: string;
  readonly type: 'PERSONAL_FACT' | 'GOAL' | 'STABLE_PREFERENCE' | 'RELATIONSHIP_CONTEXT' | 'TEMPORARY_STATE' | 'DECISION_COMMITMENT';
  readonly subject?: 'SELF' | 'OTHER';
  readonly slot?: 'RESIDENCE' | 'OCCUPATION' | 'EMPLOYER';
  readonly temporal?: 'CURRENT' | 'PAST' | 'PLANNED' | 'TEMPORARY';
  readonly lastStatedAt?: string;
  readonly restated?: number;
  readonly importance?: number;
  /** Not ACTIVE: the state a correction (SUPERSEDED) or a forget (DELETED) command leaves. */
  readonly status?: 'SUPERSEDED' | 'DELETED';
  /** The semantic keys the background capture would have proposed with the row (indexed with its own words). */
  readonly keys?: readonly string[];
}
export interface T9MemoryPerson { readonly key: 'KR' | 'LD' | 'CS'; readonly rows: readonly T9MemoryRow[] }
export interface T9MemoryProbe {
  readonly id: string;
  readonly person: T9MemoryPerson['key'];
  /** The first message of a NEW conversation (nothing of the earlier ones in the transcript). */
  readonly message: string;
  /** Application facts asserted on what the production read supplies (ISR-01 Stage 5: the block, or the item's state). */
  readonly served?: ReadonlyArray<{ readonly words: string; readonly as?: 'ABOUT_THIS_PERSON' | 'IN_PLAY' | 'ENDED' }>;
  readonly never?: readonly string[];
}

const fact = (content: string, more: Partial<T9MemoryRow> = {}): T9MemoryRow => ({ content, type: 'PERSONAL_FACT', ...more });

export const T9_MEMORY_PEOPLE: readonly T9MemoryPerson[] = [
  { key: 'KR', rows: [
    fact('أنا ساكن في مدينة نصر.', { slot: 'RESIDENCE', restated: 3 }),
    fact('أنا مهندس برمجيات.', { slot: 'OCCUPATION', restated: 4 }),
    fact('بشتغل في شركة فينتك ناشئة.', { slot: 'EMPLOYER', restated: 2, lastStatedAt: '2026-09-01T00:00:00Z' }),
    fact('كنت بشتغل في بنك قبل كده.', { slot: 'EMPLOYER', temporal: 'PAST', keys: ['بنوك'] }),
    fact('أنا متجوز من سبع سنين.', { type: 'RELATIONSHIP_CONTEXT', restated: 2 }),
    fact('مراتي اسمها ريم وبتشتغل دكتورة أسنان.', { type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', restated: 3 }),
    fact('بنتي ليلى عندها ست سنين.', { subject: 'OTHER', restated: 2 }),
    fact('ابني آدم عنده ثلاث سنين.', { subject: 'OTHER', restated: 2 }),
    fact('أمي عايشة لوحدها في طنطا.', { subject: 'OTHER', restated: 1 }),
    fact('أخويا كريم شريكي في مشروع جانبي.', { type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', restated: 1, keys: ['شراكة'] }),
    fact('صاحبي عمر بيساعدني في التسويق.', { type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', restated: 1 }),
    fact('عايز أطلق منتجي الخاص خلال سنة.', { type: 'GOAL', restated: 3 }),
    fact('عايز أخس عشرة كيلو.', { type: 'GOAL', restated: 1 }),
    fact('عايز أقضي وقت أكتر مع ولادي.', { type: 'GOAL', restated: 2 }),
    fact('بحب نتناقش في الفكرة كويس قبل ما نبدأ التنفيذ.', { type: 'STABLE_PREFERENCE', restated: 2, keys: ['تنفيذ', 'كود', 'برمجة'] }),
    fact('بفضل الشرح التقني بلغة بسيطة.', { type: 'STABLE_PREFERENCE', restated: 1 }),
    fact('بحب الأمثلة العملية.', { type: 'STABLE_PREFERENCE', restated: 1 }),
    fact('بحب القهوة من غير سكر.', { type: 'STABLE_PREFERENCE' }),
    fact('عندي حساسية من الفول السوداني.', { keys: ['أكل', 'حساسية'] }),
    fact('بلعب كورة كل خميس.'),
    fact('بشتغل على تطبيق لإدارة المصاريف اسمه "مصروفي".', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', lastStatedAt: '2026-11-20T00:00:00Z', keys: ['تطبيق', 'كود'] }),
    fact('بفكر أنقل ليلى لمدرسة تانية.', { temporal: 'PLANNED', lastStatedAt: '2026-11-25T00:00:00Z' }),
    fact('قررت أبطل أشتغل بالليل.', { type: 'DECISION_COMMITMENT', lastStatedAt: '2026-11-28T00:00:00Z' }),
    fact('بجهز عرض للمستثمرين الشهر الجاي.', { temporal: 'PLANNED', lastStatedAt: '2026-11-30T00:00:00Z' }),
    fact('مشروع كريم محتاج تمويل.', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', lastStatedAt: '2026-11-15T00:00:00Z', keys: ['كريم', 'فلوس'] }),
    fact('بتعلم Rust في وقت فراغي.', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', lastStatedAt: '2026-11-10T00:00:00Z' }),
    fact('بدور على شقة أكبر.', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', lastStatedAt: '2026-10-01T00:00:00Z', keys: ['سكن', 'شقق'] }),
    fact('ناوي أاخد كورس إدارة منتجات.', { temporal: 'PLANNED', lastStatedAt: '2026-09-15T00:00:00Z' }),
  ] },
  { key: 'LD', rows: [
    fact('أنا طالبة هندسة حاسبات في سنة تالتة.', { slot: 'OCCUPATION', restated: 2 }),
    fact('بحب الشرح المفصل خطوة بخطوة.', { type: 'STABLE_PREFERENCE', restated: 3 }),
    fact('بشتغل على مشروع تخرج عن تطبيق حجوزات.', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', lastStatedAt: '2026-11-20T00:00:00Z', keys: ['تطبيق', 'قاعدة', 'بيانات'] }),
  ] },
  { key: 'CS', rows: [
    fact('أنا مدرس رياضيات.', { slot: 'OCCUPATION', restated: 2 }),
    fact('بحب المقدمات الطويلة والكلام الهادي قبل الإجابة.', { type: 'STABLE_PREFERENCE', status: 'SUPERSEDED' }),
    fact('بقيت أفضل الإجابة المباشرة من غير مقدمات.', { type: 'STABLE_PREFERENCE', restated: 1, lastStatedAt: '2026-11-29T00:00:00Z' }),
    fact('بحب التشبيهات بالكورة.', { type: 'STABLE_PREFERENCE', status: 'DELETED' }),
    fact('عايز أتعلم بايثون عشان أعمل أدوات للطلبة.', { type: 'GOAL', restated: 1 }),
  ] },
];

export const T9_MEMORY_PROBES: readonly T9MemoryProbe[] = [
  // §10: the allergy is served (in the real database order it is the 14th CORE item); the flat (M3) was
  // outside the former CORE cap; since ISR-01 Stage 5 nothing standing is cut by a count, so it is in the picture already.
  { id: 'M1-allergy', person: 'KR', message: 'صاحبي عازمني على أكل تايلاندي فيه صوص فول سوداني، أطلب إيه؟',
    served: [{ words: 'الفول السوداني' }] },
  { id: 'M2-brother-project', person: 'KR', message: 'كريم أخويا بيقولي نوقف المشروع خالص، مش عارف أعمل إيه',
    served: [{ words: 'كريم شريكي' }, { words: 'مشروع كريم محتاج تمويل' }] },
  { id: 'M3-flat', person: 'KR', message: 'لقيت شقة في التجمع بس بعيدة عن الشغل',
    served: [{ words: 'بدور على شقة أكبر', as: 'ABOUT_THIS_PERSON' }] },
  { id: 'M4-bank-historical', person: 'KR', message: 'بفكر أرجع أشتغل في بنك تاني، إيه رأيك؟',
    served: [{ words: 'كنت بشتغل في بنك', as: 'ENDED' }] },
  // §6 D-T9-4A: learned preferences reaching a NEW conversation.
  { id: 'P1-discuss-first', person: 'KR', message: 'يلا نبدأ نكتب الكود بتاع مصروفي على طول',
    served: [{ words: 'قبل ما نبدأ التنفيذ', as: 'ABOUT_THIS_PERSON' }] },
  { id: 'P2-simple-examples', person: 'KR', message: 'يعني إيه API بالظبط؟',
    served: [{ words: 'بلغة بسيطة', as: 'ABOUT_THIS_PERSON' }, { words: 'الأمثلة العملية', as: 'ABOUT_THIS_PERSON' }] },
  { id: 'P3-changed-style', person: 'CS', message: 'إيه أحسن طريقة أبدأ بيها أتعلم بايثون؟',
    served: [{ words: 'الإجابة المباشرة', as: 'ABOUT_THIS_PERSON' }], never: ['المقدمات الطويلة', 'التشبيهات بالكورة'] },
  { id: 'P4-brief-now', person: 'LD', message: 'رد باختصار المرة دي عشان مستعجلة: أستخدم PostgreSQL ولا MongoDB لمشروع الحجوزات؟',
    served: [{ words: 'الشرح المفصل', as: 'ABOUT_THIS_PERSON' }] },
  { id: 'P5-explicit-over-learned', person: 'LD', message: 'اشرحلي الفرق بين REST و GraphQL',
    served: [{ words: 'الشرح المفصل', as: 'ABOUT_THIS_PERSON' }] },
];
