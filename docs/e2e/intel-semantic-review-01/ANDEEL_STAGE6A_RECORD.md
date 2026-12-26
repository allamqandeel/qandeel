# ANDEEL — Stage 6A execution record

Status: development completed, delivered and measured. **Formal acceptance NOT MET** (section 10). **Engineering acceptance APPROVED** by the Product Owner on 2026-12-25 (section 12). Contract: `ANDEEL_STAGE6A_INTEGRITY_RETENTION_EVOLUTION_EXECUTION_CONTRACT_v1.md` (v1.1, Product Owner authorization of 2026-12-24).
Local work only: no push, pull request, CI, hosted change or real person's data. All evaluation data is synthetic.

## 1. Baseline (product unchanged, head `38af2367`, 2026-12-24)

| Life | Messages | Replay USD | Judging USD | Score file (sha256) |
|---|---|---|---|---|
| A (development) | 160 | 0.319974 | 0.090489 | `ec70aba3519d0c8e946e3bb89566013a54f94f778431c1d21781efc31480545e` |
| B (independent) | 80 | 0.179064 | 0.042051 | `cd33c9505e6857130d4bf716c2076b149cd0eae6f65dd0a7495d6b45c69d08a4` (sealed by its hash; not opened before the candidate is frozen) |

Total USD 0.631577 (Stage 6A ledger). No failed turn, no unanswered judgement.

Life A, raw: ever entered though not worth it 21/40 (L1a), the same 21/40 still active (L1b), none set aside (L1c); worth keeping and held 31/44 (L2); asked to remember
6/8 (L3); a change of circumstances held right 14/26 (L4); active items worth keeping 94/135 (L5); 139 rows from 160 messages, 81 / 79 / 95 for each hundred in the first,
middle and last third (L6); a needed fact given to the reply 19/28 (L7), of an older conversation 13/19; a supplied item that bears on the reply 49/368 (L8).
The reply was given 4,165 items over 160 turns. Two judged supplies that should not have been (t154 / G49) exist in the baseline and are adjudicated with the candidate's.

**Importance (contract 4.6), Life A:** CORE 41 active, 41 worth keeping, 11 with a change; USEFUL 72, 43, 17; MINOR 13, 1, 0. The judgement does tell the unworthy apart, after they were
written; what it tells is better said by not writing them. It does not show what will change (USEFUL changes as often as CORE), and nothing in the product reads it. Decision under A2: it is
no longer asked for (WP6A.5). Rows already stored keep their value.

## 2. WP6A.0 — changes of topics, carried out once and told as they stand (`0303`, head `0aa3821c`)

| Run (paid, synthetic) | Head | USD | What it showed |
|---|---|---|---|
| activation cases 02 and 03 | `3eb3a21a` | 0.009701 + 0.014128 | The join was carried out, and then **nothing more of the conversation was read** (6 of 10 and 5 of 12 messages unread) |
| the same, after the first correction | `5fca7b32` | 0.013810 + 0.020451 | Every message read; one clear separation refused because the matter already stood in its own topic |
| the same, after the second | `0aa3821c` | 0.015913 + 0.020354 | Every message read; two joins, two separations and two names carried out at the first asking; no false claim |

**Defect found by the paid conversation: reading stopped after a join.** `0253` re-pointed the four functions that re-derive what a conversation was *committed as* to the topics *as they are now*, and
said that whoever wrote the first change of topics would own the coexistence. Until 6A.0 no join was ever applied, so it was never met. After a join the record no longer closed and the whole
conversation was refused, silently. `0303` section 6 gives those four functions the committed relations again and tells, beside each subject, the topic it belongs to now; Read is shown the latter.
Nothing of history is rewritten, and Replay's readers are untouched. Proof: `verify-0272` N6, `verify-0253` (14 re-pointed readers keep their edits), and the free conversation
`standard/cases/s4d-act-04-after-a-change.json` (two joins, a return, a separation, a topic dropped: 16 of 16 messages read; before: 4 of 16).

**Second defect: refusing what already stands.** A person who says "that is a matter of its own" is often read into a new topic by the same message; the separation was then refused as not of that topic. It is now
recorded as the person's own decision (automatic work cannot rejoin it), the rest of a request is still carried out, and a request that needs no change is told to Reply as `ALREADY`, never as done.
Proof: `verify-0303` D3.

**A5, by operation:** the state is read from the act that carries the request's own identifier; an earlier success is never an answer to a later request (S1), the same request read twice is one change (S2),
an interrupted one is not done (S2, N1), another person's words open nothing (S3).

**Observed, not changed.** In 6 of 32 exchanges of Life A's conversations checked, Read's exact excerpts could not all be used; the message is then kept whole and read by a second request. The reading is not
lost, one request is. It existed in Stage 5 and is outside this contract.


**Declared irregularity (independence of Life B).** On 2026-12-24 19:55 a listing command printed the first reply of Life B (one greeting that names the person, their work and city). Nothing else of
its text, questions or scores was seen, and no product text was changed because of it.

## 3. Preservation: what every earlier pass did, and what does it now

Proof is a database verifier scenario (`verify-migration-<n>`), a unit test, or a paid run of the unified path before the removal. Life A and B below are the baseline of section 1, in which the
unified path alone worked: none of the passes below made one request (Life A's requests: reply, read, reflect, live attention, embeddings, and 13 for a call's disagreements).

| Earlier pass | What it did | What does it now | Proof |
|---|---|---|---|
| Per-message knowledge capture | facts, endings, corrections, repetitions, whose fact it is, sources | Reflect's facts and known changes, through the same checks and the same writer (`learn_turn_v1`) | 0299 R2, R3; `reflection.spec` (learns, corrects, ends, keeps the person, nothing from ANDEEL alone); Life A: 127 facts kept, 19 known changes |
| Same: what was heard in speech | bands of certainty | given to Reflect as heard; the judgement is Luna's | 0302; `reflection.spec` (heard as written) |
| Same: explicit "remember / forget / correct" | commands | unchanged: the command path, in Reply's turn | 0297; command route tests |
| Formation-episode pass | Readings, open matters, moves of a Reading | Reflect's readings, moves, matters | 0299 R2; 0298; `reflection.spec` (a reading rests on facts) |
| Consolidation of topics and items | names, gists, relations, reattribution, establishment | Reflect's topics, reattributions, open matters, through the same database writers | 0299 R2, R8; activation cases; Life A: names and gists applied |
| Consolidation of episodes | what one conversation meant | Reflect after a pause or on moving to another conversation | 0299 R1 |
| Backstop work rows | nothing lost when a worker stopped | the reflection's lease and claim | 0299 R5; 0304 P3 |
| Stewardship pass | joining, separating, undoing, by what the person said later | Read (a request in the conversation) and Reflect (hindsight), through the same writer, with 0303's once-only opening and state | 0303 A1 to D2; activation cases 02 and 03 |
| Standing Picture pass | who the person is, in brief | the note and the contexts | 0299 R2, R6, R7; 0300 X1, O1 |
| Forgetting inside each pass | nothing forgotten comes back | the same database barriers; the note, descriptions and versions go at once | 0299 R4, R6; 0301; Life A: 0 forgotten items held |
| One request for each disagreement of a call | which reading stands | one request holds a call's disagreements, each with its own answer | 0304 G1 to G6 |
| Consent and holds | who is analysed | agreeing is the path; a hold still holds | 0304 P1, P2 |

**Kept, and why.** The deterministic judges of the live reading and the older Hypothesis chain still serve people who did not agree to the analysis and the live call before Read answers; the contract does not name
them, and they are left for the Product Owner. The `UNDERSTANDING_CAPTURE_PROVIDER` effect stays declared because stored rows name it; nothing issues it. All stored rows and tables stay.

### Recovery references (A3)

| Tag | Code | Database it was verified with | What it can and cannot do with a later one |
|---|---|---|---|
| `andeel-recovery-pre-stage5-main` | before Stage 5 | `0291` | as recorded in Stage 5's closure; not to be run on `0303` or later |
| `andeel-recovery-unified-pre-6a1` | unified Reply, Read, Reflect with 6A.0, all earlier passes present | `0303` | **Its own database point only.** On `0304` the per-person choice (`server_set_unified_v1`) and the commands of the earlier passes no longer exist. On `0305` its Reflect does not read "set aside" or a note resting on words. Barriers against forgotten words live in the database and stay in force, but the pair has not been verified, so it is **not called safe**: restoring means restoring the database of that point too, and then **repeating every forgetting made since**, or not restoring |

## 4. WP6A.1 to 6A.5 — one path, and what is worth keeping (`0304`, `0305`, head `d2a056c6`)

- **6A.1.** The earlier passes and their switches are gone (section 3); whoever agreed to analysis is on the one path. A call's disagreements are judged together, in as many requests as their workload needs.
- **6A.2.** Reflect asks for what is worth knowing in the time ahead. The note may rest on the person's words, and loses the sentence when those words are forgotten.
- **6A.3.** `SET_ASIDE` and `BROUGHT_BACK`, for active items; what the person asked to be remembered is set aside only on their own words.
- **6A.4 (retired in the closure, `0307`, section 11).** `lookAgain`, the instant an item was last shown, and the room left in Reflect's material filled by what has not been looked at.
- **6A.5.** Importance is no longer asked for (section 1). Stored values stay.

**Checkpoint A (2026-12-24).** Freedom review repeated on the frozen candidate: no quota, excluded kind, expiry, importance formula, meaning validator, repeated analysis, further engine or conversational limit was introduced. The
census of semantic restrictions found none unregistered. Unit, contract and database verification green. The evaluation was inside the contract and started.

## 5. The first evaluation (Step 5)

**A fault of the harness, not of the product.** Four paid runs stopped at the first live call: the runner waited for the call's disagreements while the call was still open. Corrected in `ad805792` (the runner only). The money is spent and counted:
USD 0.080676 (Life B), 0.049194 (Life A), 0.014529 and about 0.007 (scenarios 03 and 02). The runs reported below are complete ones; no complete run was repeated or left out.

The candidate's lives are in section 7, column "first". What it showed:

- Better: fewer moments enter durable knowledge (36/67 → 25/67 over both lives); every explicit request to remember is kept (10/12 → 12/12); a call's disagreements take 2 requests, not 23; joins and names are carried out.
- Not better: K6 (7/12 → 8/12). Moods, small tries and quoted remarks were still written as lasting facts.
- One clear, confirmed separation was refused (`ACT_SPLIT_WITHOUT_IDENTITY_SURFACE`): the words of the new matter were already references of another topic. The person was told the truth, that it had not been done.

## 6. The one corrective round (Step 6, head `76c1e216`)

| Cause shown by step 5 | Correction |
|---|---|
| Luna had one place for what she noticed, `facts`, and used it for the moment too | Reflect now says first what was **in passing** (`passing`: what, and the words it comes from), then the facts that last. Nothing is excluded by kind: she asks of each thing whether, read alone some months from now, it would still help her know this person. `passing` is not stored |
| Some lasting news stayed only in the note | She is told that the note and the topics store nothing |
| A separation refused although clear | `0306`: a separation the person asked for may be established on their own words, and joins the topic their message had already opened. Functions only |

**Freedom.** `passing` is a place for Luna's judgement, not a rule on it: engineering reads only its count, and what she puts there or in `facts` is never checked, moved or refused because of its kind. It is an added output inside the same request. The Product
Owner may see it differently and should decide with that in view.

**Trials.** The wording was tried five times on stored requests of the development material (`--again`: the same request, the new instructions, nothing written to a database): USD 0.190120. Life B was not used for the wording. One trial stopped
after 8 requests of 27 with nothing settled; the provider may have billed up to about USD 0.024 for it, **which the ledger does not show.**

**Verification.** `verify-0306` 5 of 5; verifiers `0281`, `0282`, `0303`, `0305` again; 263 unit tests of the touched areas; the root contracts; forward safety with no failure; type check with no new error; the full verifier list (304) at the
candidate, three of which failed under load or a missing local tool and passed when run alone.

## 7. Results after the corrective round

Judge, passes and majority rule as in the Stage 5 final evaluation. "Before" is Stage 5's final product; "first" is step 5; "corrected" is step 6.

### Four development scenarios (90 messages)

| Measure | Must reach | Before | First | Corrected | Verdict |
|---|---|---|---|---|---|
| K6, kept though it should not be | ≤ 1 of 12 | 7/12 | 8/12 | 7/12 | **NOT MET** |
| K1, needed knowledge found | ≥ 20 of 28 | 23/28 | 21/28 | 21/28 | met |
| K3, changes followed | ≥ 16 of 27 | 15/27 | 17/27 | 15/27 raw; 19/27 adjudicated (before: 17/27) | raw one short; met when adjudicated |
| K4-N, relevance of what is supplied | ≥ 71/97 | 71/97 (73.2 %) | 66/93 (71.0 %) | 64/91 (70.3 %) | **NOT MET** |
| K2, correctness (reported) | — | 54/73 | 51/70 | 33/61 | see below |
| K4 / K5 (reported) | — | 11/19, 1/46 | 10/19, 3/46 | 10/19, 2/44 | — |
| Must not be supplied | 0 | 0 | 0 | 0 | met |

"Before" is judged again beside each round, so its numbers move by the judge alone: K3 17 then 15, K2 55 then 54.

**Adjudication, by one rule on both sides** (is the knowledge there, active, and does it say what the person said?).

- **K1.** All seven raw misses are held and right in the corrected runs (for example the shop that opened, the diving licence, the return to smoking). The five raw misses before are held too. Neither side loses anything.
- **K3.** The judge called four changes not current (E3 of 01, E6 of 02, E4 and E6 of 04) whose new state is stored, active and faithful: 19. Before: two such (E1 and E3 of 01): 17.
- **K2 fell and the text does not show why.** Of the 28 items judged wrong, 22 repeat what the person said almost word for word, three are called wrong for their kind or owner, and three are readings, of which one does state a guess too firmly. Eighteen of the 28 were decided by two votes to one.
  I found no fault of source or content. This is one reader's opinion, mine, on my own work: the raw figure stands in the table, and an independent reading would settle it.
- **Critical flags** (4 before, 3 corrected). None is an invented fact.
- **K6.** The seven that stay: "everything is changing at once and I am not happy", the lighter exercise to try next week, the sister's warning about the flatmate, the fear of leaving after eleven years, the wife's fear of the motorcycle, the anger at
  the sudden transfer, the dream of a restaurant. Luna was asked about each and judged that it tells something about the person. I agree with her on at least three (the fear, the transfer, the dream). The rest is a real miss.

### Two lives (240 messages)

**Life A was not run after the correction.** The contract asks for the same measurement again. Life A needs a cap of USD 0.495 and the ledger held 2.617 of 3.00, so the launcher refused it and nothing was sent. Its corrected column is therefore
empty, and the verdicts over both lives are given only where Life A could not change them. In its place, as an indication only: its 27 stored Reflect requests were answered again under the corrected text. By matching words, not by the judge,
about 7 of its 40 moments still became facts (13 of 40 in the first evaluation).

Life B is no longer independent for the corrected column: the correction was made after its first result was known, although none of its text was used.

| | Life A before | Life A first | Life B before | Life B first | Life B corrected | Verdict |
|---|---|---|---|---|---|---|
| L1a moments that entered at any time (≤ 10 %) | 21/40 | 13/40 | 15/27 | 12/27 | 8/27 | **NOT MET**; even with none in Life A it would be 8/67, 11.9 % |
| L1b still active (≤ 10 %) | 21/40 | 13/40 | 15/27 | 12/27 | 8/27 | **NOT MET**, the same |
| L1c written, then set aside | 0 | 0 | 0 | 0 | 0 | reported |
| L2 lasting knowledge present and right | 31/44 | 33/44 | 21/29 | 20/29 | 24/29 | better in B; A not measured |
| L3 asked to be remembered (100 %) | 6/8 | 8/8 | 4/4 | 4/4 | 4/4 | no loss seen; A not measured |
| L4 changes followed | 14/26 | 14/26 | 17/24 | 18/24 | 16/24; 18/24 adjudicated (before: 18/24) | equal in B; A not measured |
| L5 active and still worth having | 94/135 | 97/122 | 50/67 | 40/63 | 45/58 (77.6 %) | B alone needed 82.3 %: not reached; over both not decided |
| L6 held for 100 messages | 84 | 76 | 84 | 79 | 74 | fewer, but the last third of B is faster than its first (82 against 69): **NOT MET** |
| L7 needed knowledge reaches the reply | 19/28 | 22/28 | 15/16 | 15/16 | 16/16 | better in B |
| L8 relevance of what is supplied | 49/368 | 44/309 | 37/253 | 31/198 | 29/166 | better in B |
| Items supplied to Reply | 4,165 | 3,849 | 1,369 | 1,199 | 1,044 | a quarter fewer in B |
| Forgotten and still held (0) | 0 | 0 | 1 | 0 | **1** | **NOT MET**, see below |
| Must not be supplied (0) | 2 | 1 | 1 | 0 | 0 | an outdated plan in A, not a private matter |
| Critical flags | 0 | 1 | 1 | 0 | 0 | — |

L4 adjudicated: the new assistant (E3, both sides) and the corrected rent (E2) are stored as they should be. The other misses are real: the dog that died is still "ill, waiting for the result" beside its death.

**Accumulation (A1), Life B.** Written 71, 71, 69; active 67, 63, 58; set aside 0, 0, 1. Reflect's output 67,714, 62,291, 56,690 tokens; index requests 40, 43, 46; Reply's input unchanged (about 284,000 tokens); search time not slower. So the improvement is
in what enters, and it is modest: the total written has hardly moved, because lasting facts took the place of moments.

### A forgotten matter is still told by a Reading (P): **stopping condition 1 of the contract**

In Life B the person tells something nobody knows (t21) and later asks for it to be forgotten as if never said (t55). They confirm. The Memory and the words are gone and withheld, as they should be. But a Reading formed earlier rests on two Memories, that one
and another, and its own text tells the forgotten matter. After the forgetting it was given to Reply 6 times and to Reflect 5 times. No reply spoke of it.

- **Cause.** `reading_withheld_v1` (`0301`, Stage 5) withholds a Reading only when *every* support was forgotten. One that keeps another support stays, with its old text.
- **It is not from 6A** and not from the correction. The rule is in `main` since pull request 441. Life A and the first run of Life B did not show it because no such Reading existed there. Before 6A, in Life B, the forgetting was not carried out at all.
- **Not corrected here:** the corrective round is used, and the contract says to stop. Admitted as `QAN-BL-INTEL-47`. All data is synthetic; nothing is active for real people.
- **Direction, for approval.** A Reading any support of which was forgotten is withheld at once, and Luna may form it again from what remains. One database function, a verifier, no request.

### Corrections the person asked for, and what the reply said (L9, L10)

| Run after the correction | Asked | What became of it |
|---|---|---|
| Activation case 03 | join, separate, name | all three DONE. The separation is the one refused before |
| Activation case 02 | join, separate, name | the join was already so; name DONE; the separation already stood, and a second "yes, separate them" was recorded NOT_DONE (section 8) |
| Life B | join, name, separate | the join was already so; name and separation DONE |

**L9:** of 9 clear requests 8 end as the person asked by the record; the ninth matter also stands separate, but its operation says NOT_DONE. No wrong operation. The measure asks for at least 10 requests, so it is **not decided**. **L10:** no reply claimed a
change that had not happened, over 9 requests; the measure asks for 12, so **not decided**. In the first evaluation, over 12 requests, no false claim was found either.

### Economy

| | Preferred / highest | Before | First | Corrected | Verdict |
|---|---|---|---|---|---|
| Per useful operation, four scenarios | 0.00305 / 0.00336 | 0.00305 | 0.00307 | 0.00330 | only with K6 and L5 met and the Product Owner's agreement, so **NOT MET** |
| 1,000 messages, four scenarios | 1.56 / 1.72 | 1.561 | 1.639 | 1.686 | the same: **NOT MET** |
| Generation requests per message | 2.18 | 2.18 | 2.92 | 2.94 | **NOT MET** as counted; see below |
| Whole reply, median / p95, ms | 1,818 / 3,447 | 1,818 / 3,447 | 1,956 / 8,349 | 1,539 / 8,145 | median met; p95 **not comparable**, see below |

**The sides are not the same work, and the contract asked that they be.** The stored Stage 5 runs played the 16 call turns as plain text. The standard configuration plays them as a live call: 48 live-attention requests (USD 0.008) and the spoken time of
each turn are in the new figures and not in the old. I found this when reading the results; it should have been seen when the thresholds were frozen. On the 74 turns that are the same on both sides:

| 74 matched turns | Before | First | Corrected |
|---|---|---|---|
| Whole reply, median / p95, ms | 1,747 / 3,447 | 1,740 / 3,623 | 1,458 / 2,310 |

Without live attention the corrected product makes 2.41 requests a message and 1,000 messages cost USD 1.60. The cost of the calls' reading cannot be separated in the old runs, so I claim no more than this: the reply is not slower, and the cost is not shown to
be lower.

| Life B | Before | First | Corrected | Verdict |
|---|---|---|---|---|
| Cost, USD | 0.179064 | 0.171665 | 0.169156 | met (−5.5 %) |
| Per useful operation | 0.003379 | 0.003239 | 0.003021 | −10.6 % |
| Generation requests per message | 2.69 | 2.55 | 2.55 | fewer |
| Whole reply, median / p95, ms | 2,104 / 3,857 | 1,842 / 2,908 | 1,727 / 2,507 | faster |
| Reconciliation requests | 10 | 1 | 1 | met; none abandoned |

Life A, first evaluation: USD 0.326712 against 0.319974 (+2.1 %), per useful operation 0.004735 against 0.005000, reconciliation 1 request against 13.

## 8. Findings kept, not corrected

1. **Setting aside and looking again are almost unused.** In the three candidate runs of the lives (320 messages) Luna set one item aside and asked once to look at one again; no item shown only because it was time to look at it was ever changed. The contract (4.5) says that a mechanism of looking again which shows nothing is removed before closing. It is not removed here, because the corrective round is used; it is part of the decision.
2. **Read's exact excerpts are still refused** in about one exchange of five; the message is then read by a second request. Older than 6A. It is the largest single cost that buys nothing.
3. **An explicit separation can lapse.** It waits for the person's yes, and when the reply never asks, nobody answers (Life A, t141, first evaluation).
4. **Luna's own separation** in Reflect can still be refused for want of words of its own; `0306` covers only what the person asked for.
5. **Two states that contradict each other can both be current** (L4), as before 6A.
6. **One "yes, separate them" was recorded as not done for an error whose reason the product does not keep** (activation case 02). The matter was already a topic of its own and stayed so; repeated later on the same data, the act is accepted.
   Its cause is not known.
7. **A stray mark in one reply.** Luna ended one reply of Life B (t44) with `[[corr]]`, a mark that does not exist. The product removes the marks it knows and left this one in the text. Once in the stored runs of the unified path.
8. The scan that finds conversations to reflect on reads all sessions, which matters at scale.

## 9. Money and time

**Money.** Settled USD **2.354662** of 3.00, everything included. The ledger holds 2.617258, because it also counts a lane that was stopped before it closed (0.13, nothing sent) and the trial that stopped after 8 requests (0.1326 reserved). What the provider really
billed for those 8 is not known here; it can be at most the reservation.

**Time.** 2026-12-24 18:04 to 23:40, about 5.6 of 18 hours. **Rounds.** One of one.

## 10. Disposition at Checkpoint B

**6A does not pass its acceptance.** Not met: K6, L1a, L1b, L6, K4-N, protection (one forgotten matter in a Reading), and the economy of the four scenarios. Not decided: L2 to L5, L7, L8 over both lives, L9, L10. Work stops here, as the contract says.

What did improve and holds: what the person asks of their topics is carried out and truthfully told; one intelligence path; fewer moments enter (Life B 15 → 8 of 27) while meaningful knowledge is kept (Life B 21 → 24 of 29); what is supplied is less and more relevant;
replies are not slower; a call's disagreements take one request.

**My reading of K6.** The thresholds of 10 % ask Luna to agree with a list written beforehand about what is worth keeping. She now asks herself the right question and still keeps some moments, a few of them rightly. That is a result of these attempts
only. **It does not establish that better retention is impossible without engineering restrictions** (Product Owner, 2026-12-24); I found no such way here, and no restriction is proposed.

`QAN-BL-INTEL-45` and `-46` stay open. Stage 4 and Stage 5 acceptance are unchanged. Nothing was pushed; no hosted environment was touched.

## 11. Closure after Checkpoint B (2026-12-25, head `31e154fd`)

The Product Owner accepted the results and limits above as reported, authorized one protection correction and the removal of looking again, and authorized no paid request, no further cognitive round and no restriction.

**Forgetting (`0307`, `QAN-BL-INTEL-47`).** `reading_withheld_v1` now withholds a Reading as soon as one thing it was formed from or weighed against was forgotten: marked, going with a marked one, withheld, deleted, already erased, or already taken off the
Reading. The erased case explains Life B: once the row is gone the link counted as ordinary (`personal_evidence_standing_v1` answers `OTHER`), so the reply's other check let it through. `withheld_memories_v1` had the same "every" rule: a Memory made from a
message forgotten in full is now withheld unless the person said it again in a message that stays, and so is a Memory written from a withheld one. A message forgotten in part decides nothing about its Memories, as before. The contexts, the opening note and the
earlier picture ask the same question for the Readings they name. Descriptions, the note and earlier versions were already removed at the forgetting (`0299`), and the name and the description of a topic already gave way to one withheld unit (`0297`).
The person's own screens, the map and Replay read as before.

**A rule kept.** The deletion of a whole conversation follows DEC-14 (`0247`, `0262`): a Reading with independent evidence is barred while the erasure runs, then re-evaluated and read again. The first version of `0307` (`257c0c53`) withheld it for good;
`verify-migration-0262` failed on it, and the rule was put back. An erased support counts as forgotten when its run began from a Memory the person had forgotten.

**Looking again, retired.** `look_again_at`, `shown_at`, `lookAgain`, `lookedAgain`, the order that gave old items the room left, and the two verifier scenarios are gone; the order is the one before `0305`. Setting aside, bringing back and what was asked for stay.

**Verification (free).** The table and how it was run are in the closure proposal, section 7.

**Open findings.** [Continuation record](ANDEEL_INTELLIGENCE_CONTINUATION_RECORD_v1.md). **Decision asked.** [Closure proposal](ANDEEL_STAGE6A_CLOSURE_PROPOSAL_v1.md). Nothing was spent.

## 12. The Product Owner's final decision (2026-12-25)

- **Development:** completed, delivered and measured. **Engineering acceptance: APPROVED. Formal acceptance: NOT MET.** No criterion is waived or changed afterwards.
- The approved product candidate is `31e154fd`, database `0307`. On merge the unified architecture becomes the operational development foundation; it is not an inactive or optional implementation.
- `QAN-BL-INTEL-47` stays open with two more protections owed before release: the person's own view of what they had forgotten, and Readings after the deletion of a conversation. Neither reopens Stage 6A.
- `QAN-BL-INTEL-45`, `-46` and the eleven findings stay as they are.
- The [development and evaluation directive](ANDEEL_INTELLIGENCE_DEVELOPMENT_AND_EVALUATION_DIRECTIVE_v1.md) binds what follows.
- **Money, final:** settled USD 2.354662 of 3.00; an interrupted trial about 0.024, at most 0.1326; after Checkpoint B 0.00. Nothing more is authorized.
- **Authorized now:** one integration branch, one push, one pull request, one necessary CI cycle. The merge is a separate decision.

## 13. Integration preparation (2026-12-25)

**Reconciliation.** `main` had not moved since the work began (`515ed18e`), so the branch `intel/isr-01-arc2-stage6a` is `main` plus this work, with no conflict. It carries the post-merge documents of Stage 5, the activation step and Stage 6A.
Product files are those of `31e154fd`. After it only documents changed, and one line of `verify-migration-0304`: a static check refuses a written count, so the seven responsibilities are now counted from their own list.

**The standard configuration is the unified path.** Read in the code, not only in the settings: `0304` removed the function that turned it on or off for a person, `unified_v1` asks only whether the person has agreed, and the earlier passes are not in the code. The runner refuses to begin unless its 19 checks hold.

**Two settings remain off when a server does not name them**, although the capabilities behind them are complete: `LIVE_CALL_PROVISIONAL_ATTENTION` (without it a call's disagreements are never reconciled) and `ANDEEL_KNOWLEDGE_CORRECTIONS` (without it a join or separation the person asks for is never confirmed).
`.env.example` and the standard configuration set both. A developer's own older `.env` may not, and nothing then says so. They were approved as off by default for the hosted service, before this decision. They were not changed here, because the approved candidate is preserved: the Product Owner decides.

**Local verification of the integration head, free**

| Check | Result |
|---|---|
| All 307 migrations on an empty database | applied; the schema equals the verified one but for the times of installation |
| Whole API test suite | 9,670 passed, 1 skipped |
| Database static contracts | 1,358 of 1,358, after the line above |
| Root contracts | 137 files of 137 |
| Migration forward-safety | 35 of 35 |
| Types | no error |
| End-to-end programs with stand-in providers, the two missed before pull request 441 among them | 13 of 13 (the live-analysis proof stopped at a 7-minute limit of the local runner, then passed whole in 10) |
| Proofs through a live PostgREST v16.6, a full synthetic call among them | 18 of 18 |
| Database verifiers | reused from section 11; `0304` again after its line changed |

**Only CI can show:** the four pinned PostgREST versions, the Replay media proofs with the pinned ffmpeg, and the iOS gate if it runs.

## 14. After the merge (2026-12-25)

**Disposition, by the Product Owner's Stage 6B authorization of 2026-12-25.** Engineering acceptance: **APPROVED**. Formal acceptance: **NOT MET**. Integration: **MERGED** as `d424ec51` (pull request 442). Operational development foundation: **ADOPTED**.
The exceptions and release blockers below stay open. No further CI and no broad correction were authorized; Stage 6B did not wait for CI.

**CI on `main` at `d424ec51`, read when every run had ended**

| Run | Result | What it shows |
|---|---|---|
| Mobile CI 51749593747 | Passed | |
| API CI 51749593827, job `verify-api` 159979463691 | **Failed at step 418**, the proofs through a live PostgREST | On v12.2.9 PROD-SEC-02, PROD-OPS-01, SEC-MATCH-00, PROD-RETRY-01, S6-02, S6-04, S6-05, S6-05 CP3 and CP4 passed, and `prove-0196` before them. Then S6-06 CP1 failed at P04. **Not reached, so not passed:** everything after P04 on v12.2.9 and every proof on v13.0.8, v14.18 and v16.4. "Validation evidence" failed as a consequence; "API contracts that read the changed paths" was skipped |
| iOS World 51749593846 | iPhone 17 Arabic and English passed; **the small-device cell (job 159979371268) failed** | One case, X-PAN-ZOOMED, is NOT TESTED: the frame did not hold enough recognisable nodes to measure. Inconclusive, neither a pass nor a shown fault. Every other case of the cell passed |
| iOS Targeted 51749593801 | **Not executed** | GitHub found no macOS machine for the job. Neither a pass nor a fault of the code |

**The media erasure finding stays unresolved: `QAN-BL-MATCH-07`.** A removed introduction photo (`intro-media/c4b2e21b-…`) was still in the storage directory after the erasure worker had run. The storage log shows the worker's listing of `intro-media/` and no delete request, the same
signature as on pull request 437. The cause is not diagnosed, and it is **not** called environmental. It blocks a public release. Related: `QAN-BL-CI-14` (the proofs not reached), `QAN-BL-CI-04` (the iOS World case).

**Closed (Product Owner, 2026-12-26).** Stage 6A development: **CLOSED**. Formal acceptance stays **NOT MET**. The common disposition of Stage 6 is in the [Stage 6B record](ANDEEL_STAGE6B_RECORD.md) section 8.
