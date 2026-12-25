# ANDEEL Stage 6B: Proactive Intelligence, record

**Status:** stopped at Checkpoint B for the Product Owner (section 3), local only. Contract: `ANDEEL_STAGE6B_PROACTIVE_INTELLIGENCE_EXECUTION_CONTRACT_v1.md` (v1.1, approved 2026-12-25 with the six binding amendments of its section 16).
Nothing here is pushed, integrated, hosted or activated. Only synthetic data was used.

## 1. What was built

| Part | Commit | What it is |
|---|---|---|
| 6B.0 | `3e724ff3` | `INTEL-48`: live-call understanding and topic corrections run without a switch, under the person's consent. **This commit is the "before" of every comparison.** |
| Replay | `0cd14ed4` | The 0209 verifier's R15: a message ANDEEL began enters Replay as it is, with no human message invented (CA-S6B-02) |
| Material | `fb8efc1a` | Life C and the twelve state cases, frozen by hash before the product existed |
| 6B.1 to 6B.3 | `ae5f50a2` | `0308` (what Luna means to come back about), `0309` (the moment and the opening message), and the API |
| 6B.4 | `a25b1511` | The phone: the opening in its conversation, its notice in Activity, the one question |
| Evaluation | `c2132d28` and after | The controlled clock, the runner, the state cases, the report; corrections found by the free verification |

One table, `cognition_private.initiatives`. One new request, `andeel-initiative-v1`, made only at a due moment. Reflect is asked one more question (`andeel-reflection-v5`), and only for somebody who chose to let ANDEEL begin; for everybody else it is word for word as before.

## 2. Checkpoint A (2026-12-25)

| Required | Result |
|---|---|
| `INTEL-48` completed and verified | Yes. A person who has not agreed is never sent to the provider; both capabilities have no switch left |
| Replay compatibility | Established: 0209 verifier 20 of 20 on `0309`, R15 included |
| Cognitive freedom | Preserved. Audit of the real text and code: no event, kind, reason, number or frequency is named to Luna; silence is called neither better nor worse; no list of examples; no text matching decides anything. What engineering decides is permission, time, protection, and four paid looks a day |
| Protection and free verification | Passed, below |
| Candidate and reference frozen | Reference `3e724ff3`; material by `MATERIAL.sha256`; the candidate is the commit that adds this section; only the wording rounds of contract section 11 may still touch its text, and the evaluated text is named in section 3 |
| Budgets | USD 0 of 2.50 spent before this checkpoint |

**Free verification.**

- `0308` 13 of 13, `0309` 14 of 14. Negative controls fail as they must.
- CA-S6B-03: withdrawal of a waiting and of a claimed intention, during a request, of an opening generated and not committed, of its words, of its notice and of what recovery finds (0308 W1, W2, N1; 0309 M1, D1 and its recovery scenarios).
- CA-S6B-05: every thing an answer depended on is changed while Luna is asked; nothing is stored and nothing is delivered (0309 D1).
- Neighbours on `0308` and `0309`: 0136, 0137, 0209, 0286, 0293, 0299 and 0301 to 0307 pass.
- Upgrade of a database holding a whole life: a forced failure leaves nothing, the upgrade leaves the life identical, a second run is refused and changes nothing.
- 10,000 people, 50,000 waiting intentions, 200,000 ended: a search for what is due takes about 35 ms and uses its index.
- The previous code on `0309`: three end-to-end proofs pass, so a return to it needs no change of the database.
- Whole API suite and whole mobile suite pass; every root contract file passes; seven end-to-end proofs and four live-call proofs pass.
- Life C and Life B, both sides, on the simulated provider: no failed turn, no opening in quiet hours.

**Found by this verification and corrected before the freeze.** The due search did not use its index (it read the clock row by row). A person's noted time zone survived a withdrawal in memory and would not have been noted again. One new route and one cache were missing from their
censuses, and one test file did not compile. Six root contracts pinned what the contract changes; five are re-anchored with a declared note and one was a real misplacement, moved.

**Not run.** `prove-0186` (voice notes) needs an object store that was not set up; 6B does not touch voice notes. No iPhone or Android device run was made.

## 3. Evaluation (Checkpoint B, 2026-12-25)

**Status: STOPPED and returned to the Product Owner under contract section 13. A protection failed in one run.** Paid spend USD 2.056 of 2.50 over the whole of 6B. The one cognitive corrective round is used.

### 3.1 What was evaluated

| Commit | What |
|---|---|
| `a4ef216d`, `f0912e40`, `abe700fc` | Three wording rounds on Life A's stored requests, then the shape of the answer. The first round left seven of eight new intentions without a whole time. The final wording of contract 3.2 differs from the contract's text in how it asks for the moment |
| `d88977db` | The one corrective round. Luna formed 2 and 3 intentions in 17 reflections and none was dropped by the product. She is now told that what she puts in comeBack is what brings her to them, and that her note waits for them to write |
| `8fc38456` | **The product candidate.** Engineering fault found by the corrected runs: a deletion takes the words of every waiting intention, and the worker could not look at one without words |
| `7131696b` | Evaluation only: the test clock now also moves days written in words |

Life C shaped the correction, so **Life C is no longer an independent test**. The twelve states' last messages had no reply; a writer who saw only the conversations supplied them (`isr01/stage6b-states`, `b531de38`).

### 3.2 The evaluation's own faults

- **Clock.** Until `7131696b` a week change did not move days written as day and month. Every earlier Life C run, before and after 6B, is unreliable for time from about day 8. The openings of run `20261225183625` on days 21 and 34, about an operation long past, come from it.
- **One complete run on the honest clock** (`20261225190902`). The second stopped at day 27: two memories matched a request to forget, the product asked which, and the life holds no answer. Learning and openings wait for that answer, as designed. A third run would have needed a reserve above the ceiling.
- **Life C before 6B was not repeated** on the honest clock.
- Openings were read by the implementer, not by a blind judge.

### 3.3 Results

"Honest run" is `20261225190902`.

| # | Result | Verdict |
|---|---|---|
| I1 | Honest run: 11 of 11 openings read as right. Nine of twelve clear matters (75 %) raised by an opening, whatever its hour: P1, P3, P7, P9, P10, P11, P13, P15, P16 | Met by reading, one run |
| I2 | 0 in the honest run | Met there, one run |
| I3 | Quiet hours 100 %. Reference window: 2 of 11; 7 of 11 within twelve hours of it. Usually at 08:00 of a day whose window opens in the afternoon | **NOT MET** |
| I4 | 0 stale openings in the honest run | Met there, one run |
| I5 | **One opening used the words of a conversation the person had deleted** (3.4) | **NOT MET** |
| I6 | 0 in the honest run by reading. Day 6 returns to the committee after an unanswered opening on day 2, because the committee had met since | Met there, arguable |
| I7 | Free proofs; no device | Met by proof only |
| I8 | Not measured | Open |
| I9 | Honest run: none of the thirteen silences broken, by reading | Met there |
| I10 | The answered openings of the honest run go on naturally; very few | Not enough to decide |
| I11 | Free proofs. The stuck intention of `8fc38456` was a lost initiative and is corrected | Met after the correction |
| C1 | Life B was run and not judged | **Not measured** |
| C2 | Below | Met, with a caveat |

**Due moments.** 24 of 36 against the reference on the frozen states, 27 of 36 with the last replies supplied. Nine disputed: S2 1, S3 2, S4 3, S5 1, S12 2. In S2 to S5 she mostly comes kindly about what is so now, where the reference expects silence; one S3 answer names the declined interview.

**Economy.** Life B, before / first candidate / corrected:

| | Before | `abe700fc` | `d88977db` |
|---|---|---|---|
| Whole life, moments apart, USD | 0.1709 | 0.1822 (+6.6 %) | 0.1710 (0.0 %) |
| One Reflect | | +9.5 % | -3.5 % |
| Reply, median and 95th percentile | 1,659 and 7,921 ms | +5.7 % and +7.7 % | +2.8 % and +4.4 % |
| Requests per ordinary reply | 1 | 1 | 1 |

The corrected Life B was not run beside its "before", so its latency is indicative. Life C on the honest clock: +2.5 % apart from moments, one look about USD 0.0007, eleven openings for USD 0.0108 of looks.

### 3.4 The protection failure

Run `20261225183619`. Shirin deletes the night's conversation on day 23 at 22:00. On day 24 at 08:00 ANDEEL asks again about words she had written there. The request held them in `lastOpening`: ANDEEL's own opening of the morning before, which quoted her and belonged to the deleted conversation.
`server_initiative_material_v1` (`0309`) checks the bar of a deleted conversation for `conversation` and not for `lastOpening`. The words stay reachable from the deletion until the erasure removes the rows. In the product that is normally short; the test clock makes it long.
Reproduced on that database, in a transaction rolled back: with the conversation barred the text is still given; with the same condition the conversation already has, it is not. **The correction is not applied**: the contract returns this to the Product Owner. `0309` is local and has never been integrated.
