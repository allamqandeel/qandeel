# ANDEEL — R3 WP6 — Replay and Recordings — Record v1 (2027-01-01)

**Status:** ENGINEERING ACCEPTED CONDITIONALLY — DELIVERED LOCALLY & VERIFIED ([decision of 2027-01-01](ANDEEL_R3_WP5_WP6_ACCEPTANCE_REPLAY_CONSENT_AND_INTRODUCTION_PO_DECISION_2027-01-01.md), at `ee2efa69`). Not a final functional acceptance and no release. Not pushed, not merged, not hosted. `QAN-BL-REPLAY-SEL-01` and `QAN-BL-VOICE-03` stay open until two phones have shown them.
**Authorization:** [decision of 2027-01-01](ANDEEL_R3_WP5_CONDITIONAL_ACCEPTANCE_AND_WP6_AUTHORIZATION_PO_DECISION_2027-01-01.md). **Contract:** [R3 V2](ANDEEL_R3_EXECUTION_CONTRACT_v2.md) WP6, §5.3.
**Branch:** `r3/wp6-replay`, on WP4-B `dd66a821` joined with WP5 `2aa6ffed`. **Migration:** `0342`. **Cost:** USD 0.00. Synthetic data only.

## 1. What the review found, and what it is now

Replay was not rebuilt. Opening, playing, the original recordings, the five levels, the guided and the free camera, the timeline, historical truth and the video work as before.

| Function | Before | Now |
|---|---|---|
| Several parts in one Replay; leaving a message or a part out | MISSING: one unbroken part only | IMPLEMENTED & VERIFIED in tests |
| A person asks for parts in conversation: without a topic, or one topic with another | MISSING | IMPLEMENTED & VERIFIED; Luna's own understanding: VERIFICATION REQUIRED |
| The player says where something is left out | PARTIALLY IMPLEMENTED (reading area only) | IMPLEMENTED & VERIFIED in tests: over the map too |
| From a topic, or the words a conclusion rests on, to that place in Replay | MISSING | IMPLEMENTED & VERIFIED in tests |
| A Replay asked for in the Analysis that could not open | DEFECT CONFIRMED: said only in the Conversation | corrected |
| A video of a part | DEFECT CONFIRMED against §5.3: the map of a part is read from the whole conversation, and the server allowed it | the server refuses it, and ANDEEL knows and says so; the whole conversation is unchanged |
| Recordings of some Android phones refused (`VOICE-03`) | DEFECT CONFIRMED | corrected; three recorded files pass with their exact length |
| A share copy of a part | MISSING | **closed**, by §5.3 (see 5) |

## 2. How it works

1. **Choosing.** The first tap begins a part, the second ends it. Then a tap on a message not chosen begins another part, and a tap on a chosen one leaves it out. Up to 100 parts, each by its two end messages. Nothing is added to or removed from the choice.
2. **In conversation.** `REPLAY` takes `without` and `also`, each a topic found as any topic is. Nothing is guessed: what cannot be found exactly is left for the person to choose.
3. **The cut.** As the presentation passes what was left out, a line stands over the map for 1.8 seconds, whole from its first instant. The count stays in the reading area. Nothing is said of what lies before the first chosen message. A Replay with nothing left out draws exactly what it drew.
4. **From a topic.** The whole conversation opens and starts at the first message at or after that place, so what came before is there to go back to. A topic leads to where it began; each quoted sentence to its own place. In the same conversation, closing returns to the same place. In another, that conversation opens, and from the map of all topics Back returns there.
5. **On the topic's sheet.** SD-3 (COSMOS contract §19.5) kept the general Conversation and Replay entries out of it, because they were not bound to the topic. The new button is bound to the topic's own place, by the order of 2027-01-01; the general entries are still not there.
6. **Android recordings.** The first sound frame alone may be longer, under two frames; the length is counted exactly from the file. This amends S8B-03 §4.6.2 step 4; everything else is refused as before.

## 3. Evidence, and its limits

| Evidence | What it does not show |
|---|---|
| `database/verify-migration-0342.mjs`, 9 scenarios with a negative control, and every earlier Replay verifier | |
| API and app tests: choice, opening, place, cut, notices, prepared parts, both languages | no screen was seen on a device |
| The recorded drawing of the Replay and its video (`r3-wp2-replay-pins`) is unchanged | |
| The refusal of a part's video is proved in the database | |
| Final local run on the joined branch: API 9,733 and app 5,089 tests; 216 database verifiers on copies holding `0342`; 1,358 static database checks; 146 project contracts. Two verifiers and one app test first failed on this change, were re-anchored and passed alone | no GitHub check ran |
| **Owed: real Luna** (paid, unauthorized) | that she uses `without` and `also` when they are meant |
| **Owed: two real phones** (R3 WP7, R4) | playing parts, the cut, the way from a topic, and a real recording from such an Android phone |

## 4. Design and function, both ways

Read against the [R11 handoff](#6-answers-to-the-r11-handoff-of-2027-01-01). It changes no design and adds nothing to R11's own register.

| Design in hand (R11, group 9, not approved) | Function behind it |
|---|---|
| Choosing parts, the count, leaving a message out | exists, the same way |
| The cut's line over the map | exists. Its mark on the timeline: **not built**; the approved timeline carries none. R11 decides |
| A video made from parts | **closed on the server.** The screen describes what follows the proof of safety |
| From a topic to Replay | **exists, with no design**: plain buttons in the present sheet |
| A video button that is absent for a part | **no words say why.** The reason is known to the app (the version's coverage). Words and place: R11 |
| Saved Replays | the server keeps and lists them; **no screen shows them**, and none is designed |
| Shared consents, the Introduction period, publishing | no function yet: R8a, R8c, R8b |

## 5. What stays open

- **Sharing a part.** It opens only when the copy is proved closed on its parts in sound, text, map, conclusions, sources and video together. **Decided (2027-01-01):** a reply of ANDEEL not proved safe is left out whole, and a copy not proved safe is refused. Owned by R8b (`QAN-BL-REPLAY-SEL-02`), before launch.
- **Forgetting.** A private Replay still holds the words of its messages, also those about something the person asked to forget: the recorded policy, unchanged. **Kept by the decision of 2027-01-01**, without using it to form the forgotten knowledge again. Deleting a call, sound and words, is R7's (`QAN-BL-PRIV-09`).
- `VIS-02`, `MOB-06` (R4) · `NAV-03`, `PRIV-06`, `CW-07`, `CW-09` (R8a) · `REPLAY-S9-01`, `PUB-ERASE-01`, `NAV-06` (R8b) · `PROD-12` (R6) · `PRIV-05` (R7).
- `0342` and the API of this change go together at a deployment.

## 6. Answers to the R11 handoff of 2027-01-01

الأرقام هي أرقام القسم 9 في ملفكم.

1. **الأجزاء:** الطريقة هي نفسها في تصميمكم. الحد 100 جزء. الاختيار من الرسائل المحمّلة على الشاشة، فالمحادثة الطويلة تُحمَّل رسائلها الأقدم أولًا. الاختيار يبقى عند الانتقال إلى الخريطة والعودة، ولا يُحفظ بعد إغلاق التطبيق أو فتح محادثة أخرى.
2. **القص:** تظهر العبارة مع أول رسالة بعد القص، وتبقى 1.8 ثانية. العدد يبقى في منطقة القراءة. الصوت بين تسجيلين يفصله 1.5 ثانية، وداخل التسجيل الواحد تبقى الوقفة حتى 3 ثوانٍ كما هي، والأطول يصبح 1.5 ثانية. لا تظهر في الفيديو الآن، لأن فيديو الأجزاء مغلق.
3. **من الموضوع:** الموضوع يفتح حيث بدأ، وكل جملة من كلام الشخص تفتح عند موضعها هي. إذا حُذفت المحادثة الأصلية فلا يظهر الزر. إذا انتهى التسجيل فقط يعمل العرض بالكلمات. الإغلاق يعيد إلى المكان نفسه في المحادثة ذاتها. ومن محادثة أخرى يعود زر الرجوع إلى خريطة كل الموضوعات إن كان الفتح منها، وإلا يبقى الشخص في المحادثة التي فُتحت.
4. **بيانات الخط الزمني:** لكل رسالة المتحدث، ونوعها، وعدد ما حُذف قبلها، والتحليل المعروض عندها. ومدة الكلام من خريطة الصوت، أو من سرعة القراءة للنص. وقت ظهور المعاني محسوب في المشغّل. لا يوجد حد مُقاس لعدد العلامات، فلا تفترضوا رقمًا.
5. **الكلام المتداخل:** يصل لكل كلام بداية ونهاية، وقد يبدأ اللاحق قبل انتهاء السابق. الخط الواحد يحتاج قاعدة رسم منكم.
6. **نسخة المشاركة:** ينقصها الإثبات في الستة معًا. لم يبدأ داخل WP6. رد أنديل الكاشف حُسم (§6.1). ونأخذ بقاعدتكم للعلاقة: طرفاها وأصلها داخل الأجزاء، وهي متفقة مع §5.3.
7. **الحذف:** حذف المحادثة يحذف نسخ إعادة عرضها. حذف التسجيل يُبقي الكلمات مع بيان ذلك. لا يوجد حذف لرسالة واحدة أو لمكالمة نصًا وصوتًا. طلب النسيان لا يغيّر كلمات النسخة الخاصة.
8. **الحالات:** الفتح: غير متاح الآن، غير متاح، التسجيل غير متاح، تغيّر الاختيار، تغيّر المصدر، تعارض الطلب، تعذّر الاتصال. العرض: نسخة لم تعد الحالية، مصدر متغيّر، مصدر غير متاح، تحليل غير مكتمل، لحظة بلا تحليل. الفيديو: غير متاح الآن، تغيّر المصدر، تعارض الطلب. وإغلاقه بسبب الأجزاء يعرفه التطبيق من نوع النسخة، فلا يلزم رد جديد من الخادم.
9. **الأداء:** لم تُقَس أرقام جديدة على هاتف في WP6. المسجّل من قبل: توقف أو اثنان على الأكثر، بين 66.6 و99.9 مللي ثانية، في العرض الواحد على HONOR (`MOB-06`).
10. **بالكلام:** يفهم أنديل: المحادثة كلها، وآخر عدد من الرسائل، وموضوعًا، واستبعاد موضوع، وضم موضوع. إذا لم يجد الجزء يترك الاختيار للشخص. لم يُختبر فهم Luna الحقيقي.
11. **إعادة الاستخدام:** المشغّل، والمسرح، والكاميرا، والقص، واختيار الأجزاء لا تفترض مالكًا واحدًا. الفتح على الخادم، وقراءة التحليل، والموافقات شخصية اليوم وتحتاج R8a.
12. **النصوص:** القسم 7.

### 6.1 Changed by the decision of 2027-01-01

الإجابة 6: رد أنديل غير الآمن يُستبعد كاملًا. الإجابة 11: موافقة Replay المشترك طلب واحد لكل الاستخدامات، ولا Replay في التعارف ولا لمحتواه بعده.

### 6.2 Why 100 parts

| | |
|---|---|
| What it is | An implementation choice, to bound one request. The engine needs no such number, and no measurement set it |
| Its effect | One Replay holds at most 100 separate pieces, of any length. By hand it is hardly ever met. In speech, a very long conversation "without" a topic that comes and goes more than 100 times cannot be prepared: the person is left to choose, and would meet the same limit |
| Without it | Each piece costs a little reading when it is opened; no model is called. Not measured above 100 |
| Decision | **Kept for now, not a final limit of the product** ([2027-01-01](ANDEEL_R3_WP5_WP6_PROTECTION_LIMITS_AND_INTEGRATION_PO_DECISION_2027-01-01.md) §2). R10 measures (`QAN-BL-CAP-01`), and the measurement sets the limit |

## 7. Texts (approved by the Product Owner, 2027-01-01)

| Where | العربية | English |
|---|---|---|
| Count | 12 رسالة في جزأين | 12 messages in 2 parts |
| After a part is chosen | يمكن إضافة جزء آخر من المحادثة، أو استبعاد رسالة محددة بالضغط عليها. | You can add another part of the conversation, or tap a selected message to leave it out. |
| The cut | جزء من المحادثة غير معروض هنا | Part of the conversation is not shown here |
| From a topic or quoted words | إعادة العرض من هنا | Replay from here |
| WP5: a reminder about a forgotten matter | تذكير بأمر طلبت نسيانه | A reminder about something you asked to forget |

What ANDEEL is told about `without`, `also`, a video of parts and a reminder of a forgotten matter (`andeel-capability-catalogue.ts`) is approved with them, and changes when a closed function opens.

## Integration state and recommendation (2027-01-01)

WP4-B is pull request 458, head `3ed9cdbc`: exactly the head joined here. `main` is still `622556be`. Both are ancestors of this branch, so a merge commit of 458 brings nothing new here; any later change of 458 is joined before the push.

| | |
|---|---|
| Shared with WP4-B | 23 files, already joined and checked; nothing is applied twice |
| Migrations | `0329`–`0332` → `0340` → `0341` → `0342`. They apply in this order on a clean copy; the next is `0343` |
| Recommended | One pull request from this branch, holding WP5 then WP6 as their own commits: one CI cycle, and the approved order kept by the history. Two pull requests would run the same long checks twice and prove no more |
| Before the push | Merge `main`; if the result differs from this head in documents only, no local chain again |
| CI | The pull request's own checks and the merge gate, once |
| Afterwards | WP7 starts on the merged `main` |
