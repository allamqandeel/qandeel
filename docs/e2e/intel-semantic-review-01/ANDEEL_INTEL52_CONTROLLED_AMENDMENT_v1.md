# ANDEEL: INTEL-52. Ordinary speech is not a memory command, and what a reply may carry follows the permission

**Slice:** `QAN-BL-INTEL-52`, finding 1 and the consent gap found before its removal. **IMPLEMENTED LOCALLY (`075c9650`); ENGINEERING ACCEPTED BY THE PRODUCT OWNER, 2026-12-26.** Not a semantic verification with the real Luna. The item stays open (section 8 and the backlog entry).
**Date:** 2026-12-26. **Branch:** `intel/i52-natural-correction`, from Stage 6 (`f061b96b`). Independent of the Stage 7 candidate, which is not accepted. No push, pull request, CI or hosted change. No provider request: USD 0.00.
**Authority:** Product Owner, "FINAL INSTRUCTION APPROVAL & LOCAL IMPLEMENTATION AUTHORIZATION", 2026-12-26.

## 1. What this amends

| Contract | It said | It says now |
| --- | --- | --- |
| `MEM-AR-01B` (PD-2) | The shape of an Arabic or English sentence can be a correction or a reversal | Retired, for everyone and in every permission state. Nothing replaces it |
| `MEM-AR-01A` («بطلت» fails closed) | The background writer holds back «بطلت X» beside a related Memory, for the correction of 01B | Retired with 01B: there is no such correction left to wait for |
| `MEM-AR-01C` (L-11, L-12) | A correction read from a sentence may ask whom it is about, or answer "I already have it that way" | Retired with the reading that led to them. The database rules stay |
| `S8B-03` (C-57) | The question asked back after a spoken correction read from its shape | Not said any more. The approved row stays in the record |
| Stage 5, K-10 | The fixed grammar of memory requests is kept, reviewed on counts | Reviewed: the correction part is retired. Remembering, forgetting, inspecting and "do not rely on it" stay |
| Stage 5, the MEMORY capability entry | One text, or a short line when nothing is available | The approved text of the permission in force (section 4) |

## 2. The original purpose, and what it did

The patterns were written in October 2026, when no model read a correction. They let "I do not live in Giza, I live in Tanta" change the stored fact in the same turn.

They read any "not X. Y" that way. Over 51 stored conversations (592 messages) they matched 8 messages. **None was a correction.** Three were carried out, all wrong. In one, a man on the day of a burial said that he wanted nothing and had only wanted to say it to someone who would not cry. The app replaced his plan to build quail cages with that sentence, and told him so. In 432 local run databases every correction these patterns made was wrong. The same reading made background understanding skip the message.

## 3. What was removed

- `memory-control.interpreter.ts`: `CORRECT_AR`, `CORRECT_EN_DO`, `CORRECT_EN_BE`, every reversal pattern, `interpretNaturalReversal`, the `CORRECT` intent.
- `memory-control.resolution.ts`, `.service.ts`, `.repository.ts`, `.types.ts`, `.copy.ts`: what only served them: the choice of a reversal's target, the correction plan read from a sentence, its question about whom it concerns, "already correct" and the spoken question C-57.
- `memory-write-evaluator.service.ts`: the screen that held back «بطلت X».

One consequence: when the question is about a compound fact, the words of the message are no longer read again to choose one part of it. That stays for forgetting and "do not rely on it".

## 4. What Luna is told (approved word for word)

| Permission | Text |
| --- | --- |
| Agreed, and analysis runs | **A**: today's text, unchanged letter for letter |
| Never agreed; paused; agreed to an older version; agreed, but not to the provider in use | **B** |
| Withdrawn | **C** |
| Cannot be read | **B** beside stored facts, the short line without. Never A |

The texts stand in `andeel-capability-catalogue.ts`, and are written a second time in the tests, which do not take them from the code. The choice reads the permission only, never what somebody says. An unread permission starts no analysis.

## 5. The consent gap, and the protection

**Found before the removal.** After a withdrawal, stored facts were no longer given to a model. The app's own replies about them were, inside the conversation: "I now remember A instead of B", the list of what is remembered, the list of matches. **Reproduced** in the request that would have been sent, written and in a call.

**The protection (`0312`).** While the permission is withdrawn, a reply whose message has a Memory command reaches a model as the mark that already stands for removed words. It is known by its record, never by its words.

- Unchanged: the person's own messages, every other reply, what the person sees, Replay, every stored row, forgetting. When permission is given again, so are these replies.
- A question that Luna asks after the withdrawal stays hers to see: it was written without that knowledge.
- A withdrawal while a reply is being prepared: the permission is asked again when the knowledge read was refused, and the conversation is read again when it was withdrawn just now.

**Not covered, and why.**
1. An ordinary reply in which Luna herself repeated something stored stays in the history. There is no trusted record of which replies did so, and removing ordinary replies was excluded.
2. A question she asked before the withdrawal that the app could not open has no record, so it is not withheld.
3. A withdrawal in the moment between the last read and the sending takes effect from the next message.

## 6. How a correction is made now

| Permission | How |
| --- | --- |
| Agreed and running | The background reading of the conversation, or Luna's question and the person's "yes" |
| Every other state | Luna's question and the person's "yes" |

A "no", or an answer about something else, changes nothing. A correction never changes a permission and starts no analysis. **Not shown here:** how often the real Luna asks. Only her instruction and the path behind it are proven.

## 7. Evidence (free, local)

| Check | New code | Old code |
| --- | --- | --- |
| `what-a-reply-carries.ts`: 14 scenes through the real service classes and database, to the request that would be sent | 14 pass | 11 fail, among them the leak and the overwritten quail cages |
| `verify-migration-0312` | 8 of 8 | its negative control gives every withheld reply |
| `ordinary-speech-is-no-command`, `ordinary-speech-reaches-understanding` | pass | 18 of 26 fail (counted before one more message was added) |
| `memory-text-by-permission` | pass | the texts and the read do not exist |

Contract tests amended because they required the retired behaviour, each marked `AMENDED` or `RE-ANCHORED` where it stands: `w3-mega-m`, `mem-ar-01`, `s8b-03`, `s8b-05`, `verify-0194`, `-0195`, `-0196`, `-0207`, and the memory specs. Every other criterion in them is unchanged.

**Cost.** One permission read per reply, in place of the one that was there. After a withdrawal, one more history read for replies within five minutes of it. No model request is added. Measured on this machine: the permission read takes about 0.4 ms (0.3 before); the history read of a withdrawn person takes 17 to 31 ms over 410 messages, and stays about 10 ms for everyone else. Estimated size of the MEMORY text (this repository's estimator, not a provider count):

| State | Before | Now | Difference |
| --- | ---: | ---: | ---: |
| Agreed and running | 204 | 204 | 0 |
| Never agreed, nothing stored shown | 22 | 211 | +189 |
| Paused or older version, or never agreed with something stored shown | 204 | 211 | +7 |
| Withdrawn | 22 | 123 | +101 |

**The migration.** The instruction proposal expected none. The protection needs one: the database is where every reader of the conversation gets its words, and the only place that knows which reply answered a Memory command. `0311` belongs to the Stage 7 candidate and is absent on this branch.

## 8. What stays open in `QAN-BL-INTEL-52`

- A forgetting that matches two facts, where the person does not pick one (finding 2). Untouched by decision.
- While a question waits, an answer that contains two number words, such as «ثانية واحدة بس», is met with the question again. Nothing is changed or lost. Found here, not corrected.
- With the real Luna: whether she asks before a stored fact is to change where analysis does not run, and whether her replies stay natural under texts B and C.
