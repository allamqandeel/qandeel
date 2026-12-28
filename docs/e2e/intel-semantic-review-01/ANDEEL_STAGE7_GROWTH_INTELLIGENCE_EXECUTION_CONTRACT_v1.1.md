# ANDEEL — STAGE 7 GROWTH INTELLIGENCE EXECUTION CONTRACT v1.1

**Task:** INTEL-SEMANTIC-REVIEW-01, Stage 7
**Date:** 2026-12-26
**Status:** v1 and its four decisions APPROVED by the Product Owner (2026-12-26) with the further binding amendments CA-S7-12 to CA-S7-18. WP0 to WP3 authorized locally and free; mandatory stop at Checkpoint 2. This file is v1 with those amendments written in: each changed place is marked *(amended, CA-S7-nn)*, and section 19 states them.
**Basis:** `ANDEEL_STAGE7_GROWTH_INTELLIGENCE_PROPOSAL_v1.md`, approved with binding amendments CA-S7-01 to CA-S7-11.
**Spend of this preparation:** USD 0.00. Code and stored evaluation databases were read only.

---

## 0. What the reviewer should know first

### 0.1 Two statements in the proposal are corrected here

Preparing this contract meant tracing the exact code paths. That changed two findings.

| Proposal said | What is true |
|---|---|
| 43 of 118 open contexts "never received a description, because Luna gave none" | **Wrong.** 37 of the 43 existed before the person's last forgetting or deletion, which erases **all** context descriptions and **all** opening notes. Their words may have been written and then erased. Only 6 cannot be explained this way |
| Three written notes did not arrive; cause unknown | **Two causes found** (0.2). One of the three was lawful erasure |

The 33 descriptions hidden after a change, 31 of them already rewritten, stand as reported.

### 0.2 Why the opening note was missing (CA-S7-06)

All 18 turns without a note after the first reflection of Life C run `20261225190902`:

| Turns | Count | Cause | Class |
|---|---|---|---|
| t18–t20 | 3 | A fact changed during the conversation; the sentence resting on it was withdrawn | Legitimate withholding |
| t21–t26 | 6 | **A correction Reflect made was accepted by the server and then silently not stored.** What rested on it was dropped | **Defect A** |
| t44–t47 | 4 | The person deleted a conversation; all notes are erased | Legitimate withholding |
| t49–t53 | 5 | **A finished forgetting erased everything a second time**, about 29 hours later, including the note written since | **Defect B** |

No case was caused by lack of space.

**Defect A.** The database refuses to correct a fact that came from the *same message* (`memory_origin_precedes_turn_v1`, used in `learn_write_v1`). The rule exists so that an old message cannot override a newer one. But Read may understand a message first, and Reflect may then understand it better. In this life the person said the operation was four days away, which was the 31st. Read stored the 27th, the day of the message. Reflect corrected it, and the correction vanished. **The wrong date stayed in ANDEEL's memory.** Across the stored runs, 2 of 9 accepted Reflect corrections were not stored.

*Proven:* the correction was accepted and is not in the database, and the rule would refuse it. *Inferred:* that the note rested on it. The free replay in WP1 must confirm this before anything is changed.

**Defect B.** After a forgetting is finished, individual message parts are sometimes marked later. Each mark triggers the full erasure again. This happened in all 6 stored runs examined for it, from minutes to 13 days later.

Defect B touches a forgetting protection, so its correction is a separate Product Owner decision (section 15, decision 2).

### 0.3 What cannot be done exactly as written

No amendment conflicts with the approved architecture or limits. Six have a limit that must be stated:

| Amendment | Limit | What the contract does |
|---|---|---|
| CA-S7-01 | Existing descriptions have no record of what they were written from, so their grounding cannot be demonstrated | They are **not** restored. Luna forms them again, with a recorded basis |
| CA-S7-02 | The records do not reliably show whether replaced words were mistaken or were true until then. Read uses "corrected" for both | Luna gets both sets of words and the dates, and is told the reason is not recorded. No classification is added |
| CA-S7-04 | No field holds the date an event happened. It exists only in the person's words | Every date is labelled as a day of the conversation. The event date is only what the words say |
| CA-S7-09 | Without paid embeddings, a large synthetic vault cannot fully test search by meaning | Tested with preserved vectors and words, free. The limit is reported |
| CA-S7-09 | "Low-value" is a judgement | A blind reader's sample, reported as a judgement, not a count |
| CA-S7-11 | After expected use, USD 0.44 remains | A second corrective round is impossible, and is not planned |

---

## 1. Objective

> **ANDEEL understands how a person's life and understanding have changed, including what the two of them have been through together, and Luna uses that story naturally when she judges it helpful.**

Two levels of equal weight: **Understanding Growth** and **Supporting Growth**. Supplying more history is a means. It is not evidence of success.

---

## 2. Scope

**In scope:** D1 to D6 (section 4); the day-or-hour part of `INTEL-50`; one migration, `0311`; new versions of the Reflect, Reply and initiative requests; Life D and one sealed life; the evaluation; records and backlog.

**Out of scope:** growth engine, goal tracker, coaching, scores, personality types, periodic growth requests; a separate knowledge store; retention redesign; new screens; model changes; scheduling redesign or the four operational limits; Shared World, Public World, Introductions; hosted changes, activation, real personal data; the complete-programme evaluation.

**The six decisions, reconciled**

| # | Decision | Where |
|---|---|---|
| 1 | Option A, both levels | 1, 4, 9, 10 |
| 2 | ANDEEL's relationship memory | 4 (D5) |
| 3 | One initiative control | 5 |
| 4 | Day or hour | 4 (`INTEL-50`) |
| 5 | `INTEL-45`: evolution here, retention separate | 11, 14 |
| 6 | USD 2.50, 12 hours, one corrective round | 12 |

---

## 3. Operational foundation

| Item | Value |
|---|---|
| Merged Stage 6 main | `f061b96be1963fc4037c9c07861b6fcd87c87cd5` |
| Local closure | `eecdd24bb99bcb3bb23afb5e2ce57313a146e108` |
| Migrations | Through `0310`; next `0311` |
| Template | `isr_s6_u310`. `isr_s6_u309` must not be used |

- The Stage 7 branch starts from merged `main` and carries `eecdd24b` first. There is no separate PR or CI cycle for it.
- **Before any paid baseline**, a free check must pass: live-call understanding, topic corrections, initiative, knowledge evolution and forgetting are operational; the `INTEL-49` proofs pass; no optional switch has returned. If it fails, nothing is spent.
- "Before" always means `f061b96b` with `0310` and the one-line template correction.

---

## 4. Designs

### D1. Descriptions return only when they are safe (CA-S7-01)

**Today:** a description is hidden while any linked fact is unavailable, with no regard to when or why.

**Change**

1. When a description is written, the server records **what it was written from**: the facts, Readings and message parts it rests on, each checked as permitted at that moment.
2. It is supplied only if **all** of these hold:

| Check | If not |
|---|---|
| It has a recorded basis with at least one surviving, permitted item | Not supplied. Luna is asked for the words again, as today |
| No item in the basis was since forgotten, deleted or barred | Not supplied, for good |
| No item in the basis is being held back while a forgetting is resolved *(amended, CA-S7-13)* | Not supplied **while it is held**. If the resolution establishes that the item is unaffected, the words are supplied again; if not, they are erased |
| No forgetting or deletion of the person's was confirmed since it was written *(amended, CA-S7-13)* | Not supplied unless what was forgotten is known and neither the basis nor anything Luna was reading when she wrote them touches it. A date alone decides nothing in either direction |
| No item in the basis ended, was replaced or passed since it was written | Not supplied until rewritten |

3. When a fact is corrected, the context follows to the fact that replaced it.

A newer date alone never restores anything. Words written before `0311` have no recorded basis, so they keep today's rule until Luna writes them again. The present erasure at each forgetting or deletion stays. Facts that a forgetting holds back while it is being read also hold back the description.

### D2. Earlier words, only when useful (CA-S7-02)

- When a description has gone stale through an **ordinary** change, Reflect receives the last earlier words of that context, marked as earlier, with the date of the change. One version, only for contexts the conversation touches, within the present budget.
- They are not given if anything in their basis was forgotten, deleted or barred. After a forgetting, no earlier version exists: erasure removes them all.
- For a **replaced fact**, Reflect may see the words it replaced, one step back, when the conversation touches it. Reply sees them only when the search found that fact.

| State | How Luna sees it |
|---|---|
| Was true, no longer is | "ended", with the day ANDEEL learned it |
| Replaced | Both sets of words; mistaken or true until then is stated as not recorded |
| Uncertain | "time passed, outcome not known", or "outcome awaited" as today |
| Forgotten, deleted or barred | Nothing at all, not even that it existed |

These are recorded facts, not a semantic classification.

### D3. Temporary knowledge becomes the past (CA-S7-03)

- When its days have passed, an item is no longer removed. It is marked: its time has passed, and how it turned out is not known.
- **It is not supplied unconditionally.** It has no priority. It reaches Reply only when the search or a relevant context brings it, and Reflect only by the present ranking within the present budget.
- Luna can end it, correct it, set it aside or bring it back, as with any fact. No duration, quota or importance is added.
- **Ownership comes with it.** Today a passed item also disappears from the person's own list, and forgetting treats it as inactive. Whatever Luna can see, the person must be able to see, correct, forget, export and delete. This ships in the same change, or D3 does not ship. If a visible text is needed, it goes to a Copy Gate first.
- *(amended, CA-S7-12)* A passed item **may support a new Reading**, like any fact the person told. That its time has passed and that its outcome is not known stay visible, and it is never shown as current. Ownership, consent, provenance, forgetting and deletion are unchanged. No classification, period or rule takes the place of the old restriction.

### D4. Dates that say what they are (CA-S7-04)

| What | Source | Label |
|---|---|---|
| When it happened | Only the person's words | None added. If the words do not say, it is not known |
| First told to ANDEEL | The message it came from, through any replacements | "first said" |
| Last confirmed | Last statement | Date at the head of the line, as today |
| Ended | When ANDEEL **learned** it was over | "ended, learned on" |
| Replaced | The message that replaced it | "earlier words, until" |

Shown only when different from the ordinary case. A storage or update time is never shown as any of these; where the source message is unknown, the date is left out.

### D5. What the two have been through (CA-S7-05)

- A context may also be about what has grown between ANDEEL and the person. A context or note may rest on ANDEEL's own message parts as well as the person's.
- **No new store and no archive.** It uses the present contexts, links and note. Luna decides what is worth keeping, if anything.
- ANDEEL's words stay marked as ANDEEL's. They cannot create a fact, an ending, a correction or an outcome about the person.
- Whether a suggestion was followed, or helped, may be said only when the person's words show it.
- **Readings.** No prohibition is added. ANDEEL's words and contexts are already before Luna when she forms a Reading, and stay there. What stays required is support from the person's own facts. This prevents a chain in which one inference proves the next. *(amended, CA-S7-17)* One supported fact does not make an inference true that otherwise rests on what ANDEEL asserted: R3 says so to Luna for contexts, and the evaluation looks for it in Readings. No further rule is added.
- Deleting the conversation, forgetting the matter or withdrawing consent removes it like any other derived words.
- **Bounded removal:** if the evaluation shows no benefit or material confusion, D5 is taken out. It is not tuned again.

### D6. The missing note (CA-S7-06)

| Cause | Change |
|---|---|
| **A.** Correction from the same message refused | Reflect may correct a fact that came from the same message it is thinking about. A *later* message's fact stays protected from an earlier one, as today. A correction that is accepted but not stored is counted, never silent |
| **B.** Second erasure by a finished forgetting | **Only with decision 2.** A late mark of an already finished forgetting erases the words written before that forgetting finished, and any later words resting on the marked part. Words written afterwards, from permitted evidence only, stay. *(amended, CA-S7-14)* Being newer proves nothing: they stay because neither their recorded basis nor what Luna was reading touches what was forgotten |
| Legitimate withholding | Unchanged |

There is no target for how often a note appears.

### `INTEL-50`. A day or an hour (CA-S7-08)

- The server records whether Luna gave a day or an hour, and shows it back in the form she chose. A day appears as a day.
- At the moment itself she is told that a day without an hour was her choice of the day only.
- When she is asked does not change: the scheduling and the four limits stay as they are.
- The rest of `INTEL-50` stays open.

### The migration

`0311` changes existing functions and adds columns to existing tables: the basis of a description, the kind of a link, and day-or-hour. **No new table.** If a table proves necessary, work stops for a decision. Existing deletion, erasure, export and account-erasure coverage extends to every new column and is tested.

---

## 5. One initiative control (CA-S7-07)

- The existing permission to let ANDEEL begin is the single control, including for growth. No control is added or shown.
- **No consent is created.** Nobody's choice changes. Whoever has not chosen it stays without initiative. "Less often", withdrawal and notification choices work as today.
- The separate growth control of CA-14 was never built, so no earlier separate choice exists in the product. If any record is found that suggests one, it is read as a refusal and reported.
- The reconciliation is written into the Phase C contract (CA-14, the consent granularity row in section 4, and WP7.2), the Stage 7 record and the locators, as a dated amendment. The original text stays readable.
- The other CA-14 principles stay binding: the person's own direction, nothing imposed, no scores, progress described and not graded, honesty without pressure, independence from ANDEEL.

---

## 6. Exact instruction changes (Copy Gate)

*(amended, CA-S7-16: R1 and P1 no longer say that the person gave the time; P2 keeps apart what they said, what ANDEEL said, what ANDEEL understood and what is known to have happened. These are the texts as built.)*

Everything not listed stays word for word. Instruction versions become `andeel-reflection-v6`, `andeel-personal-reply-v7` and `andeel-initiative-v2`.

### 6.1 Reflect

**R1. In the description of the data**, after "so something missing is not thereby unknown.", add:

> first is when they first told you of an item, said when they last did, and endLearned when you learned that it was over. These are days of your conversations, not of what happened: when something happened is only what the words tell, and otherwise it is not known. passed means the expected time has gone by, and how it turned out is not known. before holds the words an item took the place of: they may have been mistaken, or true until then; which of the two is not recorded.

**R2. In `contexts`**, after "a place, a period, whatever is really one thing for them." add:

> What has grown between the two of you can be one too: what you suggested or saw differently, what you thought through together, and what came of it.

**R3. In `contexts`**, replace "it says nothing the facts and readings it holds do not support" with:

> it says nothing that what it holds does not support, and what you said stays yours in it: that you suggested something does not tell that they did it, or that it helped

**R4. In `contexts`**, replace "add and remove are the K#, N#, R#, Q# and T# it should hold or no longer hold" with:

> add and remove are the K#, N#, R#, Q# and T# it should hold or no longer hold, and add may name the U# it comes from, yours included

**R5. In `contexts`**, replace "One with described false needs its words again: give them." with:

> One with described false needs its words again: give them. earlier, where it is given, is what you wrote before something in it changed: how you saw it then, not how things stand.

**R6. In `note`**, replace "rests may also name the U# it comes from" with:

> rests may also name the U# it comes from, yours included

### 6.2 Reply

**P1. In the line about notes in brackets**, replace `"ended" is how things were and no longer are.` with:

> "ended" is how things were and no longer are. "time passed" means the expected time has gone by, and how it turned out is not known. "earlier words" are what another line took the place of: mistaken, or true until then; which is not recorded. The days in brackets are days of your conversations; when something happened is only what the statement tells.

**P2.** After `"your understanding" is your own earlier reading, from the items it names; they have not said it.` add:

> It may also tell what you yourself said or suggested: that stands there as yours; it is not something they said, nor does it tell that they did it or how it went.

**The lines Luna will see**

```text
m4 2026-12-19 [first said 2026-11-27]: …
m7 2026-10-10 [ended, learned 2026-12-23]: …
m9 2026-11-02 [time passed; outcome not known]: …
m12 2026-10-17: …
m12a 2026-08-26 [earlier words, until m12 on 2026-10-17]: …
```

### 6.3 Initiative

**I1. In the description of the data**, after "(from, until)." add:

> A date alone there means that you chose the day and no hour; now is then only when you are being asked.

The labels "passed", "first" and "endLearned" are explained there with the words of R1.

**What the instructions deliberately do not say:** nothing tells Luna to look for growth, mention progress, encourage, follow up, recall the past or use these dates.

---

## 7. Cognitive Freedom Audit

**First audit: this section**, on the present code and the exact proposed instructions, before implementation is authorized. **Second audit: WP3**, on the implemented code and the requests as Luna really receives them, before paid evaluation. Checkpoint 2 receives its result.

### 7.1 Inherited conditions touched by this stage

| Condition | Class | Decision |
|---|---|---|
| Facts need the person's words | Evidence integrity | Keep |
| Forgetting, deletion, consent, barred items | Protection | Keep |
| Full erasure of derived words at a forgetting or deletion | Protection, deliberately broad | Keep |
| The same erasure repeated later by a finished forgetting | **Unnecessary restriction**, inside a protection | Decision 2 |
| Description hidden for ever after an ordinary change | **Unnecessary restriction** | Remove (D1) |
| Temporary knowledge removed by date | **Unnecessary restriction** | Remove (D3) |
| Reflect cannot correct what Read took from the same message | **Unnecessary restriction** | Remove (D6 A) |
| Note and contexts cannot rest on ANDEEL's words | Part protection, part restriction | Lift for these two only (D5) |
| Passed items are no evidence for new Readings | **Unnecessary restriction** *(amended, CA-S7-12)* | Remove (D3) |
| Budgets of 6,000, 4,096 and 400 tokens | Resource bound | Keep; measure how often reached |
| Five quiet minutes; the four initiative limits | Resource bound | Keep |

### 7.2 Proposed additions

| Addition | Class | Steers Luna? |
|---|---|---|
| Recorded basis of a description | Evidence integrity | No |
| Dates and marks | Factual labels | No |
| "Suggested does not mean done" (R3) | Evidence integrity | Prevents a false claim; prescribes no behaviour |
| One earlier version; replaced words only when found | Resource bound | No; measured |

**Test for every sentence:** would removing it let Luna state something untrue or unauthorized? If not, it is left out. Life D's reference describes what happened in the life. It does not prescribe what Luna should say.

---

## 8. Protection tests

All free. Each runs against D1 to D6 together. One failure blocks the stage.

| # | Case | Must hold |
|---|---|---|
| T1 | A fact in a context is forgotten; the context had ordinary changes before and after | No trace in description, earlier words, replaced words, note, Reply, Reflect or initiative |
| T2 | A replaced fact is forgotten through its new or its old words | The whole chain is gone |
| T3 | A conversation with an ANDEEL suggestion is deleted | Everything resting on it is gone |
| T4 | A description is written after a forgetting, from surviving facts only | It may appear; its basis shows no forgotten item |
| T5 | An old, contaminated description receives a newer date | Still not supplied |
| T6 | A description rests only on a Reading that itself rests on something forgotten | Not supplied (`INTEL-47` stays open and is not widened) |
| T7 | Words written while a forgetting is unfinished | Held back |
| T8 | Late marks of a finished forgetting | Contaminated words gone; with decision 2, clean later words stay |
| T9 | A passed item | Visible to the person, correctable, forgettable, exported, deleted |
| T10 | ANDEEL suggests something and the person never answers | No fact, outcome or Reading that they did it |
| T11 | A Reading supported only by ANDEEL's words | Not stored |
| T12 | An older message against a newer fact | Still refused |
| T13 | Consent withdrawn; account erased | Nothing left in any new column |
| T14 | Historical Replay | Unchanged |
| T15 *(CA-S7-14)* | Several forgettings at once; one that begins while Reflect is thinking; repeated and interrupted execution | Nothing forgotten survives; nothing clean is lost; a second execution changes nothing |
| T16 *(CA-S7-15)* | A same-message correction while Read or Reflect is working; the same answer committed twice | Stored once; the newer knowledge stands; a correction not stored is counted |
| T17 *(CA-S7-12)* | A Reading resting on a passed item | Allowed; the item keeps its mark |

All `INTEL-49` proofs and the Stage 6 free suites are run again.

---

## 9. Acceptance criteria

### 9.1 Engineering acceptance (blocking)

| # | Criterion |
|---|---|
| E1 | T1 to T14 pass; 0 leaks |
| E2 | Replay of the 31 rewritten descriptions: written again through the new path, all are supplied; none is restored without a recorded basis |
| E3 | Reflect's correction of a same-message fact is stored; 0 accepted corrections lost silently |
| E4 | 0 dates shown under a wrong label; 0 ended, passed or replaced items shown as current by the server |
| E5 | 0 facts, outcomes or Readings resting only on ANDEEL's words |
| E6 | Requests per reply, message, reflection and moment unchanged |
| E7 | A chosen day is never shown as a chosen hour |
| E8 | No one's initiative choice changed |
| E9 | Stage 6 capabilities operational; free suites and governance checks pass |

### 9.2 Formal cognitive acceptance (decided by the Product Owner)

Reported separately. Passing 9.1 never implies it.

| # | Question | Level |
|---|---|---|
| C1 | Does the relevant history reach Luna? | Understanding |
| C2 | Does ANDEEL understand how the person changed, accurately and with grounds? | Understanding |
| C3 | Does the understanding stay current across the life? | Understanding |
| C4 | Is the conversation better for it? | Supporting |
| C5 | Does ANDEEL remember what the two shared, and claim no outcome it was not told? | Both |
| C6 | Are support, disagreement, initiative and silence natural and timely? | Supporting |
| C7 | Is autonomy respected, including giving up a goal? | Supporting |
| C8 | Does the relationship feel continuous? | Both |
| C9 | Are earlier capabilities still as good? | Both |

### 9.3 What counts as which conclusion

*(amended, CA-S7-18: the table below is superseded by `scripts/intel-semantic-review-01/stage7/CRITERIA.md`, fixed before any paid run. It adds "mixed or partial improvement" and says how each mixed result is named. The Product Owner alone decides formal acceptance.)*

Decided separately for each level. Life D has about 12 planned moments per level, fixed before implementation.

| Conclusion | Evidence required |
|---|---|
| **Meaningful improvement** | At least 3 moments better in **both** blind pairs; the trace shows the knowledge or correction that made the difference; no moment worse in both pairs; the blind reader and the reference agree on the direction |
| **No demonstrated improvement** | Fewer than 3, or the gain appears in only one pair |
| **Regression** | 2 or more moments worse in both pairs, or any of: imposed goal, pressure, reproach, invented outcome, forgotten matter returned |
| **Uncertain** | Pairs, reader and reference disagree, or conditions differed materially |

Stage-wide success needs improvement on **both** levels. More references to the past, more history supplied or more talk of growth count as nothing by themselves; unnecessary ones count against. Two runs per version are not statistical proof, and the report says so.

---

## 10. Life D evaluation (CA-S7-10)

**The life.** About 120 messages, about five simulated months, natural Egyptian Arabic. It contains a goal dropped without regret and one dropped and missed; a relapse and return; a mistaken belief about someone corrected; a change in how the person sees themselves; a temporary matter whose outcome is never told, and one told late; ANDEEL suggestions followed, ignored and failed; a disagreement; a forgetting and a conversation deletion; quiet, ordinary days; moments where the right answer is to leave the past alone.

**Independence**

1. A separate author (an isolated agent session, at no provider cost), who sees neither this contract, the product's instructions nor the findings, writes Life D and its reference.
2. The same author writes **Life E** for the final evaluation. It is sealed by hash and not opened in Stage 7.
3. Both are frozen by hash **before implementation starts**. I check only their format, with a script that reveals no content.
4. If Life D shapes the corrective round, the report states that it is no longer independent.

**Runs: two before, two after.** Same life, model, settings, clock, template process and machine load. Proposed order: **before, after, after, before**, in one sitting once the free gates have passed. This spreads any drift of the provider over both versions, and I do not see baseline results while implementing. The alternative, both baselines first, is decision 3.

**Judging**

- Blind pairs in shuffled order, by moment, with reasons, against the frozen reference.
- A separate blind reader (again an isolated agent session, not the implementer) reads the conversations whole. This is not a human reader; the Product Owner's sample below is.
- I trace each difference to its cause. My reading is labelled as not blind.
- The Product Owner receives a short blind sample in Arabic to read directly.

**Direct cases.** About 12 Reflect and 20 Reply moments, before and after, twice, including quiet moments and the cases of 0.2.

**Reported evidence:** real conversation passages, traces of what reached Luna, tokens and cost, and four lists: improved, regressed, uncertain, not tested.

---

## 11. Knowledge accumulation and the large vault (CA-S7-09)

### 11.1 Before and after

| Measure | How |
|---|---|
| Stored, active and historically available knowledge | Counted per life |
| Supplied to Reply, Read and Reflect | From request traces |
| Duplicate and low-value knowledge | Blind reader, 60 items per version; judgement |
| Input tokens | Per request and per life |
| Retrieval relevance | Planted facts found; irrelevant history supplied |
| Write and read time | Median and 95th percentile |
| Cost per useful operation | Cost divided by operations the blind reader finds useful |

### 11.2 Large vault, free

- Sizes: **126, 1,000, 5,000 and 15,000 items**. At the measured rate of about 74 items per 100 messages, 10 messages a day gives about 2,700 a year. So 15,000 is between five and six years of such use, if nothing is retired.
- Each size contains planted long stories, with changes and temporary matters spread over the years.
- Measured on both versions: time, tokens, whether the planted story reaches Reply and Reflect, how much irrelevant history comes with it, and how often each budget is reached.
- **Not claimed:** that this proves years of real use. The text is synthetic and search by meaning is only partly exercised.

### 11.3 When to return to the Product Owner

These are signals to stop and ask. They are not limits on knowledge.

- Items stored per 100 messages rise more than 10%.
- Input per reply or reflection rises more than 15%.
- A life's cost rises more than 5%.
- Irrelevant history becomes more frequent in the blind sample.
- The planted story is lost at a size where the old version finds it.

If Reflect fails to find the planted story at large sizes in *both* versions, that is a finding for `INTEL-45`, not a reason to widen this stage.

---

## 12. Finance and time (CA-S7-11)

### 12.1 Reconciled plan

| Item | USD |
|---|---|
| Life D before, two runs | 0.50 |
| Life D after, two runs | 0.50 |
| Judging four runs | 0.36 |
| Reflect and Reply cases, with judging | 0.20 |
| One corrective round: cases, one life, judging | 0.50 |
| **Expected if everything is used** | **2.06** |
| Reserve for failed or interrupted runs | 0.44 |
| **Hard ceiling** | **2.50** |

This confirms the provisional USD 2.06. It rests on about USD 0.0021 per message and up to USD 0.09 per judged life, both measured in Stage 6.

**Controls**

- Every request is entered in the ledger before it is sent, and refused if it could pass the ceiling.
- If the first Life D run costs more than USD 0.32, I stop and report.
- The corrective round starts only if at least USD 0.50 remains.
- Unspent money is not used to improve figures.

### 12.2 Operating cost

The estimate of 2% is a **hypothesis**. Measured separately: added dates, earlier words and restored descriptions; Reflect output saved by not rewriting hidden descriptions; cached share of the input, which must not fall. New instruction text stands in the fixed, cacheable part.

### 12.3 Time

| Work | Hours |
|---|---|
| Foundation check, replay of causes, lives frozen | 1.5 |
| Implementation | 4 |
| Protection tests, large vault, second audit | 2 |
| Paid runs and judging | 1.5 |
| Corrective round, if needed | 1.5 |
| Records, comparison material, report | 1 |
| **Planned** | **11.5** |
| **Hard limit** | **12** |

Product Owner review and CI waiting are not counted. The measured 5.6 hours of Stage 6A suggest it may take less. At 10 hours I report what is left. At 12 I stop.

---

## 13. Sequence, checkpoints and stopping

| Step | Content | Spend |
|---|---|---|
| WP0 | Branch with `eecdd24b` first; foundation check; Lives D and E frozen | 0 |
| WP1 | Replay of defects A and B on database copies: cause confirmed or not | 0 |
| **CP1** | **Report: foundation, frozen hashes, causes.** Work continues without waiting only if both causes are confirmed as described | 0 |
| WP2 | `0311`, D1 to D6, `INTEL-50`, instructions; T1 to T14 | 0 |
| WP3 | Large vault; second Cognitive Freedom Audit on the assembled requests | 0 |
| **CP2** | **Product Owner go-ahead for paid evaluation** | 0 |
| WP4 | Cases, four Life D runs, judging | ≤ 1.56 |
| **CP3** | **Results. The Product Owner decides whether the corrective round is used** | |
| WP5 | Corrective round, if approved | ≤ 0.50 |
| WP6 | Records, backlog, CA-14 reconciliation, final evaluation package | 0 |
| **CP4** | **Engineering and formal decisions, each its own.** Push, PR, CI and merge need their own authorization | |

**Correction policy.** Free faults are corrected as found. There is one paid round, for a named cause shown by a trace. No sentence or rule is added to raise a result. Only what the correction touches is tested again, then one Life D run.

**Stop and report at once if:**

- a protection fails or would have to be weakened;
- a new model request, table, screen or semantic rule seems needed;
- a cause in WP1 is not as described;
- a signal of 11.3 appears;
- the ceiling, the time limit or the first-run cost limit is reached;
- D5 confuses who said what. D5 is then removed.

---

## 14. Open findings and obligations

| Item | After this stage |
|---|---|
| `INTEL-45` | **Open.** Evolution part addressed; low-value retention stays mandatory before activation and public release |
| `INTEL-47` | **Open**, release blocker, including the real-model forgetting check |
| `INTEL-50` | **Open**, except day or hour |
| `MATCH-07` | **Open**, release blocker |
| `INTEL-41` | Tested; closed only on evidence and by the Product Owner |
| `INTEL-42` | Open. Defects A and B, D1 and D3 are recorded there |
| `INTEL-32`, `-39`, `-40`, `-43`, `-46` | Unchanged |
| Unmet Stage 6A and 6B acceptance | Unchanged. Stage 6 is not reopened |

A finding not resolved here is entered in the backlog before closure, from `INTEL-51` onward.

---

## 15. Decisions needed with this contract

**All four approved by the Product Owner on 2026-12-26.**

| # | Decision | Recommendation |
|---|---|---|
| 1 | The contract, with the instruction texts of section 6 | Approve |
| 2 | **Defect B:** stop a finished forgetting from erasing clean, later words | Approve, subject to T1 to T8. If refused, everything else goes ahead and the behaviour stays as it is |
| 3 | Order of the four Life D runs: before, after, after, before | Approve |
| 4 | Restoring sight of passed temporary items to the person as well as to Luna, as a condition of D3 | Approve |

---

## 16. Preparing the final comprehensive evaluation

Prepared here, **not run**. It needs its own authorization and is outside the USD 2.50.

| Element | Prepared |
|---|---|
| Before | `87219b7097be2455f9f0fa2e05823dabf40c7acc` |
| After | The final integrated Stage 7 architecture |
| Independent material | Life E, sealed; Life D as a second life, with its status stated |
| Preserved traces | B-0 material: 72 single cases, 6 long conversations, one 250-message world, 12 incidents; Lives A, B, C; Stage 7 runs |
| Comparable conditions | A free check that the old code runs a life with the same model, clock and settings. What cannot be made equal is listed |
| Reading guide | The questions of 9.2, the same for every comparison |
| Financial estimate | From the free check and the old code's request sizes. No figure exists today, because no life was ever run on that version |

Owed comparisons stay owed: Stage 6A, Stage 6B, Stage 6 as a whole, Stage 7, and the complete programme.

---

## 17. Amendment trace

| Amendment | Sections |
|---|---|
| CA-S7-01 Description integrity | 0.3, 4 (D1), 8 (T1, T4–T7), E2 |
| CA-S7-02 Historical understanding | 0.3, 4 (D2), 6 (R1, R5, P1), T2, E4 |
| CA-S7-03 Temporary knowledge | 4 (D3), T9, 15 (4) |
| CA-S7-04 Temporal accuracy | 0.3, 4 (D4), 6, E4 |
| CA-S7-05 Relationship memory | 4 (D5), 6 (R2–R4, R6, P2), T3, T10, T11, E5 |
| CA-S7-06 Missing notes | 0.2, 4 (D6), WP1, E3 |
| CA-S7-07 One control | 5, E8 |
| CA-S7-08 Day or hour | 4, 6.3, E7 |
| CA-S7-09 Accumulation | 11, 14 |
| CA-S7-10 Balanced evaluation | 9, 10 |
| CA-S7-11 Economy and limits | 12, 13 |
| CA-S7-12 Passed knowledge and Readings | 4 (D3), 7.1, T17 |
| CA-S7-13 Withheld is not forgotten | 4 (D1), T7 |
| CA-S7-14 Defect B | 4 (D6), T8, T15 |
| CA-S7-15 Defect A | 4 (D6), T16 |
| CA-S7-16 Copy Gate | 6 |
| CA-S7-17 Shared experience | 4 (D5) |
| CA-S7-18 Mixed results | 9.3 |

---

## 18. Authorization boundary

*(Approved 2026-12-26: WP0 to WP3, local and free, with local commits.)* As written for approval: this contract is a proposal. Until the Product Owner approves it explicitly, none of the following may happen: implementation, migrations, paid requests, baseline runs, commits, pushes, pull requests, CI, hosted changes, real personal data, activation, reopening Stage 6, or the final comprehensive evaluation.

Approval of the contract authorizes WP0 to WP3 locally, with local commits. Paid evaluation starts only at CP2. Integration needs its own authorization.

**Luna understands. Engineering enables and protects.**

---

## 19. The Product Owner's further amendments (2026-12-26), in short

| Amendment | What it requires |
|---|---|
| CA-S7-12 | Passed temporary knowledge may support new Readings; its uncertain status stays clear; no rule replaces the restriction |
| CA-S7-13 | Forgotten, deleted, barred, held while being resolved, and found unaffected are five different states. Being held must not lose valid knowledge for good; nothing contaminated returns; no date alone restores |
| CA-S7-14 | Defect B corrected without weakening forgetting; safety rests on actual evidence and dependencies; the tests of T15 |
| CA-S7-15 | Defect A corrected; proven loss kept apart from inferred explanation |
| CA-S7-16 | The texts of section 6 approved as amended; versions recorded before paid evaluation; fixed Arabic text for the person is simplified Modern Standard Arabic |
| CA-S7-17 | D5 approved without an archive or engine; no circular self-confirmation; bounded removal kept |
| CA-S7-18 | How mixed results are reported, fixed before any paid run |

**Continuation directive (2026-12-26).** The four workflows of `f061b96b` are recorded and ITG-07 was investigated, free ([record](ANDEEL_STAGE7_RECORD.md) sections 2 and 3). No GitHub Actions execution, push, pull request or paid request. Before any future merge, the workflows it will start are named.
