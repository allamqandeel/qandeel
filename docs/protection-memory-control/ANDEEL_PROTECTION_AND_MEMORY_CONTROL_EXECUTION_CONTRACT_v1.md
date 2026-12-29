# ANDEEL: Protection & Memory Control Completion, execution contract v1

**Status:** `APPROVED AND AUTHORIZED FOR LOCAL IMPLEMENTATION, 2026-12-28` (section 15, which binds over the rest). Not authorized: paid requests, push, pull request, CI, merge, hosted migrations, real personal data, activation, provider or model changes.
**Base:** `main` `1f29b64814b8f3acab4a8642998172fc5feddc06`. Next free migration `0316`. Replaces the [scope proposal v1](ANDEEL_PROTECTION_MEMORY_CONTROL_COMPLETION_SCOPE_PROPOSAL_v1.md).
**Rule:** Luna understands. Engineering enables and protects.

In this document, **shown** means run on this computer or read in a CI log today; **read** means established from the code only; **open** means not established.

## 1. Result for the person

1. What I delete or ask ANDEEL to forget is gone from what it is given, from what it shows me, and, for a photo, from storage.
2. When I withdraw permission, what it knew stops being used.
3. When I confirm, refuse or correct in my own words, the right thing happens, and I am told what really happened.
4. I can correct a stored fact myself, on screen.

## 2. Verified starting state

| | |
|---|---|
| `main` | `1f29b648`, the same on GitHub and here; pull request 444 merged |
| Migrations | `0311` to `0315` present; `0316` is free |
| Local closure documents | Kept: `docs/isr01-stage7-post-merge` (from `eb07072a`, `b8ad2d8f`). This task's branch starts from it, so they travel in its one pull request |
| `main` API CI (52236237964) | Finished: **failed**, at S6-06 P04 only (`MATCH-07`). The media proof of `CI-17` passed |
| Programme | `INTEL-SEMANTIC-REVIEW-01` stays closed; nothing below reopens it |

## 3. What was found

### Part 1. Photo deletion (`MATCH-07`): the cause is found

- **Shown.** The unchanged photo proof passes with an empty deletion queue. With 24 or 25 older voice keys waiting it fails at P04 with GitHub's exact words.
- **Mechanism.** One queue holds photo and voice keys. The worker takes the 25 oldest due keys, whatever their kind (`0162:897`, `introduction-media-erasure.worker.ts`). The proof's worker has no voice store, so it postpones voice keys without contacting storage. That is why GitHub's log shows a listing and no delete.
- **Where the voice keys come from. Shown.** Five verifiers leave 54 of them behind: `0236` (8), `0258` (5), `0271` (26), `0272` (3), `0275` (12). They become due minutes later, long before P04 runs on GitHub. `0271` to `0275` arrived with Stage 2, which is when P04 began to fail. The earlier search had checked four other verifiers.
- **Shown from end to end.** The unchanged P04, run on the database that `0258` to `0275` had left, with nothing added by hand, fails with the same words and **0 delete requests**, as on GitHub.
- **For the product.** The photo is late, not kept: about 30 seconds for each 25 older keys. But a large voice deletion, or a voice store that is down, may delay a person's photo, and should not.

### Part 2. Forgetting and deleted conversations (`INTEL-47`)

| # | Finding | Basis |
|---|---|---|
| 2a | `forget_items_v1` skips the deleted-conversation bar **and** the not-permitted bar for any message that is "mandatory to read". Openings always are; so are messages not yet learned | Shown in the live function; seen in the paid run of 2026-12-27 |
| 2b | `server_claim_forget_scope_v1` adds the messages around the request without that bar | Read |
| 2c | **New. The search for what to forget runs without the person's identity.** Started by its timer, it is refused before any request, every time. Started from another person's message, it may ask **that** person's consent and charge **their** account for someone else's request. After five failures it rests, and everything before the "yes" stays withheld | **Shown** with the compiled code and a fake client. In the usual case it runs inside the person's own message, which is why the evaluations did not see it |
| 2d | Nothing asks again, between building a request and sending it, whether something was deleted or forgotten meanwhile | Read; no such check found |
| 2e | The person's own screens show an understanding that rests partly on what was forgotten: the Understanding screen, topic knowledge, memory list replies, topic names on the map; also the personal export | Shown for the functions (none asks the withholding question); the Understanding screen is read |

Models are already protected from restored old text (`0313`, `0314`). Historical Replay has its own readers and is not touched.

### Part 3. Withdrawal of consent (`INTEL-52` a to c)

- **Read.** An earlier ordinary reply that repeats stored knowledge, an opening, and a memory question without a command all still reach the model after a withdrawal: only replies to a memory **command** are withheld (`0312`).
- **Read.** Which facts a reply was *given* is recorded, not which it *repeated*. Older replies have no record at all.
- **Read.** Reply reads the permission when it starts and does not read it again before sending, unless the knowledge read was refused.
- There is one place every accounted request passes: `ledger.begin` in `ai-provider-call-accounting.ts`. It already makes one database call and knows the person.

### Part 4. Knowledge held for review (`INTEL-52` j)

- **Read.** The database already puts held facts first in Reflect's material, marked `review`. The application then removes them with the general "usable" filter (`reflection.request.ts:153`), so Luna never sees one and none is released.
- **Two traps.** Removing the filter alone would be wrong: today silence counts as reviewed, and she is not told what changed.
- **Read.** Held facts are also skipped by the search for what to forget, and missing from what the person is shown.

### Part 5. Natural memory control (`INTEL-52`)

| # | Finding | Basis |
|---|---|---|
| 5a | **Worse than recorded.** «ثانية واحدة بس» and "one second" are read as *the second option*. With two or more options and a request to forget, **the second fact would be deleted**. The backlog says nothing changes; that is true only with one option | Reading of the words shown; the deletion that follows is read in the code |
| 5b | "Yes, I live alone now" is not understood as a yes; «هي» alone is | Shown |
| 5c | A "yes" to several matches asks for a number; if the person moves on, nothing is forgotten | Read |
| 5d | A question can be answered only in the very next message | Read |
| 5e | Nothing lets Luna answer an open question; fixed word lists decide (`memory-control.interpreter.ts:199-253`) | Read |
| 5f | "Done, I've forgotten «…»" repeats the forgotten text | Read; seen in the evaluation |
| 5g | A correction of a fact made in the same answer is refused | Read |
| 5h | Where analysis is off, a correction said in conversation lasts only through Luna's question, which she did not ask in the paid checks | Recorded |

The app's own "done" is saved in the same transaction as the change, so it cannot come before it. `INTEL-52` (i) is not reopened.

### Part 6. Direct correction

- **Read.** There is **no** screen that lists stored facts and no way to correct one. The Understanding screen shows facts as plain lines under an understanding, without an identity. A fact that supports no understanding is nowhere to be seen.
- The execution behind a conversational correction can be shared, but today it needs a conversation message, both as its key and as its evidence.

### Part 7. Privacy blockers

| Item | Today |
|---|---|
| `INTEL-22` (1) self or another person | Still true. Facts carry whose they are; the check of an understanding does not use it |
| (2) re-check of older knowledge | The service exists; nothing calls it. New text is checked when formed |
| (3) names in historical Replay | Not re-checked. Doing so would contradict the approved rule that a finished Replay changes only by deletion |
| (4) live attention | Its carried context is not checked and its refusals are not counted. Refusals in Reflect are not counted either |
| `INTEL-26` new tables | **Shown:** no table of the private intelligence schema is readable through the Data API. A verifier already fails when a new table is exposed |
| `INTEL-26` older rule | **Still a defect.** The 27 owner policies (`0273`) use the older bar, so an understanding resting partly on something forgotten stays readable that way |

No real person's data is affected: consent is not activated and no hosted database was migrated.

### Part 8. `CI-17`: explained, no product defect found

- **Shown in the CI log.** 18 responses, all correct; the bytes were identical. Only the last check failed: the last response was reported `LIFETIME`, not `COMPLETE`.
- **Explanation.** The proof lowers the limit to one second and reads at a speed at which the last piece can end at that same second. The person's phone had the whole file; the label lost a race of milliseconds.
- **Open.** The exact tie was not reproduced here: in 111 tries near the limit, the file was either whole and `COMPLETE` or cut and `LIFETIME`.

## 4. What will be done

| Part | Change | Not done |
|---|---|---|
| **1** | The worker takes a fair share of each kind of key, and never a kind whose store it does not have. The five verifiers remove their keys, and a contract holds every verifier to it | No assertion of P04 changes |
| **2** | Both bars apply to every message, and to the messages around the request; a barred message does not stop the forgetting from finishing. The search runs under the identity of the person whose request it is. The person's screens, the Data API and the export ask the withholding question already asked for the models | No change to Replay. No old text is ever restored: Luna may form it anew from what remains |
| **2, 3** | **One check at the moment of sending.** Each request carries the person's permission and deletion state as it was *before* its first read. `ledger.begin` compares, in the call it already makes. If it changed: Reply builds its request again once; background work lets go and is taken up later | No new request, no new service. What was already sent cannot be recalled, and nothing will claim it was |
| **3** | After a withdrawal, a reply or opening of ANDEEL's from before it is given to a model only when a record shows it was given no stored knowledge. The person's own messages always stay | Nothing is judged by its words |
| **4** | Reflect is shown each held fact, what changed beneath it, and is asked to decide: it still holds, it changed, it ended. Only an accepted answer releases it; silence keeps it held for the next ordinary Reflect. Nothing forgotten, deleted or withdrawn is shown | No new engine, timer or extra request |
| **5** | While a memory question is open, Luna reads the answer in the reply she writes anyway, and names the facts meant or says it is no answer. Engineering checks only: this question, still open, unchanged facts, this person. The change and the result line are saved together, and the app writes the result. The word lists for answers go. The question stays open in its conversation until answered, refused or replaced. The confirmation no longer repeats the text. A correction may name a fact of the same answer | Spoken confirmations keep their "heard clearly" rule. The wording that starts a forget, remember or "do not rely on it" request was approved in Stage 5 and is not reopened |
| **6** | The Understanding screen gains a simple list of the facts ANDEEL keeps, and "Correct" on each. It uses the conversational correction's own execution, moved into one shared function, and is marked as made on this screen | No forget button, no editing of understandings, no second correction system |
| **7** | The older knowledge check runs once when consent is given; the live call's carried context is checked; refusals are counted, without content. The owner policies follow the newer rule. One sentence to Luna: a matter told about someone else is that person's | No new classifier, no ban, no change to Replay |
| **8** | The proof reads the last piece so that it cannot tie with the limit, keeping every assertion | No Replay redevelopment |

**Excluded:** `INTEL-45`, `-50`, `-51`; voice, World and the iOS gates; hosted migrations, activation, real personal data; any style or intelligence tuning.

## 5. Order and parallel work

Expected migrations, forward only: `0316` queue, `0317` supply and sending check, `0318` person's view, `0319` held knowledge, `0320` memory control and direct correction.

| Step | Work | Beside it |
|---|---|---|
| 0 | Branch, power settings, database copies, exact copy and instruction texts for approval | |
| 1 | Part 1 and Part 8 | Independent, first |
| 2 | Part 2 (supply and identity), Part 3, the sending check | Part 7, live call and counts |
| 3 | Part 4, after step 2, so that what is shown again is already safe | The person's view and the Data API |
| 4 | Part 5 | Screen work of Part 6 against the agreed interface |
| 5 | Part 6, on Part 5's shared execution | |
| 6 | Integrated verification, then the one corrective round if needed | |

At most three lanes at once, and never two on the same files. One owner for migrations. Media, audio and call proofs run alone, because they measure time.

## 6. Acceptance

Each line has a negative control that fails without the change. **D** is deterministic and free; **L** needs the real Luna.

| # | Accepted when | |
|---|---|---|
| A1 | With 100 older voice keys waiting, one worker cycle removes the photo: file gone, HEAD 404, no key or handle left. With the voice store absent, the same | D |
| A2 | All verifiers in GitHub's order on **one** database leave 0 due keys, and P04 passes after them | D |
| A3 | From the moment of deletion or a confirmed forgetting, 0 barred items in the captured requests of Reply, Read, Reflect, Initiative, the forget search, the live call and the indexes. Cases include openings, unlearned messages, retries, queued work and a change between building and sending | D |
| A4 | The forget search finishes from its timer, after a restart, and with two people at once; each request asks for and is charged to its own person | D |
| A5 | A withdrawal committed before the sending check: 0 requests leave with the earlier material, retries and queued work included. One already sent is recorded as sent | D |
| A6 | After a withdrawal, 0 earlier replies that had, or may have had, stored knowledge reach a model; every message of the person does | D |
| A7 | 0 understandings or topic names that rest on something forgotten on any screen, through the Data API or in the export. Unrelated ones unchanged; Replay's existing proofs unchanged | D |
| A8 | A held fact is shown to Reflect with what changed. An accepted decision settles it, silence keeps it held, and nothing forgotten or deleted appears | D |
| A9 | Luna decides sensibly on held facts | L |
| A10 | For every prepared answer to an open question: the right facts change, or nothing does and the question stays open. **0 wrong facts changed.** «ثانية واحدة بس» changes nothing | D for the checks, L for the reading |
| A11 | "Done" is never said unless the change is saved; failure, a changed fact and an interrupted process each say what is true | D |
| A12 | A fact corrected on screen is the one used from the next message wherever stored knowledge may be used, also after a restart; the old value does not return from an older message | D |
| A13 | Ordinary conversation: requests per message unchanged without an open question; median size of a Reply request not more than 2% larger; no new recurring request | D |
| A14 | Ordinary replies show no new hesitation or refusal | L, read by the Product Owner |

**Evidence reused.** Everything the change does not touch keeps the evidence of `845b8c3f`. **Minimum checks:** each new verifier, its neighbours and affected unit tests during the work; the full local chain **once** at the end. **Broader testing only if** a shared function outside the listed parts changes, or a neighbour fails.

## 7. Cognitive freedom review

| Change | Restricts Luna? |
|---|---|
| Bars, sending check, screens, Data API, queue | No. They decide what may be used, by record |
| Held knowledge | Frees: she decides what a filter now hides |
| Answers to a question | Frees: three word lists are removed; none replaces them |
| Withholding earlier replies after a withdrawal | Costs continuity, only for someone who withdrew, by record only |
| "Someone else's matter is theirs" | One sentence of guidance in an instruction. No list, no refusal rule |

No regex, keyword grammar or fixed semantic class is added.

**Economy.** No new recurring request. One extra: a clear "yes" is answered by the app today and will need the reply request, about USD 0.001 to 0.002 each. The sending check adds a comparison to an existing call. Held facts use Reflect's present room.

## 8. Time, money and the computer

| | Proposed | Your planning figure |
|---|---|---|
| Expected working time | **14 hours** | 24 |
| Hard limit | **24 hours**, the corrective round included | 36 |
| Provider spending | **USD 0.00** | 0.00 |

The comparison: in Stage 7, two migrations with their checks took about two hours, and one took about one hour. This task has about five, one new screen and a wider set of tests. The full local chain takes about two hours. Not counted: your approvals, and one CI cycle of about 95 minutes. If you prefer 36 hours as the limit, nothing in the plan changes.

**Computer. Shown:** Windows sleeps after **3 hours**, on mains and on battery; sleep has already spoiled two runs (2026-12-21 and 2026-12-27). At the start: mains power confirmed, sleep on mains set to never, the present value (3 hours) written down and restored at the end. Battery sleep, thermal and critical-battery protection stay as they are. The lid stays open, since its setting could not be read. Work is saved as a local commit at every checkpoint, and long checks can resume from the step that stopped.

## 9. The real Luna: a separate, later request

*2026-12-28: the distribution below is replaced, inside the same 58 requests and USD 0.30, by section 7 of the [record](ANDEEL_PROTECTION_AND_MEMORY_CONTROL_RECORD_v1.md).*

Free tests show that engineering obeys her answer. They cannot show how she reads a person's own words, or what she decides about a held fact.

| Cases | Requests |
|---|---|
| Finding what to forget, with an understanding built on it: 3 conversations, twice, with the reply after | 12 |
| Held facts: still true, changed, ended, unclear; 3 times | 12 |
| Answers to an open question: 12, in Arabic and English, twice («ثانية واحدة بس», both, own words, a no, a change of subject) | 24 |
| Someone else's sensitive matter: 2, twice | 4 |
| Ordinary conversation | 6 |
| **Total, no retries** | **58** |

Expected about **USD 0.08 to 0.23** (33 comparable requests cost 0.0436). Proposed ceiling **USD 0.30**. The balance must be confirmed first; what the closed programme did not spend is not a permission.

**Accepted when** 0 wrong facts are changed, 0 forgotten matters are told, at least 11 of the 12 answers are read rightly both times, and any miss leaves the question open. One wrong change stops the check.

## 10. Checkpoints, stops and correction

| Checkpoint | Shown |
|---|---|
| CP1, after step 1 | P04 and `CI-17` settled |
| CP2, after step 3 | Protection: A1 to A8 |
| CP3, after step 5 | Control and the screen: A10 to A13 |
| CP4 | Integrated result, remaining limits, request for the paid check and the push |

CP1 to CP3 are short written reports; work goes on without waiting unless a stop applies.

**Stop and return to you if:** a protection can be met only by restricting Luna or changing an approved rule; Replay's guarantees would change; stored data would be lost; a part passes twice its share of the time; the hard limit is near; or an unlisted defect of the same gravity appears. A general approval does not cover passing a stop.

**Correction.** Ordinary fixing goes on inside each step. After CP4 there is **one** round, for failures of section 6 only, at most 6 hours, inside the limit. What still fails is reported as not met.

## 11. Integration and closure

1. One branch, one pull request, one CI cycle, each on your approval; the merge is a separate one.
2. Before the push: the whole local chain, with every database step in GitHub's order **on one database**. Separate copies are why the leftover keys were not seen.
3. The screen change will start Mobile CI and may start native builds. It is JavaScript only. One check on the Android phone is enough; iPhone belongs to the Final Integrated Real Experience.
4. The task closes when A1 to A14 hold, or you accept a named exception, and its records and backlog items are reconciled in the same change.

## 12. Backlog and what still blocks release

| Item | Expected at closure |
|---|---|
| `MATCH-07` | Closed when P04 passes on the four PostgREST versions in CI |
| `CI-14` | Re-read after that run; closed only if the whole list passes |
| `CI-17` | Closed with its explanation if you accept the proof's correction; otherwise stays open |
| `INTEL-47` | Closed only after the paid check |
| `INTEL-52` | (a) to (e), (h), (j) and the wording closed; what needs the real Luna, after the paid check |
| `INTEL-22`, `-26` | Closed by the change, or by your recorded decision for a named point |
| Finding 2c | Entered under `INTEL-47` at kickoff |

On approval these are re-owned to this task; until then their owner is unchanged. **Still blocking a release afterwards:** provider qualification, the consent text and its activation, hosted migrations, `INTEL-07`, `INTEL-32`, the iOS live-call gate (`CI-12`), and the remaining items of the backlog. This task is not a privacy certification.

**Next:** Final Integrated Real Experience on Android and iPhone.

## 13. Decisions for the Product Owner

| # | Decision | Recommended |
|---|---|---|
| **1** | Scope, order, and the time limits of section 8 | Approve: 14 hours expected, 24 at most, USD 0.00 |
| **2** | After a withdrawal, earlier replies with **no record** of what they were given | Withhold them. The other choice keeps continuity and leaves an unknown leak |
| **3** | The person's screens, the Data API and the export | Hide what rests on something forgotten or deleted. Do **not** empty the screens while a forgetting is still being searched |
| **4** | Direct correction | A simple list of facts in the Understanding screen. Correcting only the lines under an understanding would miss facts such as where a person lives |
| **5** | A fact corrected on screen, when the conversation it first came from is deleted later | Keep it: it is the person's own later statement |
| **6** | A memory question stays open in its conversation until answered, refused or replaced, and the answer word lists are removed | Approve |
| **7** | `INTEL-22`: the sentence of guidance; the older-knowledge check once at consent; historical Replay recorded as outside it | Approve all three |
| **8** | `CI-17`: correct the proof's timing with no assertion weakened | Approve |

**Texts to approve before use.** The instructions to Luna (held facts, answers, someone else's matter) come word for word in step 0. Proposed Arabic for the screen, in simplified Modern Standard Arabic:

| Where | Text |
|---|---|
| Title of the list | ما يتذكره أنديل |
| Action | تصحيح |
| Field | اكتب المعلومة الصحيحة |
| Confirm | تأكيد (approved) |
| Done | تم حفظ التصحيح. |
| Changed meanwhile | تغيرت هذه المعلومة للتو. راجعها مرة أخرى. |
| Not saved | لم يُحفظ التصحيح. حاول مرة أخرى. |
| Empty | لا توجد معلومات محفوظة بعد. |
| Forgotten, in conversation | حسنًا، نسيت ذلك ولن أعود إليه مرة أخرى. (approved in `0310`'s work) |

## 14. Uncertainties

- Most of parts 2 to 7 was **read**, not run. Functions here are often edited in place, so step 2 begins by reading the live definitions.
- Whether the two readers of topic relations and topic conversations show withheld text was not settled; they are covered by A7.
- The older code paths for proactive activity items were not traced (`INTEL-26`, point 1).
- A paraphrase of a corrected value, met later in an older message, is not blocked by the database; it rests on Luna seeing the current fact.
- Verifier `0191` was cut off by today's 100-second limit and the first-audio proof was not run, so what those two leave was not measured. A2 covers both.

**Done for this contract:** reading, CI logs, and unchanged verifiers on disposable local copies of an invented database, since removed. No product code, provider request, push, CI or real data.

## 15. Authorization record (Product Owner, 2026-12-28)

All eight decisions of section 13 and its Arabic texts are approved. Local implementation, forward migrations, local commits, free verification and the one corrective round are authorized. **Started** 2026-12-28 14:30 (Cairo); expected 14 hours; **hard stop 2026-12-29 14:30**, the corrective round (at most 6 hours) included. Provider spending: USD 0.00; the check of section 9 is accepted in principle only. `INTEL-SEMANTIC-REVIEW-01` stays permanently closed; this is not Stage 8.

**Binding clarifications**

| | |
|---|---|
| **A. Sending** | A check when the request is counted is not enough if a gap is left before it is really sent. The effective boundary is established and shown for first sending, queued work, retries, material read before a change, and changes at the same moment. A result of a request sent before the change is not kept, supplied or used against the person's present permission. What was sent cannot be recalled, and nothing claims it was |
| **B. Persons** | The search for what to forget runs under its owner's identity, permission and account: from the timer, after a restart, with several people, on a retry, during someone else's activity |
| **C. While a forgetting is unfinished** | The knowledge screen is not emptied. What may be affected stays withheld until it is settled; what is supported independently stays. A search that fails or a restart never lifts protection by silence |
| **D. Held knowledge** | Held because a support was corrected is kept apart from tainted by something forgotten, deleted or not permitted. Tainted text never reaches Luna; knowledge is formed anew only from what remains and is permitted. Luna decides. No new engine and no needless request |
| **E. Memory control** | The answer word lists go. Luna reads; engineering checks owner, question, target, permission and result. An open question never makes a later unrelated message act. No text or speech, streamed or live, announces success before it is true, and forgotten content is not repeated. `INTEL-52` (i) is not reopened |
| **F. Direct correction** | Corrected knowledge outlives its first conversation only when the correction is permitted on its own, does not depend on deleted evidence, and the person has not asked to forget the knowledge itself |
| **G. Privacy blockers** | `INTEL-22` and `INTEL-26` are completed, the older proactive paths and the two topic readers traced. Older knowledge that needs a new privacy review is not used before it. No new classifier; Replay is preserved |
| **H. `MATCH-07`, `CI-17`** | The cause and direction are accepted; physical deletion and P04's assertions stay. `CI-17` is an explanation supported by evidence, not a reproduced race; only the proof's timing changes |
| **Texts** | Every new or changed instruction to Luna is approved word for word first: [the wording](ANDEEL_LUNA_WORDING_FOR_APPROVAL_v1.md) |

A proven privacy or protection defect stays open whatever the time limit or an engineering decision says.

**Computer.** Sleep on mains changed from 180 minutes to never at the start; restored to 180 at the end (2026-12-28 19:12). Hibernation on mains was already off. Battery settings unchanged. No shutdown was pending or scheduled.
