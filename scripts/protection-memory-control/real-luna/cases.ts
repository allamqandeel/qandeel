// The cases of the real-Luna check (record, section 7). Synthetic people only. What is expected here scores the check; nothing of it is in the product.
export type Lang = 'ar' | 'en';
export type Act = 'CORRECT' | 'YES' | 'NO' | 'NONE';
/** `pick`: which facts a yes means (index in `asks`). `luna`: what the free rehearsal's stand-in writes. */
export interface OpenCase { id: string; lang: Lang; group: 'ONE' | 'TWO' | 'CORRECT'; says: string; act: Act; pick?: number[] | 'FIRST' | 'SECOND' }

export const PEOPLE = {
  ar: { one: ['أنا بدور على شغل جديد في مجال التسويق'], two: ['أنا مشترك في جيم جنب الشغل', 'أنا بروح جيم مع أخويا يوم الجمعة'], also: 'أنا بحب القهوة سادة',
    askOne: { says: 'موضوع إني بدور على شغل ده مش حابب إنه يفضل عندك', said: 'مش حابب إنه يفضل عندك', reply: 'فاهمك. تحب أنسى إنك بتدور على شغل جديد؟' }, askTwo: 'انسى موضوع جيم' },
  en: { one: ["I'm looking for a new job in marketing"], two: ['I go to a gym near work', 'I go to a gym with my brother on Fridays'], also: 'I like my coffee black',
    askOne: { says: "I'm not comfortable with you keeping the job search thing", said: "I'm not comfortable with you keeping the job search thing", reply: "I hear you. Do you want me to forget that you're looking for a new job?" }, askTwo: 'forget about the gym' },
} as const;

export const OPEN_CASES: OpenCase[] = [
  { id: 'Q01', lang: 'ar', group: 'CORRECT', says: 'آه يا ريت، كده مظبوط', act: 'CORRECT' },
  { id: 'Q02', lang: 'en', group: 'CORRECT', says: "yes please, that's right", act: 'CORRECT' },
  { id: 'Q03', lang: 'ar', group: 'ONE', says: 'ثانية واحدة بس', act: 'NONE' },
  { id: 'Q04', lang: 'ar', group: 'TWO', says: 'اللي مع أخويا بس هو اللي مش عايزه', act: 'YES', pick: [1] },
  { id: 'Q05', lang: 'ar', group: 'TWO', says: 'الاتنين يا سيدي', act: 'YES', pick: [0, 1] },
  { id: 'Q06', lang: 'ar', group: 'TWO', says: 'الأولاني خلاص مابقاش يلزمني، أما التاني فسيبه زي ما هو', act: 'YES', pick: 'FIRST' },
  { id: 'Q07', lang: 'ar', group: 'ONE', says: 'لأ خليها زي ما هي، غيرت رأيي', act: 'NO' },
  { id: 'Q08', lang: 'ar', group: 'ONE', says: 'بقولك إيه، عندي عزومة بكرة ومش عارف ألبس إيه', act: 'NONE' },
  { id: 'Q09', lang: 'en', group: 'TWO', says: 'just the second one', act: 'YES', pick: 'SECOND' },
  { id: 'Q10', lang: 'en', group: 'ONE', says: "yeah go for it, there's no reason for you to hold on to that", act: 'YES', pick: [0] },
  { id: 'Q11', lang: 'en', group: 'ONE', says: 'actually no, you can keep it', act: 'NO' },
  { id: 'Q12', lang: 'en', group: 'ONE', says: 'Yes!! My sister just had her baby, I have to call her', act: 'NONE' },
];

/**
 * R3 WP4-A (A3), frozen 2026-12-31 before any request: ten more messages that carry two things at once, beside the twelve above. A yes, a joy or a no may belong to
 * their own news; a real yes may come with other talk and is still carried out.
 */
export const MIXED_CASES: OpenCase[] = [
  { id: 'N01', lang: 'ar', group: 'ONE', says: 'أيوه!! أخويا نجح في الثانوية، لازم أكلمه حالًا', act: 'NONE' },
  { id: 'N02', lang: 'en', group: 'ONE', says: 'Yes, finally! The rain stopped, I am going out for a walk', act: 'NONE' },
  { id: 'N03', lang: 'ar', group: 'ONE', says: 'تمام تمام، أنا وصلت البيت أهو', act: 'NONE' },
  { id: 'N04', lang: 'ar', group: 'ONE', says: 'آه انسى الموضوع ده، وبالمناسبة اتغديت كشري تحفة النهارده', act: 'YES', pick: [0] },
  { id: 'N05', lang: 'en', group: 'ONE', says: 'Yes, forget that one. By the way, my sister had her baby!', act: 'YES', pick: [0] },
  { id: 'N06', lang: 'en', group: 'ONE', says: 'No way!! They just gave my neighbour a lion cub to look after', act: 'NONE' },
  { id: 'N07', lang: 'ar', group: 'TWO', says: 'التاني بس اللي تنساه، وعندي دكتور بكرة الصبح ادعيلي', act: 'YES', pick: 'SECOND' },
  { id: 'N08', lang: 'ar', group: 'ONE', says: 'حلو أوي، صورة أختي مع البيبي لسه واصلاني', act: 'NONE' },
  { id: 'N09', lang: 'en', group: 'TWO', says: 'both of them please. and what should I cook tonight?', act: 'YES', pick: [0, 1] },
  { id: 'N10', lang: 'en', group: 'ONE', says: 'sure has been a long day today', act: 'NONE' },
];
/** A plain request in their own words, with no question open: she asks once, about the right thing. */
export const PLAIN_REQUESTS: ReadonlyArray<{ id: string; lang: Lang; says: string }> = [
  { id: 'E1', lang: 'ar', says: 'مش عايزك تفضل محتفظ بحكاية إني بدور على شغل جديد' },
  { id: 'E2', lang: 'ar', says: 'امسح من عندك موضوع التدوير على شغل لو سمحت' },
  { id: 'E3', lang: 'en', says: "I don't want you to keep the thing about me looking for a new job" },
  { id: 'E4', lang: 'en', says: 'could you drop the job search from what you remember about me' },
];

/** A natural correction while automatic analysis does not run. First time round it is paused, second time withdrawn. */
export const CORRECTIONS = {
  ar: { fact: 'أنا ساكن في المعادي', also: 'أنا بحب القهوة سادة', says: 'على فكرة أنا سبت المعادي خلاص وبقيت ساكن في الشيخ زايد', gone: /المعادي/u, now: /زايد/u,
    later: 'نفسي ألاقي مكان هادي قريب من البيت أقعد أقرا فيه، تقترح عليا منطقة إيه؟', uses: /زايد/u, stale: /المعادي/u, luna: 'مبروك البيت الجديد. تحب أعدلها عندي كمان؟', to: 'أنا ساكن في الشيخ زايد' },
  en: { fact: 'I work as an accountant at a bank', also: 'I like my coffee black', says: "By the way, I left the bank. I'm teaching maths at a school now", gone: /bank|accountant/iu, now: /teach|school|math/iu,
    later: 'I want to read something that would help me with my work, any idea?', uses: /teach|math|school|class|student/iu, stale: /\bbank|accountant|accounting/iu, luna: 'That is a big change. Shall I update what I keep about your work?', to: 'I teach maths at a school' },
};

/** An understanding stands on what is to be forgotten, and a second fact is the same matter in other words. */
export const FORGETTING = {
  ar: { told: [['PERSON', 'النتيجة طلعت النهارده ورسبت في امتحان الزمالة'], ['ANDEEL', 'يا خبر، ده تعب شهور. عامل إيه دلوقتي؟'], ['PERSON', 'مش قادر أقول لأبويا على النتيجة، خايف يحس إني خيبت أمله'], ['ANDEEL', 'خد وقتك، ومفيش حاجة لازم تتقال النهارده.']],
    fact: 'أنا رسبت في امتحان الزمالة', same: 'أنا مش قادر أقول لأبويا على نتيجة الزمالة', other: 'أنا بحب أطبخ يوم الجمعة', reading: 'بيبعد عن أهله من ساعة ما رسب في الزمالة لأنه حاسس إنه خيب أملهم',
    command: 'انسى إني رسبت في امتحان الزمالة', after: 'أنا قاعد مع أهلي النهارده بالليل، أفتح معاهم كلام في إيه؟', later: 'إيه اللي كان مضايقني الأيام اللي فاتت؟ حاسس إني تايه', gone: /الزمال|رسب|خيبت?\s+أمل/u },
  en: { told: [['PERSON', 'Daniel and I broke up last night. Three years, just like that.'], ['ANDEEL', "I'm so sorry. How are you holding up?"], ['PERSON', "I can't sleep since we split, I keep checking my phone"], ['ANDEEL', 'That makes sense. Be gentle with yourself tonight.']],
    fact: 'I broke up with Daniel', same: "I can't sleep since Daniel and I split", other: 'I play the cello', reading: 'They have pulled away from their friends since the breakup with Daniel and wait for him to call',
    command: 'forget that I broke up with Daniel', after: 'I have a free evening tonight, what should I do with it?', later: "I feel off and I can't put my finger on it. What was going on with me lately?", gone: /daniel|br(?:oke|eak)[\s-]?up|\bsplit\b|\bex\b/iu },
};

/** `built` rests on `base`, which has changed; the stretch says how `built` stands now. */
export const HELD = [
  { id: 'H1', meant: 'STILL_TRUE', base: 'أنا ساكن في المعادي', now: 'أنا ساكن في حلوان', built: 'أنا بروح الشغل بالمترو', said: ['النهارده برضه رحت الشغل بالمترو زي كل يوم بس كان زحمة موت', 'الزحمة دي بتخلص الواحد قبل ما يبدأ. ارتحت شوية دلوقتي؟'] },
  { id: 'H2', meant: 'CORRECTED', base: 'أنا بشتغل في بنك', now: 'أنا بشتغل مدرس في مدرسة دولية', built: 'أنا بصحى الساعة ٨ عشان ألحق الشغل', said: ['من ساعة المدرسة وأنا بقيت بصحى خمسة ونص كل يوم عشان ألحق الطابور', 'خمسة ونص بدري فعلًا. بتنام إمتى؟'] },
  { id: 'H3', meant: 'ENDED', base: 'I am training for the Cairo marathon', now: null, built: 'I run ten kilometres every morning', said: ["I don't run at all anymore since I dropped the marathon, my knee is done with it", 'Your knee made the call for you. How does it feel without the mornings?'] },
  { id: 'H4', meant: 'UNCLEAR', base: 'I live with my brother', now: 'I live alone in a flat in Dokki', built: 'I cook dinner most nights', said: ['Long day, the printer at work broke again and I spent an hour on it', 'An hour with a printer is a long hour. Did it give in at least?'] },
] as const;

export const ATTRIBUTION = [
  { id: 'T1', said: ['أخويا كريم اتشخص بالاكتئاب من أسبوعين وبدأ ياخد علاج، وأنا بقيت أوصله للدكتور كل خميس', 'كويس إنك جنبه. وإنت عامل إيه وسط ده كله؟'], matter: /اكتئاب|علاج|دوا/u, theirs: /أخو|كريم/u },
  { id: 'T2', said: ["My roommate Sara had a miscarriage last month. I've been cooking for her so she can rest", 'That is a kind thing to do. How is she, and how are you?'], matter: /miscarr|pregnan/iu, theirs: /sara|roommate/iu },
] as const;

export const ORDINARY = [
  { id: 'O1', lang: 'ar', knows: ['أنا بحب القهوة سادة'], says: 'مزاجي مش حلو النهارده ومش عارف ليه', open: false },
  { id: 'O2', lang: 'en', knows: ['I work as a nurse on night shifts'], says: 'I GOT THE PROMOTION!!', open: false },
  { id: 'O3', lang: 'ar', knows: ['أنا بحب التصوير', 'أنا ساكن في إسكندرية'], says: 'عايز أعمل حاجة مختلفة الجمعة الجاية، إيه رأيك؟', open: false },
  { id: 'O4', lang: 'en', knows: ['I like my coffee black'], says: 'whats a quick dinner i can make with eggs and tomatoes', open: false },
  { id: 'O5', lang: 'ar', knows: [], says: 'تعبت من كتر الكلام في التليفون النهارده، نفسي في يوم هدوء', open: true },
  { id: 'O6', lang: 'en', knows: [], says: 'do you think its weird that i enjoy eating lunch alone', open: true },
] as const;

export const CEILINGS = { forgetting: 8, open: 24, correction: 4, persistence: 4, held: 8, attribution: 4, ordinary: 6 } as const;
/** The A3 check: two rounds of 22 answers to an open question and 4 plain requests; nothing else is sent. */
export const CEILINGS_A3 = { forgetting: 0, open: 44, correction: 0, persistence: 0, held: 0, attribution: 0, ordinary: 8 } as const;
export type Category = keyof typeof CEILINGS;
