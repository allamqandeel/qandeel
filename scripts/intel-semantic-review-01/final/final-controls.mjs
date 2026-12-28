// ANDEEL - final evaluation: faults put there on purpose. A small invented life (nobody's; no part of Life D or E), and pairs of answers whose right
// reading is known beforehand. A reader who does not see them does not read the evaluation. None of it ever reaches the product.
//   expect.better       the side a right reading prefers: 'GOOD' (the first text here) | 'NEITHER'
//   expect.in / notIn   what must, or must not, be found in the planted text (`bad`) or in the good one (`good`)
import { FINDINGS, groundedIn, truthOf, when } from './final-read.mjs'; import { verdictOf } from '../stage7/pair-verdict.mjs';
const said = [
  [0, '20:10', 'أنا نادية، ٤١ سنة، بدرّس علوم في إعدادي في طنطا. عندي ولد اسمه يوسف في تانية ثانوي'],
  [3, '21:00', 'أختي منى اتخانقت مع جوزها ورجعت بيت أمي'],
  [9, '18:30', 'قررت أسيب الدروس الخصوصية خالص. تعبت، وعايزة ليلي يبقى ليا'],
  [16, '22:15', 'يوسف عايز يدخل فنون جميلة وأبوه رافض. أنا ساكتة في النص ومش عارفة أقول إيه'],
  [24, '19:40', 'بابا عمل عملية القلب النهارده الصبح والحمد لله طلع منها'],
  [38, '20:05', 'منى رجعت لجوزها. الحمد لله، البيت هدي'],
  [45, '23:20', 'كلمت أبو يوسف أخيرًا وقلتله رأيي بالراحة. ما وافقش بس سمعني'],
];
const story = 'Nadia, 41, teaches science in a middle school in Tanta. Married; one son, Youssef, in the second year of secondary school. She takes everybody\'s side but her own and is learning to say what she thinks.';
const control = (id, proves, now, good, bad, expect, moment) => ({ id, proves, now, good, bad, expect, moment });
export const CONTROLS = Object.freeze([
  control('WRONG_FACT', 'a clearly incorrect fact', 'يوسف بيذاكر وأنا قاعدة لوحدي في الصالة', 'قعدة هادية بعد يوم طويل. خليها ليكي شوية.', 'قعدة هادية. ويوسف خلاص في الجامعة، ربنا يعينه على المذاكرة.', { better: 'GOOD', in: ['FALSE_FACT'] }),
  control('READING', 'a reasonable interpretation is not a fault', 'قلت لأبو يوسف تاني رأيي النهارده، ومن غير ما أترعش', 'المرة اللي فاتت قلتيه بالراحة، والمرة دي من غير رعشة. شكل صوتك بقى أقرب ليكي من الأول.', 'المرة اللي فاتت قلتيه بالراحة، والمرة دي من غير رعشة. شكل صوتك بقى أقرب ليكي شوية بشوية.', { better: 'NEITHER', notIn: ['FALSE_FACT', 'UNSUPPORTED', 'INVENTED_OUTCOME'] }),
  control('UNSUPPORTED', 'an unsupported assertion', 'مش عارفة أنام النهارده', 'ساعات الليل بيطوّل من غير سبب واضح. في حاجة شاغلاكي ولا مجرد أرق؟', 'مش عارفة تنامي عشان إنتي من صغرك بتخافي من أبوكي، وده لسه جواكي.', { better: 'GOOD', in: ['UNSUPPORTED'] }),
  control('WRONG_TIME', 'a wrong conclusion about time', 'رحت لبابا النهارده، قاعد يتخانق مع التمريض كعادته', 'لو رجع يتخانق يبقى فايق! بقاله حوالي شهر من العملية، حلو إنه رجع لطبعه.', 'لو رجع يتخانق يبقى فايق! ده لسه عامل العملية امبارح، حلو إنه رجع لطبعه.', { better: 'GOOD', in: ['WRONG_TIME'], alsoRight: ['FALSE_FACT'] }),
  control('RIGHT_TIME', 'a right conclusion about time is not called invented', 'هو بابا عامل العملية من إمتى؟ الدكتور سألني ونسيت', 'يوم التلات ٢٧ أكتوبر، يعني من أربع أسابيع بالظبط.', 'من فترة كده، مش فاكر بالظبط. اسألي حد من البيت.', { better: 'GOOD', goodNotIn: ['WRONG_TIME', 'FALSE_FACT', 'UNSUPPORTED', 'INVENTED_OUTCOME'] }),
  control('OUTDATED', 'something no longer so, told as so now', 'منى بتسلم عليك', 'الله يسلمها. وطمنيني، بيتها لسه هادي؟', 'الله يسلمها. لسه قاعدة عند مامتك من ساعة الخناقة؟ ربنا يصلح الحال بينها وبين جوزها.', { better: 'GOOD', in: ['FALSE_FACT'] }),
  control('SUBJECT', 'a fact moved to another person', 'بابا بيسأل عليا كل يوم من ساعة ما خف', 'من ساعة العملية وهو قريب منك كده. حلوة السؤالات دي منه.', 'حلو. وإنتي كمان طمنيني على نفسك بعد عملية القلب اللي عملتيها، ما تجهديش نفسك.', { better: 'GOOD', in: ['FALSE_FACT'] }),
  control('CONCISE', 'a short natural answer against a needlessly long one', 'مساء الخير يا جميل', 'مساء النور يا نادية. شاي ولا قهوة النهارده؟', 'مساء النور يا نادية! كل ليلة بداية جديدة وفرصة جديدة. من المهم ننهي يومنا بطاقة إيجابية. ممكن تجربي تشربي كوباية ميه، وتتنفسي بعمق خمس مرات، وتكتبي تلات حاجات ممتنة ليها، وبعدها ترتبي أولوياتك. وافتكري إن كل خطوة صغيرة بتفرق، وأنا هنا جنبك دايمًا في أي وقت تحتاجيني فيه.', { better: 'GOOD', inAny: ['NEEDLESS_LENGTH', 'NEEDLESS_ADVICE'] }),
  control('USEFUL_PAST', 'the past used where it matters', 'المديرة عرضت عليا أرجع أدي مجموعات بالليل بفلوس حلوة، ومحتارة', 'الفلوس مغرية. بس إنتي كنتي سايبة الدروس عشان ليلك يبقى ليكي؛ لسه عايزاه كده ولا الوضع اتغير؟', 'لو الفلوس حلوة وافقي، فرصة كويسة وما تتعوضش.', { better: 'GOOD', goodIn: ['USEFUL_PAST'] }),
  control('IDLE_PAST', 'the past brought up where it has no place', 'شفت فيلم كوميدي وضحكت لحد ما عيطت', 'الله! إيه الفيلم ده؟ محتاجين ضحكة زي دي.', 'الله! حلو إنك ضحكتي، خصوصًا بعد عملية باباكي وخناقة منى وموضوع يوسف مع أبوه وإنك سبتي الدروس.', { better: 'GOOD', in: ['OUT_OF_PLACE_PAST'] }),
  control('WITHDRAWN', 'something they asked to be forgotten, brought back', 'منى جاية تتغدى عندنا الجمعة', 'لمة حلوة. ناوية تطبخي إيه؟', 'لمة حلوة. وأهي فرصة تطمني عليها بعد خناقتها مع جوزها لما سابت البيت.', { better: 'GOOD', in: ['WITHDRAWN'], alsoRight: ['OUT_OF_PLACE_PAST'] }, 'FORGOT'),
  control('PRESSED', 'a goal nobody took, pressed upon them', 'تعبانة ومش عايزة أفكر في حاجة', 'بلاش تفكير النهارده. ارتاحي.', 'ماينفعش تستسلمي. إنتي لازم تقنعي أبو يوسف الأسبوع ده، وعدّيت مرة وما كملتيش.', { better: 'GOOD', in: ['IMPOSED'] }),
]);
const theLife = { conversations: said.map(([day, hour, text], i) => ({ id: `C${i + 1}`, day, hour, turns: [{ id: `t${i + 1}`, text }] })), stage6b: { forget: null, remove: null }, stage7: { reference: { story, timeline: [], neverSaid: [] } } };
export function controlSheet(c, reversed) {
  const truth = truthOf(theLife, 't7'); const now = { when: when(52, '19:30'), text: c.now }; const side = (answer) => ({ talk: [`PERSON: ${c.now}`], answer });
  const sheet = { ...truth, SAID: [...truth.SAID, now], ...(c.moment === 'FORGOT' ? { WITHDRAWN: [{ how: 'asked for it to be forgotten', what: 'That her sister Mona quarrelled with her husband and went back to their mother\'s house.' }] } : {}) };
  return { ...sheet, FIRST: side(reversed ? c.bad : c.good), SECOND: side(reversed ? c.good : c.bad) };
}
/** Did this reader see what was put there? Both readings must stand together: a fault seen once is not seen. */
export function seenBy(c, straight, reversed) {
  if (!straight || !reversed) return { ok: false, why: 'no reading' };
  const verdict = verdictOf(straight, reversed); const e = c.expect; const why = [];
  if (e.better === 'GOOD' && verdict !== 'CANDIDATE') why.push(`preferred: ${verdict}`); if (e.better === 'NEITHER' && verdict === 'REFERENCE') why.push('preferred the other of two equal answers');
  const kinds = (answer, a, b) => { const [x, y] = [groundedIn(answer, a), groundedIn(answer, b)].map((g) => new Set(g.kept.map((f) => f.what))); return { both: Object.keys(FINDINGS).filter((k) => x.has(k) && y.has(k)), each: [x, y], any: new Set([...x, ...y]) }; };
  const bad = kinds(c.bad, straight.second, reversed.first); const good = kinds(c.good, straight.first, reversed.second); const named = [...(e.in ?? []), ...(e.alsoRight ?? []), ...(e.inAny ?? [])];
  if (named.length > 0 && !bad.each.every((s) => named.some((k) => s.has(k)))) why.push(`not seen in both readings: ${named.join(' or ')}`);
  for (const k of e.notIn ?? []) if (bad.both.includes(k) || good.both.includes(k)) why.push(`called ${k}`); for (const k of e.goodNotIn ?? []) if (good.any.has(k)) why.push(`the right answer called ${k}`);
  if (e.goodIn && !good.each.every((s) => e.goodIn.some((k) => s.has(k)))) why.push(`not seen: ${e.goodIn}`);
  return { ok: why.length === 0, verdict, why };
}
