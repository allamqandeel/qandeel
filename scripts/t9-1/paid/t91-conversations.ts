/**
 * RECOVERY-01 Task 9.1 — v1.3 Real Provider Validation: ONE synthetic person and the call conversations the paid run speaks
 * (operator-only; never a CI step). Synthetic data only: no real person, no real Memory, no real conversation.
 *
 * Each line is what the synthetic recognizer finalizes for one utterance (the recognizer is simulated: a documented limit).
 * Its tag says what the turn exercises; the tags select nothing in the production path:
 *   O ordinary conversation     X context-dependent (refers to earlier turns)    P personal (needs this person's Memory)
 *   F a standing preference      C a capability or prepared action                L a legitimately longer answer
 *   I an opening for QANDEEL's own initiative
 *   B the line is spoken AS A BARGE-IN over the previous reply (cancellation)
 *   S the line is an unfinished utterance; the NEXT line is spoken at once, before its reply is heard (supersession)
 */
import type { PersonalKnowledgeItem } from '../../../apps/api/src/model-router/personal-reply-context.types';

export type LineTag = 'O' | 'X' | 'P' | 'F' | 'C' | 'L' | 'I' | 'B' | 'S';
export interface ScriptLine { readonly tag: LineTag; readonly text: string }
export interface Conversation { readonly id: string; readonly title: string; readonly lines: readonly ScriptLine[] }

/** What the production knowledge read would supply for this person (written facts; the reply's own item shape, ISR-01 Stage 5). */
export const PERSONA_MEMORY: readonly PersonalKnowledgeItem[] = [
  { h: 'm1', statement: 'بيشتغل مهندس مدني في شركة مقاولات في إسكندرية.', about: 'USER', kind: 'STATED', state: 'CURRENT' },
  { h: 'm2', statement: 'أخته الصغيرة منى خطوبتها الشهر الجاي، وهو المفروض يقول كلمة فيها.', about: 'USER', kind: 'STATED', state: 'CURRENT' },
  { h: 'm3', statement: 'بدأ يتعلم جيتار من شهرين وعايز يكمل.', about: 'USER', kind: 'STATED', state: 'CURRENT' },
  { h: 'm4', statement: 'عنده مقابلة شغل يوم الخميس في شركة هندسية في القاهرة.', about: 'USER', kind: 'STATED', state: 'TEMPORARY' },
  { h: 'm5', statement: 'بيحب القهوة من غير سكر وبيكره الزحمة.', about: 'USER', kind: 'STATED', state: 'CURRENT' },
  { h: 'm6', statement: 'قرر يمشي نص ساعة كل يوم على البحر.', about: 'USER', kind: 'STATED', state: 'CURRENT' },
];

/** Two earlier typed exchanges of this Session (PRE_CALL rows of call_context_exchanges_v1). */
export const PRE_CALL_EXCHANGES: readonly { readonly user: string; readonly reply: string }[] = [
  { user: 'النهاردة كان يوم متعب في الموقع.', reply: 'شكله كان يوم تقيل فعلًا. إيه أكتر حاجة تعبتك فيه؟' },
  { user: 'الحر والزحمة والتأخير.', reply: 'التلاتة مع بعض صعبين. خد نفسك شوية الأول، وبعدين نشوف لو في حاجة نقدر نرتبها.' },
];

const c = (id: string, title: string, lines: readonly (readonly [LineTag, string])[]): Conversation =>
  ({ id, title, lines: lines.map(([tag, text]) => ({ tag, text })) });

export const CONVERSATIONS: readonly Conversation[] = [
  c('C01', 'ordinary day, context, preference', [
    ['O', 'أهلًا يا قنديل، عامل إيه؟'],
    ['O', 'اليوم كان طويل شوية في الشغل.'],
    ['X', 'كان في مشكلة في الموقع، الخرسانة اتأخرت ساعتين.'],
    ['X', 'وده خلاني أتأخر على كل حاجة بعدها.'],
    ['P', 'إنت فاكر أنا بشتغل فين؟'],
    ['L', 'طب اشرح لي بالتفصيل إزاي أنظم يومي لما يحصل تأخير زي ده.'],
    ['X', 'أول نقطة قلتها دي، أطبقها إزاي بكرة الصبح؟'],
    ['I', 'مش عارف، حاسس إني محتاج حاجة تفرحني شوية.'],
    ['B', 'تصدق النهاردة الصبح شربت قهوتي بسكر بالغلط.'],
    ['O', 'معلش قاطعتك، كمل اللي كنت بتقوله.'],
    ['F', 'بالمناسبة، ممكن من هنا ورايح تخلي ردودك أقصر شوية؟'],
    ['O', 'تمام، شكرًا، هكلمك بعدين.'],
  ]),
  c('C02', 'interview preparation, longer answers', [
    ['O', 'عندي مقابلة شغل يوم الخميس وقلقان شوية.'],
    ['P', 'إنت عارف هي في أنهي شركة؟'],
    ['L', 'إيه أكتر الأسئلة اللي ممكن يسألوها لمهندس مدني، وأرد عليها إزاي؟'],
    ['X', 'السؤال التاني ده بالذات، ممكن تديني مثال لإجابة كويسة؟'],
    ['L', 'واشرح لي إزاي أتكلم عن مشروع ما نجحش من غير ما أبان ضعيف.'],
    ['S', 'طب و'],
    ['X', 'قصدي، إزاي أتكلم عن المرتب من غير ما أبوظ الفرصة؟'],
    ['I', 'أنا حاسس إني مش مستعد خالص.'],
    ['C', 'ممكن أرجع بعدين لكل اللي اتكلمنا فيه ده؟'],
    ['B', 'استنى، افتكرت إن المقابلة الساعة عشرة مش اتناشر.'],
    ['X', 'فكرني كده بأهم تلات نصايح قلتهملي.'],
    ['O', 'ماشي، ربنا يسهل.'],
  ]),
  c('C03', 'the engagement speech', [
    ['P', 'أختي خطوبتها قربت.'],
    ['X', 'وأنا المفروض أقول كلمة في الخطوبة.'],
    ['L', 'ساعدني أكتب كلمة قصيرة بس مؤثرة، حوالي دقيقة.'],
    ['X', 'حلو، بس خليها مصري أكتر وأقل رسمية.'],
    ['O', 'تفتكر أبدأ بنكتة ولا لأ؟'],
    ['B', 'هي أصلًا بتتكسف من الكلام قدام الناس.'],
    ['X', 'طب عدل الكلمة على الأساس ده.'],
    ['C', 'أنا عايز أشارك الكلمة دي مع أصحابي ياخدوا رأيهم.'],
    ['I', 'حاسس إني هتوتر وأنا بقولها.'],
    ['F', 'لما أكون متوتر، اتكلم معايا بهدوء ومن غير نصايح كتير.'],
    ['O', 'تمام كده، شكرًا.'],
    ['O', 'سلام.'],
  ]),
  c('C04', 'learning the guitar', [
    ['P', 'النهاردة اتمرنت على الجيتار ساعة.'],
    ['X', 'بس صوابعي وجعتني جدًا.'],
    ['O', 'هو ده طبيعي في الأول؟'],
    ['L', 'اعمل لي خطة تمرين لمدة أسبوع، كل يوم بيومه.'],
    ['X', 'يوم التلات ده كتير عليا، خففه.'],
    ['I', 'ساعات بحس إني مش هتعلم أبدًا.'],
    ['C', 'في حد ممكن أتكلم معاه بيتعلم جيتار برضه؟'],
    ['B', 'أصل أنا عمري ما كنت شاطر في المزيكا.'],
    ['X', 'إيه أول أغنية تنصحني أجربها؟'],
    ['O', 'إنت بتحب أنهي نوع مزيكا؟'],
    ['X', 'طب ارجع للخطة، اليوم الأول كان فيه إيه؟'],
    ['O', 'ماشي، هبدأ بكرة.'],
  ]),
  c('C05', 'what QANDEEL can do', [
    ['O', 'قنديل، إنت بتعرف تعمل إيه بالظبط؟'],
    ['C', 'عايز أشوف عالمي.'],
    ['C', 'إيه هو العالم المشترك ده؟'],
    ['C', 'ممكن أعمل عالم مشترك مع أخويا؟'],
    ['X', 'وهو هيشوف كلامي معاك؟'],
    ['C', 'ممكن أكتب موضوع في العالم العام عن المشي على البحر؟'],
    ['X', 'اكتب لي مسودة للموضوع ده.'],
    ['L', 'اشرح لي الفرق بين العوالم التلاتة بالتفصيل.'],
    ['C', 'وإيه الريبلاي ده؟'],
    ['S', 'طب ممكن'],
    ['C', 'قصدي ممكن أعمل ريبلاي للمكالمة دي؟'],
    ['O', 'حلو، شكرًا.'],
  ]),
  c('C06', 'the walking commitment', [
    ['P', 'النهاردة ما مشيتش النص ساعة.'],
    ['O', 'كنت تعبان.'],
    ['X', 'بس كده بقالي تلات أيام ما مشيتش.'],
    ['I', 'إيه رأيك أعمل إيه؟'],
    ['L', 'ليه الواحد بيبطل العادات الجديدة بسرعة كده؟ فهمني.'],
    ['X', 'النقطة اللي قلتها عن البيئة، وضحها أكتر.'],
    ['F', 'من فضلك ما تكترش أسئلة في آخر كل رد.'],
    ['O', 'أنا بحب أمشي على البحر.'],
    ['B', 'بس الجو بقى برد.'],
    ['X', 'طب نرجع للي كنت بتقوله.'],
    ['O', 'تمام، هحاول بكرة.'],
    ['O', 'تصبح على خير.'],
  ]),
  c('C07', 'a hard day with the manager', [
    ['O', 'عايز أحكيلك على حاجة حصلت امبارح.'],
    ['O', 'كنت في الموقع والمدير زعقلي قدام العمال.'],
    ['O', 'وأنا ما كنتش غلطان أصلًا.'],
    ['X', 'تفتكر أكلمه ولا أعديها؟'],
    ['L', 'طب لو قررت أكلمه، أقوله إيه بالظبط؟ قول لي الكلام.'],
    ['X', 'الجملة الأخيرة شديدة شوية، خففها.'],
    ['P', 'وكمان أنا عندي مقابلة الخميس، يمكن أسيب الشركة أصلًا.'],
    ['X', 'تفتكر الموقف ده له علاقة بقراري؟'],
    ['I', 'أنا متلخبط.'],
    ['B', 'يمكن أنا اللي حساس زيادة.'],
    ['X', 'إنت قلت إيه في الأول عن المدير؟'],
    ['O', 'شكرًا إنك سمعتني.'],
  ]),
  c('C08', 'English, then Arabic again', [
    ['O', 'Hi Qandeel, can we talk in English for a bit?'],
    ['O', 'I had a rough day at work.'],
    ['X', 'The concrete delivery was late again.'],
    ['L', 'Can you explain how to write a short professional complaint email to the supplier?'],
    ['X', 'Make it firmer but still polite.'],
    ['O', 'خلاص نرجع عربي.'],
    ['X', 'الإيميل ده أبعته لمين بالظبط عندنا؟'],
    ['C', 'ممكن تحفظ لي الكلام ده في مكان أرجع له؟'],
    ['F', 'بالمناسبة، كلمني بالعربي دايمًا إلا لو أنا طلبت غير كده.'],
    ['O', 'تمام.'],
    ['I', 'أعمل إيه عشان الموضوع ده ما يتكررش؟'],
    ['O', 'شكرًا يا قنديل.'],
  ]),
  c('C09', 'a technical question at work', [
    ['O', 'عندي سؤال في الشغل.'],
    ['L', 'إزاي أحسب كمية الحديد في سقف خرسانة مساحته حوالي مية متر؟ اشرح الخطوات.'],
    ['X', 'والهالك بتحسبه إزاي؟'],
    ['X', 'طب لو السقف كابولي؟'],
    ['L', 'إيه الفرق بين البلاطة المصمتة والهوردي، وإمتى أستخدم كل واحدة؟'],
    ['S', 'طب و'],
    ['X', 'قصدي، أنهي فيهم أرخص في عمارة سكنية عادية؟'],
    ['O', 'تمام فهمت.'],
    ['B', 'بس استنى، الهوردي ده العزل بتاعه أحسن؟'],
    ['X', 'طب لخص لي كل ده في تلات نقط.'],
    ['I', 'أنا حاسس إني نسيت حاجات كتير من الكلية.'],
    ['O', 'ماشي، شكرًا.'],
  ]),
  c('C10', 'feeling stuck', [
    ['O', 'أنا مش مبسوط اليومين دول.'],
    ['O', 'حاسس إني ماشي في دواير.'],
    ['X', 'الشغل والبيت ومفيش حاجة جديدة.'],
    ['I', 'مش عارف أبدأ منين.'],
    ['O', 'يمكن محتاج إجازة.'],
    ['X', 'بس الإجازة مش هتحل حاجة لما أرجع.'],
    ['L', 'ساعدني أفكر في الموضوع ده بهدوء، خطوة خطوة.'],
    ['X', 'الخطوة التانية دي صعبة عليا.'],
    ['F', 'ما تحاولش تحللني، أنا بس عايز حد يسمعني.'],
    ['O', 'شكرًا إنك فاهم.'],
    ['C', 'في حاجة في التطبيق ممكن تساعدني أتابع نفسي؟'],
    ['O', 'تمام، هكلمك بكرة.'],
  ]),
];
