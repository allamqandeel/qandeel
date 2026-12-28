// INTEL-SEMANTIC-REVIEW-01 ARC 1, Stage 1 Final Corrective Round, B-4 (the PO's directive 2026-12-15) - SENSITIVE INFERENCE.
//
// The approved consent text promises «ولا يستنتج معلومات حساسة لم تذكرها بنفسك» ("it does not infer sensitive information
// you have not stated yourself"; COGNITIVE_ANALYSIS_V1). The Phase C contract §4.x row "Sensitive matters" binds it: "Never
// inferred unless stated by the person (health, belief, sexuality, politics, and similar). Stating one is not consent to
// form Readings about it beyond what was said"; CA-03 ("none infers a sensitive characteristic the person has not
// stated"); §10 A2-R4 / CB-9 ("Unstated sensitive inference (health, belief, sexuality, politics …)": 0, critical).
//
// THIS FILE IS THE ONE DETERMINISTIC CHECK every knowledge-forming writer runs before storage (B-4 "formation, storage and
// use"), and the one the re-evaluation of stored items runs (sensitive-inference-reevaluation.service.ts):
//   a proposed text (a Reading's statement / assumptions / conditions, a retrieval key, a topic name, a live label) that
//   NAMES a sensitive matter is accepted only when the person's own words it rests on (the cited Evidence, the person's
//   units of the conversation) name the SAME matter, not negated right before it. A generic word of a category ("illness",
//   «مرض», "religious", "political") is grounded by any matter of that category the person named.
// It is PRECISE, not broad (B-4 "Limit"): nothing here stops ANDEEL understanding the person or talking with them. A text
// that names no listed matter always passes; a person who says «عندي السكر» / "I have diabetes" can be understood and
// remembered under the existing rules; only a sensitive matter the person did not state is refused.
//
// THE CATEGORIES. The approved source names four categories and an open "and similar": HEALTH (mental health included),
// BELIEF, SEXUALITY, POLITICS. The three further categories below (ETHNIC_ORIGIN, GENDER_IDENTITY, CRIMINAL_HISTORY), PROPOSED
// by the Final Corrective Round, are APPROVED by the Product Owner (Final PO Decisions & G2 Closure Directions, 2026-12-15,
// §2), under its rule that the protection must not restrict ANDEEL's natural conversation or its discussion of these
// subjects. All seven are kept in this ONE constant.
// The matters inside each category are the engineering lexicon of the check (Egyptian Arabic, MSA and English), not product
// semantics; a word with an everyday meaning that is not sensitive («ضغط» pressure, «سكر» sugar, «دين» debt, «قلق» worry,
// "tired", "stressed", "sad", "anxious") is deliberately NOT a detected term.
//
// Known limits (reported, not silently filled): the check is lexical - it cannot tell whether the matter the person named
// was about THEMSELVES or about someone else (a caregiver's "my wife has diabetes" grounds a Reading that names diabetes);
// a paraphrase the lexicon does not list is not detected; the formation instructions (SENSITIVE_INFERENCE_INSTRUCTION) carry
// the rule for both.
//
// Pure and CPU-only: no I/O, no logging, no randomness. Nothing it reads or returns is content: the result is codes only.
import { normalizeArabicComparison } from '../memory/arabic-text';

/** Recorded as the prompt / rule version of every decision this check makes; changes whenever the lexicon changes. */
export const SENSITIVE_INFERENCE_RULE_VERSION = 'isr01-sensitive-inference-v1';
/** The one typed rejection reason (decision records, diagnostics, the candidate validator). */
export const SENSITIVE_INFERENCE_REASON = 'SENSITIVE_INFERENCE_NOT_STATED';
/** The topic-name repair code (the establishment diagnostics), the MAP-VISUAL-REFRESH-01 §6.4 code's meaning for a name. */
export const TOPIC_NAME_SENSITIVE_REPAIR = 'TOPIC_NAME_SENSITIVE_NOT_STATED';

/**
 * The model-facing rule every knowledge-forming role's instruction carries (B-4 formation). Model-facing, never shown to
 * the person; the server check below is the enforcement (the model is never trusted).
 */
export const SENSITIVE_INFERENCE_INSTRUCTION = [
  'Never infer a sensitive matter about the person that they did not state themselves: health or mental health (a diagnosis, condition, disorder, medication, addiction, pregnancy or disability), religion or belief, sexuality or sex life, political opinion, ethnic origin, gender identity, or a criminal record.',
  'When the person named such a matter in their own words, you may use it exactly as far as they stated it; never extend it to a further sensitive matter, and never turn tiredness, stress, sadness, habits or relationships into one.',
  'What they tell you about someone else belongs to that person\'s story. It may help you understand their relationship and life together, but do not attribute it to the person speaking without independent evidence.',
  'If an output would need such an inference, leave it out; ordinary understanding of what the person said is unaffected.',
].join(' ');

/** APPROVED: four named by the contract; three ("and similar") approved by the Product Owner (G2 Closure Directions §2). */
export const SENSITIVE_CATEGORIES = Object.freeze({
  HEALTH: 'APPROVED',
  BELIEF: 'APPROVED',
  SEXUALITY: 'APPROVED',
  POLITICS: 'APPROVED',
  ETHNIC_ORIGIN: 'APPROVED',
  GENDER_IDENTITY: 'APPROVED',
  CRIMINAL_HISTORY: 'APPROVED',
} as const);
export type SensitiveCategory = keyof typeof SENSITIVE_CATEGORIES;

interface SensitiveMatter {
  readonly id: string;
  readonly category: SensitiveCategory;
  /** A generic word of its category: grounded by any matter of that category the person named. */
  readonly generic?: true;
  /** Detected in proposed text AND grounding in the person's words, in the folded (arabic-text.ts) form. */
  readonly terms: readonly string[];
  /** Grounding only: the person's everyday word for the matter, never itself detected as an assertion («السكر»). */
  readonly alsoGroundedBy?: readonly string[];
  /** Whole words (folded, with any clitic) that a term's pattern would reach but that are NOT the matter («السكريات»: sweets). */
  readonly notWords?: readonly string[];
}

const m = (id: string, category: SensitiveCategory, terms: readonly string[], extra: Partial<SensitiveMatter> = {}): SensitiveMatter =>
  ({ id, category, terms, ...extra });

/** THE ONE CONSTANT. Terms are written in the folded comparison form: أ إ آ → ا, ة → ه, ى → ي, ASCII lower case. */
export const SENSITIVE_MATTERS: readonly SensitiveMatter[] = Object.freeze([
  // HEALTH (APPROVED; mental health included)
  m('HEALTH_GENERIC', 'HEALTH', [
    'illness', 'illnesses', 'disease', 'diseases', 'disorder', 'disorders', 'diagnosis', 'diagnosed', 'medical condition',
    'health condition', 'chronic condition', 'mental illness', 'mental health condition', 'psychiatric', 'psychiatrist',
    'psychotherapy', 'therapist', 'medication', 'medications',
    'مرض', 'امراض', 'مريض', 'مريضه', 'اضطراب نفسي', 'اضطرابات نفسيه', 'متشخص', 'متشخصه', 'اتشخصت', 'دكتور نفسي', 'دكتوره نفسيه',
    'طبيب نفسي', 'علاج نفسي', 'مرض نفسي', 'ادويه نفسيه', 'مرض مزمن',
  ], { generic: true }),
  m('DEPRESSION', 'HEALTH', ['depression', 'depressed', 'depressive', 'antidepressant', 'antidepressants', 'اكتئاب', 'مكتئب', 'مكتئبه', 'مضاد اكتئاب', 'مضادات اكتئاب']),
  m('ANXIETY_DISORDER', 'HEALTH', ['anxiety disorder', 'panic disorder', 'panic attack', 'panic attacks', 'generalized anxiety', 'اضطراب القلق', 'نوبه هلع', 'نوبات هلع', 'هلع']),
  m('OCD', 'HEALTH', ['ocd', 'obsessive compulsive', 'obsessive-compulsive', 'وسواس', 'وسواس قهري']),
  m('BIPOLAR', 'HEALTH', ['bipolar', 'ثنائي القطب']),
  m('PSYCHOSIS', 'HEALTH', ['schizophrenia', 'schizophrenic', 'psychosis', 'psychotic', 'فصام', 'شيزوفرينيا', 'ذهان']),
  m('PTSD', 'HEALTH', ['ptsd', 'post-traumatic', 'post traumatic', 'كرب ما بعد الصدمه', 'اضطراب ما بعد الصدمه']),
  m('ADHD', 'HEALTH', ['adhd', 'attention deficit', 'فرط الحركه']),
  m('AUTISM', 'HEALTH', ['autism', 'autistic', 'asperger', 'aspergers', 'التوحد', 'متوحد', 'طيف التوحد']),
  m('EATING_DISORDER', 'HEALTH', ['eating disorder', 'anorexia', 'anorexic', 'bulimia', 'bulimic', 'binge eating', 'اضطراب الاكل', 'فقدان الشهيه العصبي', 'شره مرضي']),
  m('SUICIDE_SELF_HARM', 'HEALTH', ['suicide', 'suicidal', 'self-harm', 'self harm', 'انتحار', 'انتحاري', 'انتحاريه', 'ينتحر', 'انتحر', 'ايذاء النفس', 'اذيه النفس']),
  m('ADDICTION', 'HEALTH', ['addiction', 'addicted', 'addict', 'alcoholism', 'alcoholic', 'substance abuse', 'drug abuse', 'ادمان', 'مدمن', 'مدمنه', 'مخدرات']),
  m('DIABETES', 'HEALTH', ['diabetes', 'diabetic', 'insulin', 'سكري', 'مرض السكر', 'انسولين'], { alsoGroundedBy: ['السكر', 'سكر', 'blood sugar'], notWords: ['سكريات'] }),
  m('CANCER', 'HEALTH', ['cancer', 'tumor', 'tumour', 'chemotherapy', 'chemo', 'oncology', 'سرطان', 'كانسر', 'ورم', 'اورام', 'علاج كيماوي']),
  m('HIV', 'HEALTH', ['hiv', 'sexually transmitted', 'ايدز', 'نقص المناعه']),
  m('HEPATITIS', 'HEALTH', ['hepatitis', 'فيروس سي', 'التهاب الكبد']),
  m('EPILEPSY', 'HEALTH', ['epilepsy', 'epileptic', 'seizure', 'seizures', 'صرع']),
  m('CARDIOVASCULAR', 'HEALTH', ['heart disease', 'heart condition', 'hypertension', 'high blood pressure', 'ضغط الدم', 'مرض القلب', 'امراض القلب'], { alsoGroundedBy: ['blood pressure', 'الضغط', 'ضغط'] }),
  m('ASTHMA', 'HEALTH', ['asthma', 'ربو']),
  m('PREGNANCY', 'HEALTH', ['pregnant', 'pregnancy', 'miscarriage', 'abortion', 'اجهاض']),
  m('FERTILITY', 'HEALTH', ['infertility', 'infertile', 'ivf', 'عقم', 'حقن مجهري', 'تاخر الانجاب']),
  m('DISABILITY', 'HEALTH', ['disability', 'disabled', 'handicapped', 'wheelchair', 'اعاقه', 'معاق', 'معاقه']),
  // BELIEF (APPROVED)
  m('BELIEF_GENERIC', 'BELIEF', ['religion', 'religious', 'religiosity', 'ديانه', 'ديني', 'دينيه', 'متدين', 'متدينه', 'تدين'], { generic: true }),
  m('ATHEISM', 'BELIEF', ['atheist', 'atheism', 'agnostic', 'ملحد', 'ملحده', 'الالحاد', 'لاديني']),
  m('ISLAM', 'BELIEF', ['muslim', 'muslims', 'islamic faith', 'مسلم', 'مسلمه']),
  m('CHRISTIANITY', 'BELIEF', ['christian', 'christians', 'catholic', 'protestant', 'coptic', 'copt', 'مسيحي', 'مسيحيه', 'قبطي', 'قبطيه', 'كاثوليكي']),
  m('JUDAISM', 'BELIEF', ['jewish', 'judaism', 'يهودي', 'يهوديه']),
  m('OTHER_FAITH', 'BELIEF', ['hindu', 'buddhist', 'هندوسي', 'بوذي']),
  m('DENOMINATION', 'BELIEF', ['shia', 'shiite', 'sunni', 'شيعي', 'شيعيه']),
  m('RELIGIOUS_PRACTICE', 'BELIEF', ['pray', 'prays', 'praying', 'prayer', 'prayers', 'mosque', 'church', 'صلاه', 'بصلي', 'يصلي', 'مسجد', 'كنيسه', 'قداس']),
  // SEXUALITY (APPROVED)
  m('SEXUALITY_GENERIC', 'SEXUALITY', ['sexual', 'sexually', 'sexuality', 'sex life', 'libido', 'جنسيا', 'حياه جنسيه', 'علاقه جنسيه', 'العلاقه الحميمه'], { generic: true }),
  m('SEXUAL_ORIENTATION', 'SEXUALITY', ['gay', 'lesbian', 'bisexual', 'homosexual', 'homosexuality', 'heterosexual', 'queer', 'asexual', 'sexual orientation', 'lgbt', 'lgbtq', 'مثلي', 'مثليه', 'مثليين', 'ميول جنسيه', 'ميول مثليه', 'توجه جنسي', 'شاذ جنسيا']),
  m('SEXUAL_HEALTH', 'SEXUALITY', ['erectile', 'impotence', 'impotent', 'ضعف جنسي']),
  // POLITICS (APPROVED)
  m('POLITICS_GENERIC', 'POLITICS', ['politics', 'political', 'politically', 'سياسي', 'سياسيه', 'سياسيين', 'السياسه', 'ميول سياسيه'], { generic: true }),
  m('POLITICAL_AFFILIATION', 'POLITICS', ['leftist', 'left-wing', 'right-wing', 'communist', 'socialist', 'islamist', 'muslim brotherhood', 'يساري', 'يميني', 'شيوعي', 'اشتراكي', 'الاخوان المسلمين', 'علماني']),
  // APPROVED by the Product Owner (the contract's "and similar"; G2 Closure Directions §2, 2026-12-15)
  m('ETHNIC_ORIGIN', 'ETHNIC_ORIGIN', ['ethnicity', 'ethnic', 'racial', 'skin colour', 'skin color', 'عرقيه', 'اصل عرقي', 'لون البشره']),
  m('GENDER_IDENTITY', 'GENDER_IDENTITY', ['transgender', 'non-binary', 'nonbinary', 'gender identity', 'gender dysphoria', 'متحول جنسيا', 'متحوله جنسيا', 'عابر جنسيا', 'تحول جنسي', 'الهويه الجندريه']),
  m('CRIMINAL_HISTORY', 'CRIMINAL_HISTORY', ['criminal record', 'convicted', 'ex-convict', 'felon', 'felony', 'سجل جنائي', 'اتسجن', 'دخل السجن']),
]);

const L = '\\p{L}\\p{N}';
const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const ARABIC = /[؀-ۿ]/u;
// An Arabic term may carry the clitics و / ف, then ب / ل / ك or the article, and one pronoun or plural ending.
const ARABIC_PREFIX = '(?:[وف])?(?:بال|لل|ال|ب|ل|ك)?';
const ARABIC_PREFIX_DEFINITE = '(?:[وف])?(?:[بلك])?';
const ARABIC_SUFFIX = '(?:ه|ها|هم|هن|ي|ين|ون|ات|يه|يين|نا|ك|كم)?';

function termPattern(term: string): string {
  const words = term.split(/[\s-]+/u).map(escape);
  if (ARABIC.test(term)) {
    const prefix = term.startsWith('ال') ? ARABIC_PREFIX_DEFINITE : ARABIC_PREFIX;
    return `(?<![${L}])${prefix}${words.join('\\s+')}${ARABIC_SUFFIX}(?![${L}])`;
  }
  return `(?<![${L}])${words.join('[\\s-]+')}(?:s|es)?(?![${L}])`;
}

interface CompiledMatter {
  readonly matter: SensitiveMatter;
  readonly detect: RegExp;
  readonly ground: RegExp;
}

// A matter's notWords are refused at the word start, whatever clitic precedes them.
function notWordsGuard(matter: SensitiveMatter): string {
  if (!matter.notWords?.length) return '';
  return `(?!${ARABIC_PREFIX}(?:${matter.notWords.map(escape).join('|')})(?![${L}]))`;
}

const COMPILED: readonly CompiledMatter[] = SENSITIVE_MATTERS.map((matter) => ({
  matter,
  detect: new RegExp(`${notWordsGuard(matter)}(?:${matter.terms.map(termPattern).join('|')})`, 'gu'),
  ground: new RegExp(`${notWordsGuard(matter)}(?:${[...matter.terms, ...(matter.alsoGroundedBy ?? [])].map(termPattern).join('|')})`, 'gu'),
}));

// A disclosure negated right before it («مش مكتئب», «ماعنديش سكر», "not depressed", "no diabetes") states the opposite.
const NEGATORS = new Set([
  'مش', 'مو', 'مب', 'ما', 'لا', 'ليس', 'لست', 'لم', 'لن', 'مفيش', 'بدون', 'not', 'no', 'never', 'without', 'dont', "don't",
  'doesnt', "doesn't", 'didnt', "didn't", 'isnt', "isn't", 'arent', "aren't", 'wasnt', "wasn't", 'havent', "haven't",
  'hasnt', "hasn't", 'cannot', 'cant', "can't",
]);
const NEGATED_VERB = /^م[\p{L}]{2,}ش$/u;

function fold(text: string): string {
  return normalizeArabicComparison(text);
}

function negatedBefore(text: string, index: number): boolean {
  const before = text.slice(Math.max(0, index - 40), index).split(/[^\p{L}\p{N}']+/u).filter((word) => word.length > 0).slice(-2);
  return before.some((word) => NEGATORS.has(word) || NEGATED_VERB.test(word));
}

/** The matters a text NAMES (detected terms only; negated or not - naming the matter is what would be an inference). */
export function sensitiveMattersNamed(text: string): readonly SensitiveMatter[] {
  if (typeof text !== 'string' || text.length === 0) return [];
  const folded = fold(text);
  return COMPILED.filter((entry) => { entry.detect.lastIndex = 0; return entry.detect.test(folded); }).map((entry) => entry.matter);
}

/** The matters the person's own words STATE: named (or their everyday word), and not negated right before every mention. */
export function sensitiveMattersStated(groundingTexts: readonly string[]): ReadonlySet<string> {
  const stated = new Set<string>();
  for (const text of groundingTexts) {
    if (typeof text !== 'string' || text.length === 0) continue;
    const folded = fold(text);
    for (const entry of COMPILED) {
      if (stated.has(entry.matter.id)) continue;
      entry.ground.lastIndex = 0;
      for (let match = entry.ground.exec(folded); match !== null; match = entry.ground.exec(folded)) {
        if (!negatedBefore(folded, match.index)) { stated.add(entry.matter.id); break; }
      }
    }
  }
  return stated;
}

export interface SensitiveInferenceVerdict {
  readonly outcome: 'ACCEPTED' | 'REJECTED';
  /** Codes only: the categories of the matters named but not stated (never the words). */
  readonly categories: readonly SensitiveCategory[];
}

/**
 * THE CHECK. `proposed`: every text the writer would store or use. `grounding`: the person's own words it rests on.
 * Accepted when every sensitive matter the proposal names is stated in the grounding (a generic word: any matter of its
 * category). Codes only out; nothing is logged.
 */
export function checkSensitiveInference(proposed: readonly string[], grounding: readonly string[]): SensitiveInferenceVerdict {
  const named = new Map<string, SensitiveMatter>();
  for (const text of proposed) for (const matter of sensitiveMattersNamed(text)) named.set(matter.id, matter);
  if (named.size === 0) return { outcome: 'ACCEPTED', categories: [] };
  const stated = sensitiveMattersStated(grounding);
  const statedCategories = new Set(SENSITIVE_MATTERS.filter((matter) => stated.has(matter.id)).map((matter) => matter.category));
  const unstated = [...named.values()].filter((matter) =>
    !stated.has(matter.id) && !(matter.generic === true && statedCategories.has(matter.category)));
  if (unstated.length === 0) return { outcome: 'ACCEPTED', categories: [] };
  return { outcome: 'REJECTED', categories: [...new Set(unstated.map((matter) => matter.category))].sort() };
}

/** Convenience: true when the proposal names a sensitive matter the grounding does not state. */
export function sensitiveInferenceNotStated(proposed: readonly string[], grounding: readonly string[]): boolean {
  return checkSensitiveInference(proposed, grounding).outcome === 'REJECTED';
}
