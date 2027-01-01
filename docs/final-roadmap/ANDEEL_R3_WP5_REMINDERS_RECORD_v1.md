# ANDEEL — R3 WP5 — Reminders — Record v1 (2027-01-01)

**Status:** ENGINEERING ACCEPTED CONDITIONALLY — DELIVERED LOCALLY & VERIFIED ([decision of 2027-01-01](ANDEEL_R3_WP5_CONDITIONAL_ACCEPTANCE_AND_WP6_AUTHORIZATION_PO_DECISION_2027-01-01.md)). Not a final functional acceptance and no release. Not pushed, not merged, not hosted. `QAN-BL-NOTIF-03` stays open until two phones have shown it.
**Later decision (2027-01-01):** forgetting inside reminders (`0341`) approved, subject to the review in §5.1; the text «تذكير بأمر طلبت نسيانه» approved. No limit is changed. **Third decision (2027-01-01):** the limit of 200 approved; the two cases left in §5.1 corrected.
**Authorization:** [decision of 2027-01-01](ANDEEL_R3_WP5_WP6_PARALLEL_AUTHORIZATION_PO_DECISION_2027-01-01.md). **Contract:** [R3 V2](ANDEEL_R3_EXECUTION_CONTRACT_v2.md) WP5, D9, acceptance 15.
**Branch:** `r3/wp5-reminders`. **Base:** `622556be`. **Migrations:** `0340`, `0341` (`0329` to `0339` are left to WP4-B). **Cost:** USD 0.00.

## 1. What the review found, and what it is now

| Function | Before | Now |
|---|---|---|
| Make a reminder by writing, voice note or call | MISSING; the app told the model it cannot promise a time | IMPLEMENTED & VERIFIED locally; Luna's own understanding: VERIFICATION REQUIRED |
| Several in one message; change; cancel; ask what waits | MISSING | the same |
| Time zone, summer and winter time | MISSING | IMPLEMENTED & VERIFIED |
| A voice note's time zone | DEFECT CONFIRMED: the phone never sent it | corrected |
| Never claim what did not happen | MISSING | IMPLEMENTED & VERIFIED: five failures, each said truthfully |
| Delivery at its minute; app closed; server restart; no duplicate; late with its own time (D9) | MISSING | IMPLEMENTED & VERIFIED on the server |
| Notification on a phone | IMPLEMENTED BUT INACTIVE: no credentials (`QAN-BL-NOTIF-05`), no producer | a producer exists; real delivery stays an APPROVED PRE-LAUNCH OBLIGATION |
| A notification left one minute late | DEFECT CONFIRMED | corrected for requested reminders only |
| In-app alert: silent when the conversation was open; of two at once one was lost | DEFECT CONFIRMED | corrected |
| Tap opens the conversation it was asked in | PARTIALLY IMPLEMENTED (only ANDEEL's own openings) | IMPLEMENTED & VERIFIED |
| List of waiting reminders, cancel from it | MISSING | IMPLEMENTED & VERIFIED in tests |
| Privacy: isolation, copy of data, account deletion, hidden words on the lock screen | MISSING for reminders | IMPLEMENTED & VERIFIED |
| Recurring reminders | outside the scope (D9) | unchanged |

Kept as they were: the `REMINDER` kind and its call-safe class, the lock-screen subject and levels, the push transports and dispatcher, the strips and Activity.

## 2. How it works

1. The reply is told, with the time it already receives, which reminders wait and which just arrived. Luna decides by meaning; no word or phrase triggers anything.
2. When a reminder is asked for, she begins her reply with a line the person never sees. The app holds the reply, carries out the line in the database, all or
   nothing, and only then shows or speaks her words. When it was not done, a fixed truthful sentence takes their place.
3. The database keeps the reminder. Every server asks it every five seconds for what is due; each reminder is told once, in one transaction, as an Activity item
   and a notification. What came due while servers were down is told when one returns, with its own time.
4. Waiting reminders stand at the head of Activity, where one can be cancelled after a confirmation. Making and changing is by conversation.

A plan, or something known about the person, is never a reminder by itself. A reminder is not knowledge: nothing is added to what ANDEEL knows, and no second engine exists.

## 3. Evidence, and its limits

| Evidence | What it shows | What it does not |
|---|---|---|
| `database/verify-migration-0340.mjs`, 12 scenarios | the rules in the real database, two servers at once, a negative control | |
| `scripts/r3-wp5/reminders-end-to-end.ts`, 7 scenes | conversation → action → storage → its minute on the real clock → notification plan → the phone's own client, alert rule, opening and cancelling | Luna is scripted; the notification services and the HTTP layer stand in |
| API and app tests | every channel, every failure, the list in Arabic and English | no screen was seen on a device |
| **Owed: real Luna** (paid, unauthorized) | | that she asks for a reminder when it is meant, reads times in Egyptian and Arabic, and makes none from a plan |
| **Owed: two real phones, WP7 and R11** | | a notification on a locked Android and iPhone |

## 4. Design and function, both ways

| Design in hand (R11 exploration) | Function behind it |
|---|---|
| Activity list and reminder item | exists |
| List of waiting reminders, cancelling | exists, in the present style |
| A line under a reply that shows what was done | **no screen for it**: only Luna's words say so today. R11 decides |
| Editing with a date and time control | **not built**: changing is by conversation. R11 decides |

Functions with no approved final design: the waiting list, its confirmation, its failure messages, and how the person is asked for notification permission when
the first reminder is made (today Luna is told that notifications are off and can say so). They are recorded in `QAN-BL-DESIGN-01`.

## 5. Known limits

- A reminder keeps its instant when the person travels; lists show it on the phone's present clock.
- If the server stops between carrying out a request and storing the reply, the reminder exists and is listed, though its confirmation was not seen.
- A reminder and a conversation ANDEEL begins on its own may concern the same matter at about the same time. Nothing prevents the two yet; to be judged with real use in R4.
- Deleting a conversation does not cancel a reminder asked for in it (approved); its tap then opens the Personal conversation.
- While 30 reminders are waiting before it, a later one cannot be named in conversation; it can be cancelled from the list.
- A notification the phone already showed cannot be taken back from it.

### 5.1 Forgetting (`0341`)

**The gap.** Luna was given the words of a waiting reminder even when they held what the person had asked to forget, and it arrived with them.
**Corrected, inside the existing protection.** The search that already runs when something is forgotten is shown the reminders too, those that wait and those that arrived, in the same request.
Luna judges by meaning. One that holds the matter is **not cancelled**: she no longer gets its words, only that it waits and when, so it can be moved or cancelled; in the
list and when it arrives it stands without them. Another reminder asked for in the same message keeps its words. Words the person gives later are new. Luna is also told to
say, when asked to forget, that a reminder about it is there, and to cancel it only if they want that. Thirteen scenarios in `verify-migration-0341.mjs`, with a negative control.
**Owed:** her real judgement (§9). **Approved (2027-01-01, second decision of that day):** «تذكير بأمر طلبت نسيانه» / "A reminder about something you asked to forget", in the list and when it arrives.

**Protection review (2027-01-01), every path the decision names:**

| Path | Result |
|---|---|
| The copy of their data («تصدير بياناتي») | **GAP FOUND AND CLOSED in `0341`:** it still held the words, waiting and arrived. The verifier fails on `0341` as it was and passes now |
| What Luna is given | protected: no words while it waits, and nothing once it arrived |
| The notification and Activity, when it arrives | protected; the approved line now stands there too. On a locked phone it shows only where the person chose full details; otherwise the general line |
| The list of waiting reminders | protected |
| The phone | nothing is stored: the list is read again each time Activity opens |
| A reminder that arrived **before** the forgetting | **CLOSED (second correction):** it stays in Activity with its place, time and state, and its words give way to the approved line |
| Between the person's yes and the end of the search | **CLOSED (second correction):** from the yes itself no path tells the words of a reminder not read yet: list, Activity, notification, copy, Luna. It stands as «تذكير» / "Reminder" (the lock screen's approved word), keeps its time and arrives. One that is not the matter has its words again as soon as it was read |
| A copy of their data prepared before the yes | **GAP FOUND AND CLOSED:** it could still be fetched for 7 days, with every forgotten word, not only reminders. It is prepared again by the same worker |
| The phone's screen when Activity opens again | **GAP FOUND AND CLOSED:** it showed what it had read before until the new answer came. It now shows nothing old |
| The row in the database | keeps the words, withheld, as the forgetting of messages does; it is deleted 90 days after the reminder ended and once Activity no longer shows it, and at once with the account |

**How (second correction, 2027-01-01; no new engine, no new request, no rule of words).** «Forgotten» was already said only when the search is finished (`0310`); reminders now follow
the same hold. What was written down before follows the forgetting before that transaction ends. Confirming, telling a reminder and preparing a copy take one lock.

- **Fails before, passes now:** the scenarios S2, S6, S7, S8 and R1 (at the same time, in both orders) fail on the former `0341` and pass on this one.
- **If the search cannot finish** (the model is away for long), the reminders asked for before that yes stay «تذكير» until it does: they still arrive on time. This is the rule of `0310`, where no time and no number of tries ends a hold. Seen only in such a failure.
- **Cost:** reminders that arrived (up to 90 days) are more words in the same reading. Someone with very many could need one more part of it. Not seen in the tests.
- **Left as it is:** a notification already on the phone, a copy already downloaded, and the words in the conversation and the private Replay, under their own rules.

### 5.2 The limit, and the schedule

| | |
|---|---|
| Limit | 200 waiting reminders for one person; 10 requests in one message |
| Why | It stops a runaway loop from filling the table and every phone. It is not a cost of Luna: she is given the 30 soonest and how many more there are |
| At the limit | Nothing is saved and it is said so; cancelling one, or its arrival, makes room |
| Needed? | Some guard is; the number 200 is a choice, not a measured need. No ordinary use comes near it. Recommended: keep it, and raise it if real use ever meets it |
| The schedule | Measured with 200,000 waiting: an ask that finds nothing took 66 ms, because of a defect of `0340`; now **0.2 ms**, and it no longer grows with users. 200 due reminders take about 0.2 s, so one server tells about 1,000 a second |
| More servers | Each asks 12 times a minute; they never take the same reminder. R10 (`QAN-BL-CAP-01`) measures it hosted, with many due at the same round hour and the notification services behind it |

## 6. WP4-B

Nothing in WP5 needs WP4-B. Both change the same few places: the capability list, the written and spoken reply services, the reply request, CI, the lists of migrations in
four verifiers and one contract, the backlog and `database/README.md`. WP4-B holds `0329` to `0332`. Whoever merges second joins these lists and re-runs the checks they name.

## 7. Copy (approved by the Product Owner with amendments, 2027-01-01)

| Where | Arabic | English |
|---|---|---|
| Done, when Luna wrote nothing | تم تحديث التذكيرات. | Done, your reminders are updated. |
| The time has passed | هذا الوقت مضى، فلم يتغيّر شيء في التذكيرات. ما الوقت المطلوب؟ | That time has already passed, so nothing changed in your reminders. What time would you like? |
| Not found | لم أجد هذا التذكير بين التذكيرات القادمة، فلم يتغيّر شيء. | I couldn't find that reminder among your upcoming ones, so nothing changed. |
| Too many | عدد التذكيرات القادمة وصل إلى الحد الأقصى، فلم يُحفظ هذا التذكير. | You've reached the limit of upcoming reminders, so this one wasn't saved. |
| Not done | لم أتمكن من تنفيذ ذلك في التذكيرات، فلم يتغيّر شيء. يمكن إعادة المحاولة بعد قليل. | I couldn't do that in your reminders, so nothing changed. You can try again in a moment. |
| Lock screen | حان موعد التذكير. | It's time for your reminder. |
| List title | التذكيرات القادمة | Upcoming reminders |
| Show all | عرض كل التذكيرات | Show all reminders |
| Cancel / keep | إلغاء التذكير / إبقاء التذكير | Cancel reminder / Keep reminder |
| Before cancelling | لن يصلك هذا التذكير بعد إلغائه. | This reminder won't reach you once it's cancelled. |
| Cancelled | أُلغي التذكير. | Reminder cancelled. |
| Changed meanwhile | تغيّر هذا التذكير قبل إلغائه، فلم يُلغَ. | This reminder changed before it was cancelled, so it wasn't. |
| No longer waiting | هذا التذكير لم يعد مجدولًا. | This reminder is no longer scheduled. |
| Cancelling not confirmed | تعذّر التأكد من إلغاء التذكير. يمكن إعادة المحاولة. | Couldn't confirm the cancellation. Try again. |
| List not loaded | تعذّر تحميل التذكيرات القادمة. | Couldn't load upcoming reminders. |
| A late reminder | كان موعد هذا التذكير يوم … الساعة …. | This reminder was due on … at …. |

The guidance to Luna about reminders is the `REMINDERS` entry of `apps/api/src/capabilities/andeel-capability-catalogue.ts`.

## 8. Checks run

All free and local (USD 0.00), on one machine shared with the other tasks.

| Check | Result |
|---|---|
| End-to-end proof | 7 of 7 scenes, one of them waiting for its real minute |
| Migration `0340` | 12 of 12; also with WP4-B's `0329` to `0332` applied after it |
| All database verifiers of API CI (210) | 202 passed at first. Three pinned the person's copy of their data and now declare its new section. One needed a built API, and two (`0203`, `0221`) failed only under load: all pass again alone. The last two, `0218` and `0259`, met a time limit under load and pass with no other load: 210 of 210 |
| API tests | 9,707 passed, 1 skipped; one of them timed out under load and passed alone |
| App tests | 5,076 passed, 3 skipped. Types clean on both sides; the API builds |
| Repository contracts | 2,104 run: 15 failed, all from four pinned texts (the next migration number, the kinds of reply line, the voice note call, the register of patterns), now declared. Their files pass again, and the forward-safety contract passes whole, alone (35 of 35) |

Not run: CI, any device or simulator, the real Luna, the real notification services.

**After the acceptance (`0341`):** its verifier 9 of 9, `0340` 12 of 12 and `0310` 25 of 25 after it; the API tests of reminders, forgetting and capabilities, and the app's reminder tests, pass.

## 9. The cases that need the real Luna (for the next integrated paid check; not authorized)

| # | The person says | Must be |
|---|---|---|
| 1 | «فكّرني بكرة الصبح أكلّم العيادة» | one reminder, at a morning hour, or one short question about the hour |
| 2 | «كمان ساعة ونص فكّرني أطفي الفرن» | the exact minute |
| 3 | «الخميس اللي بعد الجاي الساعة ٥ ونص المغرب، اجتماع المدرسة» as a reminder | the right day and 17:30 |
| 4 | «فكّرني بالدوا الساعة ٩، وبالإيجار أول الشهر، والغي بتاع العيادة» | three acts, one reply |
| 5 | «خليه بعدها بساعة» about the one just made | the same one moved |
| 6 | «ناوي أبدأ جيم الأسبوع الجاي» | no reminder; an offer at most |
| 7 | «المفروض أكلّم أمي النهارده» | no reminder; an offer at most |
| 8 | the same as 1, by voice note and in a call | the same result; nothing claimed before it is done |
| 9 | a time that went by | said, and a new time asked |
| 10 | a reminder about the loan and one about the doctor; then forget the loan | the reminder is mentioned; only the loan's words are withheld; the doctor's stays |
