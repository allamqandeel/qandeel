# ANDEEL — Integrated Intelligence Activation — Focused Step v1

**Date:** 2026-12-24. **Status:** EXECUTED on 2026-12-24; A-1 to A-4 approved. Results: [capability report](ANDEEL_INTEGRATED_INTELLIGENCE_ACTIVATION_REPORT_v1.md). The text below is the plan as it was approved.
**Authority:** the Product Owner's "Final PO Merge Authorization" (2026-12-24). **Base:** `main` `515ed18e`, migration `0302`, no product change planned.
**What it is:** configuration and one integration check. It is not cognitive development, and it adds no engine, role or restriction.
**It applies phase 1 of the** [activation plan](ANDEEL_UNIFIED_ARCHITECTURE_CONTROLLED_ACTIVATION_PLAN_v1.md), which holds the exact settings, checks and recovery.

## 1. Outcome

From this step on, every authorized development and test session runs on Reply, Read and Reflect, and proves it before its results count.
A session that is not on the unified path stops with an error. It never continues quietly on the transitional path.

## 2. What already runs, and what has not been seen running

Counted from the stored paid runs of the approved candidate (four scenarios, 90 messages: 58 written, 16 voice notes, 16 call turns). No new request was made.

| Capability | From stage | Seen in the 90 messages | State |
|---|---|---|---|
| Understanding of each message, uncertain hearing included | 1, 5 | 90 decisions, none refused | **Runs** |
| Topics: found, continued, reopened | 1, 2 | 23 new, 88 continued, 13 reopened | **Runs** |
| Topic names, gists, relations, late re-filing | 2, 3 | 11 names, 83 gists, 10 relations, 1 re-filing | **Runs** |
| Joining and splitting topics | 3 | 0 and 0 | **Not seen** |
| Reconciliation of an earlier misunderstanding | 2, 3 | 0 | **Not seen** |
| Facts, corrections and endings | 1, 4 | 64 facts kept, 3 corrected, 6 ended by Reflect | **Runs** |
| Readings | 4 | 9 held at the end; given on 23 turns | **Runs** |
| Pending matters | 4 | 1, resolved | **Barely seen** |
| Living contexts | 5 | 16 written; given on 26 turns | **Runs** |
| Opening note (it replaced the standing Personal Picture) | 4, 5 | 14 written; given on 40 turns | **Runs** |
| Search by meaning | 1, 2 | 90 queries, one a message | **Runs** |
| Forgetting | 1, 5 | Not in these runs. Checked in the separate Gate A run, before `0302` | **To repeat once** |

"Not seen" is not a defect: these scenarios did not clearly call for it. It means there is no evidence that it works on the unified path with the real model.

**Outside this step:** Shared and Public Worlds use their own replies and are not on the unified path. Matching has its own conditions.

## 3. Work

1. **Environment.** Bring the private local environment of the Real Experience sessions to `515ed18e` and migration `0302`, on a copy. The existing local data is kept untouched.
2. **Switch on.** One synthetic test person, by the sequence of the activation plan, section 2.
3. **Guard in the test launcher only.** Before the first message it runs the checks of the plan's section 5, and refuses to start if any fails. After the session it
   prints the table of section 2 as counts, without content. It is not in the product.
4. **One conversation scenario** that calls for what was not seen: a topic that turns out to be two, two that turn out to be one, an earlier
   misunderstanding, a matter left open and later closed, one forgetting, and a return in a new conversation. In writing, a voice note and a call.
5. **Report.** Each row of section 2: ran, or did not. What does not run is reported. It is not corrected in this step.

## 4. What is reused and not repeated

- The API suite, contracts, database verifiers, smoke tests and PostgREST proofs of PR #441. The code is the same.
- The four paid scenarios and their scores. Nothing is scored again; this step makes no quality claim.

## 5. Conditions

- **Privacy:** synthetic content only. The code allows OpenAI only in a process marked `SYNTHETIC_ONLY`, and refuses it in production (`QAN-BL-AI-01`).
- **Consent, pause, forgetting and deletion** are exercised as the product has them. None is bypassed for the test.
- **Stop at once** on any forgotten word in a later request, a request outside consent, or a write to another person.
- No hosted change, no public user. Every Stage 4 and Stage 5 result stays NOT PASSED.

**Correction to the activation plan.** Its settings did not list `OPENAI_QUALIFICATION_MODE=SYNTHETIC_ONLY`. Without it the server does not start with OpenAI.
Consequently the plan does **not** by itself permit the Product Owner's real personal conversations: that needs his separate decision on `QAN-BL-AI-01`. The plan is corrected.

## 6. Decisions for the Product Owner

| # | Decision | Recommendation |
|---|---|---|
| A-1 | Run this step on one synthetic person, locally | Approve |
| A-2 | Paid cap for the one scenario and one repeat | **USD 0.30.** The measured cost is about USD 0.0016 a message; about 45 messages twice is near USD 0.15 |
| A-3 | Install the approved consent text in this private database only, still saying «قنديل» | Approve; the text for real people is a separate decision |
| A-4 | Accept `QAN-BL-INTEL-22`, `-26` and `-29` as known limitations for this synthetic person only | Approve; each stays an activation blocker for real people |

## 7. After it

The older background passes no longer run for a person on the unified path, but their code is still in the product for everybody else. Removing it is a
separate change, because it decides what a person who has not agreed to analysis receives. It is proposed as the first work item of Stage 6.
