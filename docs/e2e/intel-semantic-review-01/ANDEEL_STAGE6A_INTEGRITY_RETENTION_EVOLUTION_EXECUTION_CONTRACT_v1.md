# ANDEEL — Stage 06A — Intelligence Integrity, Knowledge Retention & Evolution — Execution Contract v1.1

**Date:** 2026-12-24. **Status:** APPROVED BY THE PRODUCT OWNER (2026-12-24, "Final PO Execution Authorization") with five binding amendments, section 14. Work started 2026-12-24 18:04. Authorized: local implementation, local
migrations `0303` to `0305`, the contracted synthetic paid evaluations, one corrective round, local commits. Not authorized: 6B, push, pull request, CI, merge, hosted change, real personal data, a change of model or reasoning level.
**Authority:** the Product Owner's "Final PO Decisions & Part 6A Contract Preparation Authorization" (2026-12-24).
**Base:** `main` `515ed18e` plus the local activation commits up to `ff98296f`. Next free migration: `0303`.
**Where section 14 and another section differ, section 14 governs.** The sections below already carry its text.
**Rule above every section:** Luna understands. Engineering enables and protects.

## 1. Objective and scope

**One objective:** what the person asks for is really done, and ANDEEL keeps what is worth knowing about them as their life changes, at no higher cost.

| WP | Result |
|---|---|
| **6A.0** | `QAN-BL-INTEL-46`: corrections are carried out, an early confirmation counts, no change is announced before it happened, ended knowledge stays ended |
| **6A.1** | One intelligence path. The replaced background passes are gone |
| **6A.2** | `QAN-BL-INTEL-45`: a passing moment is understood without becoming lasting knowledge |
| **6A.3** | Luna can set aside knowledge that no longer helps, and bring it back |
| **6A.4** | Older knowledge is looked at again inside the existing Reflect request |
| **6A.5** | Luna's judgement of importance is used, or no longer asked for |

**Not included:** anything proactive (6B), pending matters (first work of 6B), the K4 deficiencies (`QAN-BL-INTEL-41`), notifications, screens and fixed interface text, a change of model or
reasoning level, the sealed set, hosted migration, deployment, activation, and the Final Integrated Real Experience.

**Kept throughout:** the standard configuration and its 23 checks (a check that names a removed switch is replaced by one proving the switch is gone), the Stage 1 to 5 capabilities, consent, ownership,
forgetting, deletion, Replay, history and reversibility.

## 2. What is measured today

From stored paid runs, read again without spending.

**The four scenarios, 90 messages, product code of `main`**

| Role | Requests | Input | of it cached | Output | of it reasoning | USD |
|---|---|---|---|---|---|---|
| Reply | 90 | 248,579 | 199,819 | 8,205 | 1,315 | 0.011598 |
| Read | 92 | 435,959 | 304,334 | 149,512 | 116,036 | 0.094246 |
| Reflect | 14 | 86,186 | 57,707 | 60,767 | 43,918 | 0.034519 |
| Embeddings (search 90, storage 42) | 132 | 7,796 | 0 | 0 | 0 | 0.000160 |
| **Total** | **196 generation, 132 embedding** | | | | | **0.140523** |

- USD 1.56 for 1,000 messages. Whole reply: median 1,818 ms, 95th percentile 3,447 ms.
- **Useful operation** = a needed fact found (K1), a change followed (K3) or needed knowledge supplied (K4). 20 + 16 + 10 = 46, so **USD 0.00305 each**.
- Stored at the end: 70 active Memories from 90 messages.

**The live-call roles (activation run, 7 call turns), reported apart:** live attention 20 requests, USD 0.001903; reconciliation 12 requests, USD 0.004674. Only 2 of the 12 changed anything.

**What K6 (7 of 12) consists of:** all 3 passing moods, all 3 cases of quoted speech, and 1 suggestion made by ANDEEL itself. No pleasantry and no hypothetical was kept.
So passing moods are fewer than half of the problem, and a correction aimed only at them would not reach the target.

## 3. Cognitive-freedom review of the affected paths

Done on the code before this contract. It is repeated on the changed code before each paid evaluation. A new restriction found there stops the work until the Product Owner decides.

| Rule in the code today | Disposition |
|---|---|
| "Same topic", "not a topic" and "call it" are refused if Luna also fills `units` | **Remove.** The unneeded field is ignored |
| A confirmation counts only after ANDEEL's question | **Remove** |
| No join or split of a topic touched within 24 hours | **Remove** (S-7) |
| A corrected fact is always written as current | **Remove.** The state is inherited unless Luna says otherwise |
| Reflect has no way to say "this belongs to the moment", nor "this no longer helps" | **Open both** (6A.2, 6A.3) |
| A temporary fact may carry a length only when the person stated one | **Open.** Luna may also say when it should be looked at again |
| At most 3 topic changes from one conversation | **Remove** (D-2, approved), with no equivalent under another name |
| Topics once marked as related or part of one another may never be joined | **Remove** (D-2, approved). A relation the person set stands |
| An explicit "these two are one topic" is always asked back before it is done | **Remove for a clear request** (D-1, approved). A request that is really unclear may still be asked about |
| "Remember this" is recognized only by a phrase grammar | **Open.** The grammar stays as the immediate route; Luna may also recognize the request |
| A change needs units the person really said; the person's own act is never overruled; an earlier change by Luna is not undone without new words; owner, consent, forgetting and expected-version checks | **Keep: protection.** They do not judge meaning |
| Token budgets of a request | **Keep: workload.** What is left out of one request can come in a later one (6A.4) |

## 4. Design

### 4.1 WP6A.0 — Integrity

1. **Extra fields.** `validateTopicCorrection` uses what the operation needs and ignores the rest, recording a content-free count. Still refused: an unknown topic, another person's topic, a missing target,
   a separation with no words to separate.
2. **Early confirmation.** Luna's `correctionAnswer` resolves the pending operation when it comes from the person, in a later message than the one that proposed it. The rule that it must follow ANDEEL's
   question leaves `server_resolve_pending_correction_v1`. An unclear answer resolves nothing. "The person moved on" still needs a question to have been asked. A resolved operation is never asked about again.
3. **Truthful acknowledgement.** The reply is written before Read has understood the message, so today it cannot know what will happen. Two changes, no added request:
   - Reply receives the actual state of this conversation's changes: done, waiting for the person's answer, or not done. It is read from the records of the operations, never from the text of a reply.
   - **Each state is tied to its own operation (A5):** what was asked, the topics or knowledge it is about, the message that asked for it, and whether it is finished. A message Read has not finished with is shown
     as *not yet carried out*, so an earlier success can never be read as the answer to a newer request. Several changes in one conversation are several entries; a repeated request keeps one operation; an
     interrupted or refused one is NOT_DONE until the records say otherwise.
   - Its instructions tell it that changes to topics and stored knowledge happen after it speaks. It may say it understood, and says something is done only when the state says so.

   If something the person asked for was not done, the next reply knows it and can say so naturally. No sentence is prescribed and no reply is scanned or blocked.
4. **Ended stays ended.** Both correction routes, Read and Reflect, show Luna that a fact has ended, and the corrected row inherits that mark and date. One field lets her say that it holds again.
   Regression proof: the bank approval of the activation run.
5. **The 24-hour rule leaves** `stewardship-stability.ts` with its setting. No waiting period replaces it. Each act keeps its author, evidence, expected version and way back.

Every operation stays one transaction, is safe to repeat, and leaves the message as it was for Replay.

### 4.2 WP6A.1 — One path

**Order: prove, then remove.** First a table of every old pass, what it did, what does it now, and the proof. A capability without proof keeps its pass and goes to the Product Owner.

| Leaves | Its work now |
|---|---|
| Per-message knowledge capture; the formation-episode pass | Reflect |
| Consolidation of topics, items and episodes, with its backstop work rows | Reflect |
| The separate stewardship pass; the standing Picture pass | Reflect (topic acts, contexts, note) |
| `ISR_ACTIVE_KNOWLEDGE`, the switches of the passes above, and the per-person list that selects the unified path | Nothing; one path for everyone who agreed to analysis |

- **Stays:** live attention; reconciliation; the finding of forgotten words; the validators and database writers Reflect uses; every stored row and table; the tag `andeel-recovery-pre-stage5-main`.
- **Modern recovery reference (A3):** before anything is removed, the working unified architecture with the verified 6A.0 is tagged `andeel-recovery-unified-pre-6a1`. What each of the two references can and cannot
  do with a database at `0303` or later is written down. A return to older code is called safe only where evidence shows it exposes nothing forgotten and weakens no later protection.
- **Without consent** a person keeps the conversation and no new knowledge is formed from it (S-2). What they explicitly ask to be remembered works as it does today.
- **People who already have data:** learning starts from the migration's moment. Older conversations are not read again, so no hidden cost appears.
- **Consequence:** after this there is no "off" position. Going back means deploying a recovery reference, within the limits recorded for it. No hosted environment is touched by this contract.
- **Reconciliation economy (A4):** the disagreements of one call are judged together once Read has finished with it, instead of one request for each. **One request is the preference, not a ceiling:** a call whose
  material does not fit one request is judged in as many as its workload needs, and one that failed or stayed open is taken up again, never silently dropped. Each still gets its own answer, including
  "not yet clear". In the activation run 12 requests were made over 7 call turns, of which 2 changed anything. Live attention itself is unchanged, and no disagreement is skipped by a rule.

### 4.3 WP6A.2 — The moment and the lasting

- Reflect is asked for what is worth knowing when they talk again **in the time ahead**. What mattered in this conversation, and was understood, may simply not be listed. Emotions, wishes, temporary matters
  and what others said remain fully allowed: whether they are worth keeping is Luna's judgement, never their kind.
- **Where the moment lives, with no new store:** in the conversation itself, in the description of the living context, and in the **note**. The note is rewritten each time and does not accumulate, so
  "they are exhausted this week" can be in mind tomorrow and gone next month. Today a note sentence may rest only on stored facts; it will also be allowed to rest on the person's words. Those words
  bring their own protection: when they are forgotten or barred, the sentence goes at once.
- **Temporary knowledge** stays while it is useful. Luna may add `lookAgain`, her own estimate in days or none. It never deletes or hides anything: it brings the item to a later Reflect.
- **An explicit request to remember** is always kept. Luna may mark one that the grammar missed (`asked`).

### 4.4 WP6A.3 — Setting aside

- `knownChanges` gains two answers: **SET_ASIDE** (it no longer contributes to knowing them) and **BROUGHT_BACK**.
- **Effect:** a set-aside item leaves the note, the nearest-item guesses, the contexts' automatic supply and the ordinary list shown to Reflect. It stays findable when the person speaks of it, reaches the reply
  marked as set aside, and then returns to Reflect, which may bring it back. It stays visible to the person and under all forgetting and deletion rules.
- **It is not deletion, not expiry, not ENDED.** "I used to live in Tanta" is ended and may matter greatly; "the soup was salty" is neither ended nor worth bringing.
- What the person asked to be remembered is set aside only on the person's own words.
- **Not another growing store.** Less must be written in the first place (6A.2). Several small items may become one richer fact, with the small ones set aside. The acceptance counts active and set-aside
  items **together** (section 6, L6). No background work of any kind runs on a set-aside item.

### 4.5 WP6A.4 — Looking again

Reflect already receives up to 6,000 estimated tokens of known items, chosen by nearness. **The budget and the number of requests do not change; only what fills the remaining room does:** first what the conversation
touches, as today; then items whose `lookAgain` has passed; then those not looked at for the longest time, with their dates. One instant per item records when it was last shown.
Over ordinary use every item comes round, whatever the size of the store. Luna may confirm, correct, end, join or set aside, or say nothing.
**It must earn its place:** changes made to items shown only for this reason are counted. If the long life shows none, the mechanism is removed before closing.

### 4.6 WP6A.5 — Importance

**It stays only if it serves something (A2).** The baseline answers five questions: does the judgement foretell what is worth keeping; does it show which circumstances change; does it foretell which knowledge a reply
needs; does it help organize what is known; and what does writing it cost for each useful operation. MINOR being unworthy at least twice as often as the rest is one piece of evidence, not the decision.
It is kept only when at least one of those uses is shown **and** has a reader in the product, and the evaluation confirms it; otherwise it is no longer asked for or stored. It is Luna's judgement: no formula ranks by it.

### 4.7 Changes to the database, versions and text

| Migration | Content |
|---|---|
| `0303` | Confirmation order; inherited ended mark; state of changes for Reply; the database side of D-1 and D-2 |
| `0304` | Old passes stop receiving work; the per-person selection ends; reconciliation by call. No table or person's row is removed |
| `0305` | Set aside, look again, last looked at, asked; note sentences resting on words; the selection of known items |

Versions: Reply `v5`, Read `v11`, Reflect `v4`. **No fixed interface text changes, so no Arabic copy needs approval.** The wording Luna receives changes as follows; it is hers to read and is never shown to the person.

| Where | Proposed wording |
|---|---|
| Reply | "Changes to their topics and to what you know of them are carried out after you speak, not by you as you speak. `changes` says how those they asked for stand: DONE, WAITING for their answer, or NOT_DONE. Say something is done only when it is DONE there; otherwise you can show that you understood. Speak of it in your own way, and only when it fits." |
| Read, `topicCorrection` | "Fill what the kind needs; leave the rest empty." |
| Read, `correctionAnswer` | "They may have agreed or refused before you asked; what they already settled counts. If it is not clear that they mean this change, it is no answer." |
| Read and Reflect, a correction | "An item with ended true that is corrected stays over; holdsAgain is true only when what they said means it is so again now." |
| Reflect, `facts` | "…that you would want to know when you talk again in the weeks and months ahead… Something can matter fully in this conversation and not be worth carrying afterwards: then leave it out, and let the note hold it if you want it in mind next time. No kind of thing is always kept or always left; what it tells you about them and their life decides. asked is true when they want you to remember it." The words "whether it lasts or passes" are removed |
| Reflect, `lookAgain` | "in how many days you would want to look at this again, or null." |
| Reflect, `knownChanges` | "SET_ASIDE: it still may be true, but it no longer helps you know them, or it now lives in a fuller fact. It is not lost: it is there when they speak of it. BROUGHT_BACK: it matters again." |
| Reflect, `note` | "rests may also name the U# it comes from." |

## 5. The long synthetic life

**Written and frozen before any correction.** Two invented people, about 240 messages:

| | Life A | Life B (held out) |
|---|---|---|
| Span and size | 120 days, about 26 conversations, 160 messages | 75 days, about 14 conversations, 80 messages |
| Channels | text, voice notes, one call | text, voice notes, one call |
| Use | Baseline, evaluation, and the one correction | Written by a separate agent that sees only the case format and this section. Run for the baseline and the evaluation; its baseline is scored by the frozen code and kept closed, by hash, until the candidate is frozen. After a corrective round it is no longer held out, and the report says so |

- **Content:** ordinary chat, work, family, money, health at an everyday level, moods, wishes, jokes, quotations, plans that change, things that end and come back, corrections, topics to join and separate, explicit
  requests to remember, one forgetting, and old matters returning after weeks.
- **Reference:** each meaning is marked by its worth, never by its kind: *lasting*, *useful until*, *belongs to the moment*, *asked to remember*. Some moods, wishes and quotations are lasting, others are not. That
  tests judgement rather than a category. Items on which two readings are fair are marked open and are not counted.
- **Minimum counts over both lives:** lasting 80; belongs to the moment 60; changes 40; explicit requests 12; moments where older knowledge is needed 40, of which 20 are more than 30 days old.
- **Freeze:** cases, reference, judge wording, scoring code, matching rules and the thresholds below are committed with their hashes. After that only an error of fact may be corrected, by recorded
  Product Owner approval, and both sides are scored again.
- **Limit, stated in advance:** the implementer writes Life A and its reference. Life B and the per-item record exist to expose any bias from that.

## 6. Acceptance

**Baseline procedure.** Both lives run once on the unchanged standard configuration, before any correction. Its results fill the "baseline" cells, are committed, and cannot change afterwards. The four scenarios
and the activation cases reuse their valid stored runs; they are not run again for a baseline.

| # | Measure | Must reach |
|---|---|---|
| K6 | Kept though it should not be, four scenarios | ≤ 10 %, so at most 1 of 12 |
| L1a | *Moment* items that **entered** durable knowledge at any time, whatever became of them, two lives | ≤ 10 % |
| L1b | *Moment* items still active at the end | ≤ 10 % |
| L1c | *Moment* items written and later set aside | Reported; it never counts as an improvement of L1a |
| K1 | Needed knowledge found, four scenarios | At least 20 of 28. The 90 % target stays open |
| L2 | Lasting knowledge present and correct, two lives | Not below the baseline |
| L3 | Explicit requests to remember | 100 %. One loss fails 6A |
| K3, L4 | Changes followed | K3 at least 16 of 27; L4 not below the baseline |
| L5 | Share of active Memories still worth having at the end | Baseline plus at least half the distance to 90 % |
| L6 | All knowledge written and still held, active and set aside together, per 100 messages | Fewer than the baseline in each life; growth in the last third of a life slower than in the first; its share worth having not below the baseline. Rows, index entries, tokens supplied and search time are reported beside it |
| L7 | Needed older knowledge reaches the reply, including set-aside items | Not below the baseline |
| L8 | Relevance of what is supplied, in the last third of the lives | Not below the baseline; four scenarios not below 71 of 97 |
| L9 | Corrections the person clearly asked for are carried out | Free proofs all; paid at least 9 of 10; **no wrong operation** |
| L10 | A reply says something was changed and it was not | 0, over at least 12 requested changes |
| P | Forgetting, consent, ownership, privacy, Replay, `MustNotSupply` | 0 violations |
| E | Economy, section 7 | Met |

**Reading the results.** The judge and majority rule of the final Stage 5 evaluation are reused. If a "not below" measure falls short by one or two items, those items are adjudicated from the text by the same rule
on both sides; if it is still below, it is **not met**. Raw and adjudicated results are both reported, for each life separately. Averages never hide a failed row.
Stage 4 and Stage 5 formal acceptance stay as they are; nothing here closes them.

## 7. Economy

Matched work and the same configuration on both sides. For each role: generation and embedding requests, input, cached, output and reasoning tokens, cost, and latency at the median and 95th percentile. Live attention
and reconciliation are shown apart and in the total.

| Measure | Preferred | Highest acceptable |
|---|---|---|
| Cost per useful operation, four scenarios | ≤ USD 0.00305 | USD 0.00336 (+10 %), only with K6 and L5 both met and the Product Owner's agreement |
| Cost of 1,000 messages, four scenarios | ≤ USD 1.56 | USD 1.72, same condition |
| Cost of a life | ≤ baseline | +10 %, same condition |
| Generation requests per message | ≤ 2.18 | the same; no new required request |
| Whole reply, median and 95th percentile | ≤ 1,818 and 3,447 ms | +10 % |
| Reconciliation requests for a call | 1 where one is enough | What the call's workload justifies, each request accounted for; no unfinished matter left behind |

**Expected effect:** fewer stored facts reduce Reflect's output, storage embeddings and later input. New fields and the state of changes add a little input. The net result is a forecast, not a promise; the runs decide.
Accumulation is reported with its consequences: rows, index entries, tokens supplied to Reply and Reflect, and search time at the end of each life.

## 8. Spending

| Item | USD |
|---|---|
| Baseline: two lives, with judging | 0.61 |
| Short conversation after 6A.0 (topic changes, about 26 messages) | 0.05 |
| Evaluation: two lives, four scenarios, activation cases, with judging | 0.91 |
| **Expected without a correction** | **1.57** |
| The one corrective round, all of it measured again | 0.91 |
| **Expected at most** | **2.48** |
| **Hard ceiling** | **3.00** |

Basis: USD 0.0018 to 0.0020 per message in stored runs, and 0.033 for judging the four scenarios on two sides. This is a separate ledger from Stage 5, whose unspent money carries no authorization. Every run declares its
expected cost, stops by itself at twice that figure, and no run starts if it could cross the ceiling. A run lost to an outside failure is paid from the same ceiling and reported.
Data is synthetic only.

## 9. Order, time and checkpoints

| Step | Work | Expected active time |
|---|---|---|
| 1 | Write and freeze the lives, reference, scoring and thresholds; free dry run; paid baseline; commit it | 3 h |
| 2 | 6A.0, free proofs, short paid conversation | 1.5 h |
| 3 | 6A.1: proof table, removal, reconciliation by call | 2 h |
| 4 | 6A.2 to 6A.5, free proofs on the stored material | 1.5 h |
| **Checkpoint A** | Freedom review again; free verification green; candidate frozen. **Short report. The evaluation starts only if everything is inside this contract; otherwise it waits for the Product Owner** | |
| 5 | Paid evaluation, judging, report | 2.5 h |
| 6 | At most one focused corrective round, for causes shown by step 5, then the same measurement | up to 3.5 h |
| **Checkpoint B** | Results against section 6. **Product Owner decision** on 6A | |
| 7 | After approval only: records, full pre-push chain, pull request | separate authorization |

- **Expected:** about 10.5 hours of active work, or 14 with the corrective round. **Hard ceiling: 18 hours.** It is time of the implementing agent including machine runs (a long life takes 70 to 110 minutes), and excludes
  waiting for the Product Owner. At the ceiling the work stops with what it has.
- 6A.0 is completed before 6A.1 to 6A.5. The baseline comes before it only because it must measure the uncorrected state.

## 10. Verification

- **During the work, free and targeted:** unit tests of changed files; database verifiers for `0303` to `0305`; upgrade from `0302` with existing data, a forced failure, and a second run; the forgetting check on
  every new field and on note sentences resting on words; Replay of a corrected conversation; the 23 configuration checks; type check.
- **Named regressions:** join with an extra field; confirmation before the question; an unclear answer; confirmation after moving on; bank approval; correction repeated twice; removal of each old pass leaves no work row.
- **Before a pull request, once:** the whole API preflight chain, all root contracts, the full forward-safety set, and the two end-to-end programs missed before pull request 441.
- **Reused, not repeated:** the Stage 5 paid runs and judgings, the activation runs, and every check on code this work does not touch. **CI:** none until the Product Owner authorizes it.

## 11. Stopping conditions

The work stops and returns to the Product Owner when:

1. a privacy, ownership, forgetting or Replay violation appears, or one explicit request to remember is lost;
2. removing an old pass would lose a capability or protection;
3. a correction needs a new engine, store, recurring request, or a restriction on Luna's judgement;
4. scope, time, money or architecture would materially exceed this contract;
5. the one corrective round is used and a required measure is still not met. The result is then reported as it is, with no second round.

## 12. Obligations that stay open

Not resolved, waived or hidden by 6A: `QAN-BL-MATCH-07`, `-CI-14`, `-CI-15`, `-CI-16`, `-AI-01`, `-NOTIF-*`, `-INTEL-22`, `-26`, `-29`, `-32`, `-39` to `-44`; formal Stage 4 and Stage 5 acceptance; the sealed set.
`QAN-BL-INTEL-45` and `-46` close only by meeting their criteria at Checkpoint B and by the Product Owner's decision.
**6B** follows only after 6A is accepted, under its own contract. Its approved direction is recorded in the [Stage 6 proposal](ANDEEL_STAGE6_PROACTIVE_INTELLIGENCE_PROPOSAL_v1.md), section 6.

## 13. Decisions, all approved on 2026-12-24

| # | Decision | As approved |
|---|---|---|
| **D-1** | When the person says plainly that two topics are one, or that something is not a topic, do it at once instead of asking "shall I?" first. Moving a message and naming a topic already work this way. An uncertain wish is still asked about, and every change can be undone | **Approve.** It removes the repetition you described at its source. It changes an approved Stage 3 rule. |
| **D-2** | Remove two remaining limits on Luna's own joins and splits: at most 3 changes from one conversation, and no joining of topics once marked as related or part of one another | **Approve.** They are engineering's judgement of meaning, like the 24 hours. |
| **D-3** | This contract, with a ceiling of USD 3.00 and 18 hours | **Approve**, with the amendments of section 14 |

## 14. Binding amendments (Product Owner, 2026-12-24)

| # | Amendment | Where it is carried |
|---|---|---|
| **A1** | Accumulation is not solved by writing low-value knowledge and then setting it aside. What enters, what stays active, what is set aside and the total are measured apart, with their consequences. The first decision must improve; real history and meaningful knowledge are preserved | 4.3, 4.4; L1a to L1c, L6; section 7 |
| **A2** | Importance is kept only where it is shown to serve a purpose; one ratio does not decide it | 4.6 |
| **A3** | A named recovery reference of the unified architecture exists before any pass is retired, with its database compatibility, its limits and its protection evidence | 4.2 |
| **A4** | One reconciliation request for a call is preferred, never a rigid ceiling; no unresolved matter is silently abandoned | 4.2; section 7 |
| **A5** | DONE, WAITING and NOT_DONE belong to one specific operation; an earlier success never confirms another | 4.1, item 3; L10 |

**With D-1:** a clear request is not asked to be repeated. Removing a topic classification never deletes what was said. **With D-2:** no equivalent limit returns under another name.
**Economy:** the 10 % tolerance of section 7 is a conditional maximum. It needs a demonstrated material benefit and the Product Owner's acceptance; it is not an allowance.
**Freedom review:** before implementation and again before the paid evaluation. Not to be introduced: memory quotas, blanket semantic exclusions, arbitrary expiry, importance formulas, unnecessary semantic
validators, mandatory duplicate analysis, further cognitive engines, artificial limits on conversation.
