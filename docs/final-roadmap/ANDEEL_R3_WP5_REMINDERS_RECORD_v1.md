# ANDEEL — R3 WP5 — Reminders — Record v1 (2027-01-01)

**Status:** ENGINEERING COMPLETE LOCALLY — awaiting the Product Owner's review. Not pushed, not merged, not hosted. `QAN-BL-NOTIF-03` stays open until two phones have shown it.
**Authorization:** [decision of 2027-01-01](ANDEEL_R3_WP5_WP6_PARALLEL_AUTHORIZATION_PO_DECISION_2027-01-01.md). **Contract:** [R3 V2](ANDEEL_R3_EXECUTION_CONTRACT_v2.md) WP5, D9, acceptance 15.
**Branch:** `r3/wp5-reminders`. **Base:** `622556be`. **Migration:** `0340` (`0329` to `0339` are left to WP4-B). **Cost:** USD 0.00.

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
- Deleting a conversation or forgetting a matter does not cancel a reminder asked for in it; its tap then opens the Personal conversation. This is a choice for the Product Owner.

## 6. WP4-B

Nothing in WP5 needs WP4-B. Both change the same few places: the capability list, the written and spoken reply services, the reply request, CI, the lists of migrations in
four verifiers and one contract, the backlog and `database/README.md`. WP4-B holds `0329` to `0332`. Whoever merges second joins these lists and re-runs the checks they name.

## 7. Copy batch for approval (proposed; nothing else was worded)

| Where | Arabic | English |
|---|---|---|
| Done, when Luna wrote nothing | تم ذلك في التذكيرات. | Done, your reminders are updated. |
| The time has passed | هذا الوقت مضى، فلم يتغيّر شيء في التذكيرات. ما الوقت المطلوب؟ | That time has already passed, so nothing changed in your reminders. What time would you like? |
| Not found | لم أجد هذا التذكير بين التذكيرات المنتظرة، فلم يتغيّر شيء. | I couldn't find that reminder among the ones waiting, so nothing changed. |
| Too many | عدد التذكيرات المنتظرة وصل إلى الحد الأقصى، فلم يُحفظ هذا التذكير. | You've reached the limit of waiting reminders, so this one wasn't saved. |
| Not done | لم أتمكن من تنفيذ ذلك في التذكيرات، فلم يتغيّر شيء. يمكن إعادة المحاولة بعد قليل. | I couldn't do that in your reminders, so nothing changed. You can try again in a moment. |
| Lock screen | حان موعد تذكير طلبته. | It's time for a reminder you asked for. |
| List title | تذكيرات منتظرة | Waiting reminders |
| Show all | عرض كل التذكيرات | Show all reminders |
| Cancel / keep | إلغاء التذكير / إبقاء التذكير | Cancel reminder / Keep reminder |
| Before cancelling | لن يصلك هذا التذكير بعد إلغائه. | This reminder won't reach you once it's cancelled. |
| Cancelled | أُلغي التذكير. | Reminder cancelled. |
| Changed meanwhile | تغيّر هذا التذكير قبل إلغائه، فلم يُلغَ. | This reminder changed before it was cancelled, so it wasn't. |
| No longer waiting | هذا التذكير لم يعد منتظرًا. | This reminder is no longer waiting. |
| Cancelling not confirmed | تعذّر التأكد من إلغاء التذكير. يمكن إعادة المحاولة. | Couldn't confirm the cancellation. Try again. |
| List not loaded | تعذّر تحميل التذكيرات المنتظرة. | Waiting reminders couldn't load. |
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
