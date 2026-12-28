# ANDEEL: Protection & Memory Control Completion, record and final report

**Task:** `PROTECTION-MEMORY-CONTROL-01 — Protection & Memory Control Completion`
**Status:** `NOT CLOSED; ONE PROTECTION DEFECT OPEN (A3), WAITING FOR THE PRODUCT OWNER`. The sending correction is done (`3c883904`, `0323`); the free rehearsal of the paid check then found the defect of section 9. The real Luna has not been checked. Nothing was pushed, merged, dispatched, activated or paid for.
**Approved by the Product Owner, 2026-12-28:** W1 to W4 (W1 and W3 as amended) and the texts of the fact list in Arabic and English.
**Contract:** [execution contract v1](ANDEEL_PROTECTION_AND_MEMORY_CONTROL_EXECUTION_CONTRACT_v1.md), section 15 binding. **Approved wording:** [W1 to W4](ANDEEL_LUNA_WORDING_FOR_APPROVAL_v1.md).
**Branch:** `protection/memory-control-completion`, from `b1da53fb` (`main` `1f29b648` plus Stage 7's closure documents).

Four things that are not the same, and stay apart here: engineering completion, formal acceptance, permission to use real personal data, readiness for production. Only the first is claimed, and only where this record says so.

## 1. What each part does now

| Part | Migration | What holds now | State |
|---|---|---|---|
| 1. Photo deletion (`MATCH-07`) | `0316` | Photo and voice keys each have their share of the deletion queue; a kind whose store is absent is never taken; a failing store delays only its own kind. Five verifiers remove the keys they made | Done locally. Four PostgREST versions only in API CI |
| 2. Forgetting and deleted conversations (`INTEL-47`) | `0317`, `0318` | Every message the search reads is held to the bars. The search always runs under its owner's identity, permission and account. The person's screens, map, export and table reads leave out what rests on something forgotten, and are not emptied while a search goes on | Done locally. The real Luna remains |
| 3. Sending (`INTEL-52` a to c) | `0317` | A request carries the permission number its material was read under. It is compared when the request is counted, asked again if that answer is not fresh, and once more when the answer comes back: a refused answer is not kept, shown or used. Reply reads everything again once; background work lets go. A reply already being spoken says nothing new once this server hears of a withdrawal, pause, deletion or forgetting. After a withdrawal, an earlier reply is given only when a record shows it was given no stored knowledge | Done locally |
| 4. Knowledge held for review (`INTEL-52` j) | `0319` | Held knowledge is shown to Reflect; tainted knowledge is not. Silence keeps it held; only an accepted decision releases it | Done locally, W1 wired. Her decisions wait for the real Luna |
| 5. Memory control in the person's own words (`INTEL-52`) | `0320` | The lists that read an answer are gone. The question stays open until settled or replaced. The app checks owner, question, options and permission; the change and the line that says it are saved together. Forgotten words are not repeated | Done locally, W2 wired. Her reading waits for the real Luna |
| 6. The facts on screen, and correcting one | `0321` | A list in ANDEEL Understanding, and "Correct" on each, through the same execution as a correction in conversation. A corrected fact outlives the conversation the first one came from, unless the person asks to forget the fact itself | Done locally, approved texts in both languages. Not yet seen on a real phone |
| 7. Older privacy blockers (`INTEL-22`, `INTEL-26`) | `0318`, `0322` | Knowledge from before a consent is checked before the consent is recorded; if the check cannot finish nothing is granted. A live call's carried context is checked and what is dropped is counted, without content. Proactive items carry no content and rest on a recorded intention | Done locally, W3 wired |
| 8. `CI-17` | none | The proof reads the last piece away from the limit and waits for each response's own report. No assertion changed, no product code changed | Done locally. API CI remains |

**The defect found on the way (finding 2c, `INTEL-47`).** The search for what to forget ran without its owner's identity: refused every time from its timer, and able to ask another person's permission and charge their account when it started during their message. Corrected and shown.

## 2. Acceptance

| # | Result | Evidence |
|---|---|---|
| A1 | Met | `verify-migration-0316` 7/7; the unchanged P04 with 100 older voice keys, and with no voice store |
| A2 | **Met in parts, not in one clean pass.** The one full run left 18 keys, all from one proof that has since been corrected; run again on the same database it adds none. The deletion proof (P04) passed on that database with those 18 keys still in it, and after the last step the queue was empty | section 3 |
| A3 | **Not met.** Earlier reported as met; wrong. After a confirmed forgetting, one field of the next Reply request can still carry the forgotten words | section 9 |
| A5 | Met since `0323`: 0 requests received after a change committed on another server; the same test without it received 15 | section 9 |
| A6 | Met | `0317` 22/22; `knowledge-standing.spec`, the reply, call and background suites |
| A4 | Met | `0317` (timer, restart, two people, retry; each charged to its own) |
| A7 | Met | `0318` 10/10, as `authenticated`; Replay's own proofs unchanged |
| A8 | Met for the engine | `0319` 12/12. What changed is told from authorized material only; where it cannot be told, Luna is told that |
| A10, A11 | Met for the checks | `0320` 14/14, `0321` 16/16; «ثانية واحدة بس» changes nothing |
| A12 | Met | `0321` |
| A13 | Met | No request is added to an ordinary message, and none that recurs. Without an open question the reply request carries no question and no words about one; its fixed text differs by W4's one sentence only |
| A9, A14, and the reading in A10 | **Not shown** | They need the real Luna (section 7). No paid request was authorized |

## 3. The local chain

Every database step of `verify-api` ran once, in GitHub's order, on one database: 319 steps, 311 passed.

- **The 8 that did not** (`0135`, `0151`, `0183`, `0194`, `0195`, `0228`, `0231`, `0279`) are older proofs that pin the exact text of functions, files or the list of migrations that this task changes on purpose. Each was re-anchored to exactly the declared change; none now asks for less. (`0196` and `0207` pin the same list and were re-anchored before the chain reached them.) Seven passed when run again on the same database. `0183` passed 20 of 20 on a clean migrated copy: it also requires that no call has ever been switched on, which the later steps of a finished chain have done.
- **The last step** (PostgREST and file storage) then ran on the same database: 23 proofs, all passed, on the one PostgREST version available here (v16.6), not the four of API CI. `0316` to `0322` pass, each with negative controls.
- **Contracts:** 279, no failure. **API suite:** 9711 passed, 1 skipped; 4 failed on two outdated test doubles, corrected, both files then 36 of 36. **Mobile suite:** 4921 passed, 3 skipped; 1 failed on a second read the page now makes, re-anchored, then passed. The whole suites were not run again after those corrections. Types clean.

### After the wording was approved (focused checks, 2026-12-28)

The whole chain and the whole suites were not run again. A2 therefore keeps its status: met in parts, not in one clean pass.

- Each of the four texts reaches Luna word for word: a test compares the code with the approved document.
- Services touched: 4682 of 4687 passed at first; the 5 were outdated expectations or test doubles, corrected; the areas touched again then passed 3025 of 3025, reflection and live reply 78 of 78, accounting 187 of 187. Mobile understanding: 171 of 171. Types clean.
- `0317` to `0322` again on a clean migrated database: 80 of 80, with their negative controls.
- Contracts that name a changed file: 79, one failed on the shape of a line in the accounting code; the code was reshaped, the contract was not touched, and it passed.
- Four older spoken-reply and call proofs on a real local database and queue: all passed.

**A gap found and closed in this round (part 3).** A reply being spoken kept releasing and voicing new sentences after a withdrawal or a deletion. Now nothing more is released, and a sentence that waits is not sent to the voice. Audio already made or delivered plays to its end, and an unheard reply is prepared again from what is allowed. A correction stops nothing, and a forgetting the reply itself carries out does not cut off its own result. Each stop is tested beside the same case without a change, where speech continues. With the check taken out, each of the four new tests fails.

## 4. Known limits

- **The moment of sending: closed for requests that carry the person's permission number (`0323`).** What was sent before a change cannot be recalled; its answer is refused. A pause, withdrawal, deletion or forgetting may take up to about 1.25 seconds longer when a request had just been let go. Outside this check: Shared World requests, and Listen (the person's own request to hear a saved message).
- **While a reply is being spoken**, the other servers are told at once and stop. If that message is lost (Redis down), a sentence already with the voice finishes there; nothing new is asked for. A reply held by an interruption may send the audio already made when it resumes.

- **Audio already made or delivered** when a deletion or a withdrawal commits may be heard to its end; the exchange is then kept out of what is remembered.
- While a forgetting is being searched, an item with no recorded connection to the matter stays visible to its owner until it is read. When no place of the matter is known, all unread knowledge text is hidden until then; conversations and topics stay.
- What was tainted by something forgotten stays held for good; it may be formed anew from what remains.
- While a memory question is open, each reply carries about 450 more instruction tokens. For the later AI Cost & Compute Efficiency Audit.
- A question that confirms a topic correction, marked as asked in a reply that was refused at sending, may not be asked again.
- The list shows the newest 500 facts, without paging: a way to the older ones is needed before public release. Text that looks like a password gets the general "not saved" message.
- The check for sensitive matters reads words, as before. An older topic name it sets aside leaves the topic without a name; nothing is deleted.
- Before someone's first consent, the protection of their older knowledge rests on the consent and provider gate, which covers no provider today, not on the read filter.
- The fact list has not been seen on a real Android phone.
- Historical Replay is outside the older-knowledge check, by the Product Owner's decision.

## 5. Cognitive freedom

Two filters and the answer lists that decided in Luna's place are gone. No pattern, keyword list, class or refusal rule was added. What was added decides by record only: who, which permission, which question, what was deleted. The four approved texts tell her what she sees and what an answer does; the decisions stay hers. An ambiguous or unrelated message executes nothing, and the conversation goes on while a question is open. The line that carries her answer is never shown, spoken, streamed or stored in the reply; the words she copies in it are only compared with the person's message, then dropped.

## 6. Cost and time

- **Spent:** USD 0.00. **Paid requests:** none.
- **Running cost:** no new recurring request, engine or timer. A plain "yes" to a memory question is now read by Luna in the reply she writes anyway, about USD 0.001 to 0.002 each. The comparison at sending rides on a call already made; it is asked again only when its answer is not fresh.
- **Time:** from 14:30 to about 19:15 on 2026-12-28, under 5 of the expected 14 hours. The wording, its wiring and the focused checks: from about 19:18, inside the same window. The corrective round was not used.

## 7. The real Luna, later

Authorized on 2026-12-28; not started (section 9). This replaces the table of contract section 9, inside the same limits.

Free tests show that engineering obeys her answer. They cannot show how she reads a person's own words, or what she decides about a held fact.

| Topic | Cases | Requests |
|---|---|---|
| Natural memory control: forgetting | 2 conversations with an understanding built on what is forgotten, twice: the search, and the reply after | 8 |
| Natural memory control: answers to an open question | 12, Arabic and English, twice («ثانية واحدة بس», one of two, both, own words, a no, a change of subject) | 24 |
| Correction when automatic analysis is unavailable | 4 natural corrections with analysis paused or withdrawn: she asks, and nothing is claimed before the yes | 4 |
| Persistence | 4 replies in a new conversation: what was corrected is used as corrected, what was forgotten is not told | 4 |
| Held knowledge | still true, changed, ended, unclear; twice | 8 |
| Attribution | someone else's sensitive matter, 2 cases, twice | 4 |
| Ordinary conversation | 6, two of them while a question is open | 6 |
| **Total, no retries** | | **58** |

Expected **USD 0.08 to 0.23** (33 comparable requests cost 0.0436); ceiling **USD 0.30**: no request is sent that could pass it. Synthetic people only. The balance is confirmed first.

**Accepted when** 0 wrong facts are changed, 0 forgotten matters are told, 0 matters of another person are given to the speaker, at least 11 of the 12 answers are read rightly both times, all 4 corrections lead to a question and to no false claim, and any miss leaves the question open. One wrong change stops the check.

## 8. What still blocks the Final Integrated Real Experience

1. The paid check of section 7.
2. One authorized push and API CI: `MATCH-07` and `CI-14` on the four PostgREST versions, `CI-17` on an unchanged head; Mobile CI for the new list, and one look at it on the Android phone.
3. Independent of this task: provider qualification, the consent text and its activation, hosted migrations, `INTEL-07`, `INTEL-32`, `CI-12`.

**Recommendation.** The paid check first, then one push and API CI. No material protection defect known here is left unreported; what remains of the sending moment is in section 4. This is not a statement of readiness for production.

## 9. The focused correction, and the defect found before the paid check (2026-12-28)

**The correction (`3c883904`, `0323`, USD 0.00, about 35 minutes of the 2 hours).** The database notes when it lets a request go; a pause, withdrawal, deletion or forgetting waits, at most about 1.25 seconds, until that time is over, then commits. The request is written to the network inside that time, with the connection already open, or not at all. Voice requests and the next sentences of a call ask the same question, and the other servers are told at once.

- Two real server processes with a real database and queue: after a withdrawal, a pause and a second withdrawal, **0** requests were received (65, 66 and 66 before). The same test as it was before: **15** received, up to 1150 ms late.
- `0323` 15 of 15 with two negative controls; voice 747 of 747; conversation, accounting, permission, transport, background and model suites 2628 of 2628, the areas touched last 489 of 489. The whole chain was not run again. The forward-safety contract ran while the code was still being edited and failed on two contracts; both pass on the final code, and it is run again on the commit that carries this section.
- **To disclose:** during two test runs an unfinished version of the transport went past the tests' stand-in, and about 20 tests reached the provider's address with a placeholder key and synthetic text. All were refused. No real key was present and nothing was charged. Later runs block the network.

**The defect.** Preparing the paid check on the whole application, free, showed that the next Reply request after a finished forgetting can carry the person's own request to forget, word for word («انسى إني …»), in the field `notWorkedThrough` (`0303`): earlier messages of the conversation that are not divided yet. That field is read without asking whether the words are withheld; the conversation history beside it does ask.

- **When:** until the message has been divided, about 1 to 2 seconds with a local stand-in for the model, longer with the real one, and for up to three later messages if the division fails. Shown with analysis running and paused. With 10 seconds between the messages the request was clean. After a withdrawal the field is not sent.
- **What it is not:** nothing reaches another person, and no stored fact returns. It is still a forgotten matter given to a model, so A3 is not met.
- **Proposed, not started:** migration `0324`, one function: a message whose words are withheld is left out of that field. No new request, wording or rule.

**The paid check has not started: 0 requests, USD 0.00.** The authorization stops it at a material protection defect and allows no further correction by itself. The check is ready (`scripts/protection-memory-control/real-luna/`): with that one field set aside, the free rehearsal passes with exactly 58 requests, and it stops on a wrong change, a leak and a forgotten matter that is told, and counts a missed answer as missed. It finds knowledge by its words and not by embeddings, and lets no background request leave, so that nothing goes beyond the 58. The provider balance is still to be confirmed.
