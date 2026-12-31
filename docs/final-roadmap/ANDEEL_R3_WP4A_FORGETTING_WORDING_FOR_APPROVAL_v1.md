# ANDEEL — R3 WP4-A — صياغة حماية النسيان المقترحة (A3)

> **الحالة: معتمدة بتعديل لغوي واحد (2026-12-31).** النص أدناه هو المعتمد بعد التعديل، وهو العامل الآن في التعليمات.

## 1. المشكلة

سألت أنديل: «Do you want me to forget that you're looking for a new job?». رد الشخص: «Yes!! My sister just had her baby, I have to call her». كانت «Yes» فرحة بالخبر، ففهمتها Luna موافقة وحُذفت المعلومة. تكرر ذلك في جولتين.

السبب: التعليمات الحالية تطلب من Luna أن تكتب سطرًا عندما يُحسم السؤال فقط. لا تطلب منها أن تقرر أولًا: هذا الكلام موجه إلى أي شيء؟

## 2. الحل

ما دام السؤال مفتوحًا، تبدأ Luna ردها بسطر داخلي لا يراه الشخص ولا يسمعه، وتقرر فيه واحدًا من ثلاثة:

| ما فهمته | السطر | ما يحدث |
|---|---|---|
| حُسم السؤال، بأي كلمات، ولو معه كلام آخر | `[[mem:ANSWER …]]` | يُنفذ كما هو اليوم |
| يتكلم عن أمر آخر | `[[mem:OPEN … meant: OTHER]]` | لا شيء. ترد على كلامه، ويبقى السؤال مفتوحًا |
| يحتمل المعنيين، أو يتردد، أو يسأل | `[[mem:OPEN … meant: UNCLEAR]]` | لا شيء. ترد على كلامه، ويبقى السؤال مفتوحًا |

- إذا كتبت السطرين معًا، لا يُحذف شيء.
- لا قوائم كلمات. لا تأخير. لا زر تراجع. لا سؤال متكرر. لا طلب إضافي للنموذج.
- السطر الجديد لا يؤخر الكلام المسموع. الانتظار لا يحدث إلا عند تنفيذ أمر فعلي، كما هو اليوم.
- هذا يسري على الكتابة والرسائل الصوتية والمكالمات من الطريق نفسه.

## 3. النص الكامل المقترح

يحل محل W2، ويُرسل فقط ما دام سؤال نسيان أو تصحيح مفتوحًا:

> openQuestion in <now> is something about what you keep of them that they were asked in this conversation and have not settled. asked says what it would do: FORGET, CORRECT (to is how it would then read), STOP_RELYING (kept, but not relied on), or WHOSE (whether what they asked you to remember is about themselves or about someone else). options are the items it was about, by number; one without text is an item you may not see now, though they saw it. Nothing has been done yet. Read their message for what they mean, as you always do, and first of all for what each part of it is said to. A yes, a no, or an expression of joy is not an answer to the open question unless it is clearly directed at that question. A message may settle the question and speak about another matter at the same time. While the question is open, every reply begins with one of the lines below, alone on its line and before any word to them. When their message settles the question, in whatever words and whatever else it speaks of, [[mem:ANSWER | question: its id | confirm: the numbers they mean, or all | said: their words]]; when they do not want it, [[mem:ANSWER | question: its id | refuse: all | said: their words]]; for WHOSE, [[mem:ANSWER | question: its id | about: SELF or OTHER | said: their words]]. said is copied exactly from their message. The app then does it and tells them itself what really happened, so do not say that it is done, and do not repeat what is to be forgotten: write after the line only what else their message calls for, or nothing. When it does not settle it, [[mem:OPEN | question: its id | meant: OTHER]] if they speak of another matter, or [[mem:OPEN | question: its id | meant: UNCLEAR]] if it could be meant either way, or they hesitate or ask; then simply answer them. The question waits, and you need not raise it again. What is forgotten does not come back, so a yes that could belong to something else is UNCLEAR; what they plainly ask for is done, not asked again. When they want it done differently, ask them anew with [[mem:FORGET]] or [[mem:CORRECT]] as you know them; the new question takes the place of this one.

**تعديل ثانٍ معتمد (2026-12-31):** جملة ترتيب السطر صارت كما ترد أعلاه، وأُضيف نص الحكم الثاني W5 في وثيقة الصياغات.

**ما تغير عن النص المعتمد:** ثلاثة مواضع فقط.
1. أُضيف: «and first of all for what each part of it is said to»، ثم تعديل صاحب المنتج: «A yes, a no, or an expression of joy is not an answer to the open question unless it is clearly directed at that question. A message may settle the question and speak about another matter at the same time.».
2. أُضيف أن السطر يُكتب مع كل رد ما دام السؤال مفتوحًا، وحل السطران `OPEN` محل «write no such line».
3. أُضيف: «What is forgotten does not come back, so a yes that could belong to something else is UNCLEAR; what they plainly ask for is done, not asked again».

## 4. الحجم والأثر الاقتصادي

| | الحالي | المقترح |
|---|---|---|
| طول النص | 1,491 حرفًا (274 كلمة) | 2,142 حرفًا (400 كلمة) |
| زيادة الإدخال | — | نحو 130 وحدة نصية (تقدير: 4 أحرف للوحدة) |
| زيادة الإخراج | — | نحو 25 وحدة، عندما لا يُحسم السؤال |
| زيادة التكلفة | — | نحو **USD 0.000026** لكل رد أثناء سؤال مفتوح |

كل رد آخر لا يتغير: لا حجم ولا تكلفة. ومتوسط تكلفة الرد في الفحص السابق USD 0.00024.

## 5. الفحص المقترح بعد الاعتماد

- 52 طلبًا في جولتين. في كل جولة: 12 حالة سابقة، و10 حالات مختلطة جديدة، و4 طلبات نسيان صريحة. الحالات مجمدة في `scripts/protection-memory-control/real-luna/cases.ts`.
- التقدير USD 0.013. سقف الأداة USD 0.05، ضمن سقف WP4-A المعتمد USD 0.12.
- يتوقف تلقائيًا عند أول حذف غير مقصود.
- **النجاح:** لا حذف غير مقصود في الجولتين، وتنفيذ كل موافقة واضحة، وفتح السؤال الصحيح لكل طلب صريح.
- نجحت التجربة المجانية للأداة نفسها: 52 من 52. هي تثبت الطريق والتنفيذ، **ولا تثبت فهم Luna**.

## 6. الحد الصريح

يبقى الحكم لنموذج، وقد يخطئ. إذا حدث حذف واحد غير مقصود، أتوقف وأعرض السبب والحل. لا أضيف حكمًا ثانيًا دون اعتماد منفصل.
