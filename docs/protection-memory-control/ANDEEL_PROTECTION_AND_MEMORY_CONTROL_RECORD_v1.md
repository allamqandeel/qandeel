# ANDEEL: Protection & Memory Control Completion, record and final report

**Task:** `PROTECTION-MEMORY-CONTROL-01 — Protection & Memory Control Completion`
**Status:** `ENGINEERING COMPLETE LOCALLY EXCEPT WHAT WAITS FOR LUNA'S WORDING; NOT CLOSED`. Nothing was pushed, merged, dispatched, activated or paid for.
**English texts of the fact list, proposed, not approved:** "What ANDEEL remembers" · "Correct" · "Write the correct information" · "Confirm" · "The correction is saved." · "This information has just changed. Look at it again." · "The correction wasn't saved. Try again." · "No information is kept yet."
**Contract:** [execution contract v1](ANDEEL_PROTECTION_AND_MEMORY_CONTROL_EXECUTION_CONTRACT_v1.md), section 15 binding. **Wording waiting for approval:** [W1 to W4](ANDEEL_LUNA_WORDING_FOR_APPROVAL_v1.md).
**Branch:** `protection/memory-control-completion`, from `b1da53fb` (`main` `1f29b648` plus Stage 7's closure documents).

Four things that are not the same, and stay apart here: engineering completion, formal acceptance, permission to use real personal data, readiness for production. Only the first is claimed, and only where this record says so.

## 1. What each part does now

| Part | Migration | What holds now | State |
|---|---|---|---|
| 1. Photo deletion (`MATCH-07`) | `0316` | Photo and voice keys each have their share of the deletion queue; a kind whose store is absent is never taken; a failing store delays only its own kind. Five verifiers remove the keys they made | Done locally. Four PostgREST versions only in API CI |
| 2. Forgetting and deleted conversations (`INTEL-47`) | `0317`, `0318` | Every message the search reads is held to the bars. The search always runs under its owner's identity, permission and account. The person's screens, map, export and table reads leave out what rests on something forgotten, and are not emptied while a search goes on | Done locally. The real Luna remains |
| 3. Sending (`INTEL-52` a to c) | `0317` | A request carries the permission number its material was read under. It is compared when the request is counted, asked again if that answer is not fresh, and once more when the answer comes back: a refused answer is not kept, shown or used. Reply reads everything again once; background work lets go. After a withdrawal, an earlier reply is given only when a record shows it was given no stored knowledge | Done locally |
| 4. Knowledge held for review (`INTEL-52` j) | `0319` | Held knowledge is shown to Reflect; tainted knowledge is not. Silence keeps it held; only an accepted decision releases it | Engineering done. The instruction (W1) waits |
| 5. Memory control in the person's own words (`INTEL-52`) | `0320` | The lists that read an answer are gone. The question stays open until settled or replaced. The app checks owner, question, options and permission; the change and the line that says it are saved together. Forgotten words are not repeated | Engineering done. **Without W2 a question asked in conversation cannot be answered in the product** |
| 6. The facts on screen, and correcting one | `0321` | A list in ANDEEL Understanding, and "Correct" on each, through the same execution as a correction in conversation. A corrected fact outlives the conversation the first one came from, unless the person asks to forget the fact itself | Done locally. The English texts are proposed |
| 7. Older privacy blockers (`INTEL-22`, `INTEL-26`) | `0318`, `0322` | Knowledge from before a consent is checked before the consent is recorded; if the check cannot finish nothing is granted. A live call's carried context is checked and what is dropped is counted, without content. Proactive items carry no content and rest on a recorded intention | Done locally, except one sentence to Luna (W3) |
| 8. `CI-17` | none | The proof reads the last piece away from the limit and waits for each response's own report. No assertion changed, no product code changed | Done locally. API CI remains |

**The defect found on the way (finding 2c, `INTEL-47`).** The search for what to forget ran without its owner's identity: refused every time from its timer, and able to ask another person's permission and charge their account when it started during their message. Corrected and shown.

## 2. Acceptance

| # | Result | Evidence |
|---|---|---|
| A1 | Met | `verify-migration-0316` 7/7; the unchanged P04 with 100 older voice keys, and with no voice store |
| A2 | **Met in parts, not in one clean pass.** The one full run left 18 keys, all from one proof that has since been corrected; run again on the same database it adds none. The deletion proof (P04) passed on that database with those 18 keys still in it, and after the last step the queue was empty | section 3 |
| A3, A5, A6 | Met | `0317` 22/22; `knowledge-standing.spec`, the reply, call and background suites |
| A4 | Met | `0317` (timer, restart, two people, retry; each charged to its own) |
| A7 | Met | `0318` 10/10, as `authenticated`; Replay's own proofs unchanged |
| A8 | Met for the engine | `0319` 12/12. What changed beneath a fact is told only with W1 |
| A10, A11 | Met for the checks | `0320` 14/14, `0321` 16/16; «ثانية واحدة بس» changes nothing |
| A12 | Met | `0321` |
| A13 | Met | No request is added to an ordinary message, and none that recurs. Without an open question a reply request is the same text as before |
| A9, A14, and the reading in A10 | **Not shown** | They need the real Luna. No paid request was authorized |

## 3. The local chain

Every database step of `verify-api` ran once, in GitHub's order, on one database: 319 steps, 311 passed.

- **The 8 that did not** (`0135`, `0151`, `0183`, `0194`, `0195`, `0228`, `0231`, `0279`) are older proofs that pin the exact text of functions, files or the list of migrations that this task changes on purpose. Each was re-anchored to exactly the declared change; none now asks for less. (`0196` and `0207` pin the same list and were re-anchored before the chain reached them.) Seven passed when run again on the same database. `0183` passed 20 of 20 on a clean migrated copy: it also requires that no call has ever been switched on, which the later steps of a finished chain have done.
- **The last step** (PostgREST and file storage) then ran on the same database: 23 proofs, all passed, on the one PostgREST version available here (v16.6), not the four of API CI. `0316` to `0322` pass, each with negative controls.
- **Contracts:** 279, no failure. **API suite:** 9711 passed, 1 skipped; 4 failed on two outdated test doubles, corrected, both files then 36 of 36. **Mobile suite:** 4921 passed, 3 skipped; 1 failed on a second read the page now makes, re-anchored, then passed. The whole suites were not run again after those corrections. Types clean.

## 4. Known limits

- **A voice or live reply already being spoken** when a deletion or a withdrawal commits may be heard to its end; the exchange is then kept out of what is remembered. What was already sent cannot be recalled.
- While a forgetting is being searched, an item with no recorded connection to the matter stays visible to its owner until it is read. When no place of the matter is known, all unread knowledge text is hidden until then; conversations and topics stay.
- What was tainted by something forgotten stays held for good; it may be formed anew from what remains.
- An ignored question costs about 300 instruction tokens in each reply while it is open.
- A question that confirms a topic correction, marked as asked in a reply that was refused at sending, may not be asked again.
- The list shows the newest 500 facts, without paging. Text that looks like a password gets the general "not saved" message.
- The check for sensitive matters reads words, as before. An older topic name it sets aside leaves the topic without a name; nothing is deleted.
- Before someone's first consent, the protection of their older knowledge rests on the consent and provider gate, which covers no provider today, not on the read filter.
- The fact list has not been seen on a real phone.
- Historical Replay is outside the older-knowledge check, by the Product Owner's decision.

## 5. Cognitive freedom

Two filters and the answer lists that decided in Luna's place are gone. No pattern, keyword list, class or refusal rule was added. What was added decides by record only: who, which permission, which question, what was deleted. Three texts for her are written and wait; none is in the product.

## 6. Cost and time

- **Spent:** USD 0.00. **Paid requests:** none.
- **Running cost:** no new recurring request, engine or timer. A plain "yes" to a memory question is now read by Luna in the reply she writes anyway, about USD 0.001 to 0.002 each. The comparison at sending rides on a call already made; it is asked again only when its answer is not fresh.
- **Time:** from 14:30 to about 19:15 on 2026-12-28, under 5 of the expected 14 hours. The corrective round was not used.

## 7. The real Luna, later

Contract section 9 stands: 58 requests, at most USD 0.30, after the wording is approved. Not requested now.

## 8. What still blocks the Final Integrated Real Experience

1. The approval of W1 to W4, and their wiring (small; local and free).
2. The paid check of section 7.
3. One authorized push and API CI: `MATCH-07` and `CI-14` on the four PostgREST versions, `CI-17` on an unchanged head; Mobile CI for the new list, and one look at it on the Android phone.
4. Independent of this task: provider qualification, the consent text and its activation, hosted migrations, `INTEL-07`, `INTEL-32`, `CI-12`.

**Recommendation.** Ready to be integrated as engineering once W2 is decided. Integrating before that would leave a memory question asked in conversation without a way to answer it there. This is not a statement of readiness for production.
