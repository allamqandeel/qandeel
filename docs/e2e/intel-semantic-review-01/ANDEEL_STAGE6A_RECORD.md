# ANDEEL — Stage 6A execution record

Status: IN PROGRESS. Contract: `ANDEEL_STAGE6A_INTEGRITY_RETENTION_EVOLUTION_EXECUTION_CONTRACT_v1.md` (v1.1, Product Owner authorization of 2026-12-24).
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
