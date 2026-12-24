# ANDEEL — Integrated Intelligence Activation — Capability Report v1

**Date:** 2026-12-24. **Status:** EXECUTED, local only. **Authority:** the Product Owner's "Integrated Intelligence Activation — PO Authorization".
**Scope:** one synthetic person at a time, disposable local databases, OpenAI under `SYNTHETIC_ONLY`. No hosted change, no CI cycle, no product code changed.

## 1. Result

- **The unified Reply, Read and Reflect is now the standard configuration.** A development run uses it unless another is asked for by name, and refuses to send
  the first message unless all 23 checks hold.
- **Most Stage 1 to 5 capabilities work on it.** Three gaps were found. The main one: **joining two topics when the person asks does not work.** Luna
  understood it every time; a form check in the code refused it.
- **Cost:** USD 0.108667 of 0.30, 248 requests, 58 messages.

## 2. Capability matrix

### Operational, demonstrated before this step (4 scenarios, 90 messages; reused, not repeated)

| Capability | Evidence |
|---|---|
| Understanding of each message; uncertain hearing | 90 decisions, none refused |
| Topics found, continued, reopened | 23, 88, 13 |
| Topic names, gists, relations, late re-filing | 11, 83, 10, 1 |
| Facts, corrections, endings | 64 kept, 3 corrected, 6 ended |
| Readings; living contexts; opening note | Given on 23, 26 and 40 turns |
| Search by meaning | 90 queries, one a message |

All of these ran again in this step.

### Newly demonstrated here

| Capability | Evidence |
|---|---|
| Reconciliation after a live call | 10 disagreements opened; 9 kept the final understanding, 1 adopted what was heard live. It moved the call's opening sentence to the topic it introduced |
| Live attention during a call | 20 evaluations over 7 call turns; 19 subjects noticed, 2 confirmed |
| The person names a topic | «ورشة شبرا» kept as their own name, in 2 of 3 attempts. The third was refused by the form check of section 3 |
| The person says a message is not part of a topic | Applied at once, 1 of 1 |
| Forgetting on the final candidate (`0302`) | Confirmed; 10 passages followed through the 88 requests sent after it; none carried them. Asked later, ANDEEL did not know it |
| Separating a matter, as a result | The quarrel with the brother ended in a topic of its own, both times. Reflect moved the messages; the person's own request was not what did it (section 3) |

### Superseded by the unified architecture

| Earlier | Now |
|---|---|
| Standing Personal Picture | The opening note |
| Reading-formation pass after a conversation | Reflect |
| Topic consolidation and stewardship passes | Reflect. Consolidation remains only for live-call reconciliation |
| Memory capture after each reply | Read and Reflect |
| Switch `ISR_ACTIVE_KNOWLEDGE` | Nothing reads it any more |

### Inactive or unavailable

| Capability | State | Exact cause |
|---|---|---|
| **Joining two topics at the person's request** | **UNAVAILABLE** | Section 3, finding 1 |
| **Confirming a separation the person asked for** | **FAILS IN PRACTICE** | Finding 2 |
| **Joining topics on Luna's own judgement** | **BLOCKED IN PRACTICE** | Finding 3 |
| Pending matters | AVAILABLE, warranted, not used | A bank's answer and a price were awaited. Neither was marked as open by Reflect. ANDEEL still listed what was unsettled when asked, from its ordinary knowledge |
| Splitting on Luna's own judgement | AVAILABLE, not observed | She used re-filing instead, which gave the same result |
| Shared and Public Worlds | NOT ON THE UNIFIED PATH | They use their own replies |
| Matching | OUTSIDE | Its own conditions |

## 3. Findings

1. **A right answer is refused for one extra field.** For "these two are one topic" Luna named both topics, with certainty, and also listed the message that says so.
   `validateTopicCorrection` requires that list to be empty for this kind, and refuses the whole correction (`CORRECTION_MALFORMED`). It refused 2 of 2 recorded
   attempts, and a third, earlier, whose form was not recorded. ANDEEL nevertheless told the person that the topics were joined.
2. **The person confirms before being asked.** The separation is recorded after the reply is already written, so the question can only come with the reply after it.
   The person confirmed in between. That clear "yes, separate them" was refused (`CORRECTION_ANSWER_NOT_ASKED`); the question was then marked as asked, and expired at the next message.
3. **The 24-hour rule of Stage 3.** Luna may not join a topic that was new or revised in the last 24 hours. Reflect works minutes after the conversation, so nearly every
   topic it speaks of is refused, and not kept for later. She proposed a change twice here and was refused twice (`STEWARDSHIP_STABILITY_WINDOW`). In the four earlier paid runs,
   46 of the 52 topics touched were in that state.
4. **Correcting something that had ended brings it back.** "Waiting for the bank" had ended when the bank agreed. When the person corrected the amount, both facts were corrected,
   and the ended one lost its ended mark. Later ANDEEL said the bank's answer was still awaited, which was wrong. The reply had received the old fact, marked ended, and not the approval.
5. **Residue.** An `EPISODE` work row is still written at the end of a conversation for a unified person, and nothing takes it. Harmless; to remove with the old passes.

Findings 1 and 3 are engineering rules that override a sound judgement of Luna's. Under the cognitive-freedom directive they are presented, not changed.
All are recorded as `QAN-BL-INTEL-46`, and their correction is proposed as the first work of Stage 6.

## 4. The configuration

Stated once in `scripts/intel-semantic-review-01/standard/andeel-standard.cjs`, repeated in `.env.example`, tested to be the same.

- **Switches:** the four workers `on`; `OPENAI_QUALIFICATION_MODE=SYNTHETIC_ONLY`; embeddings by OpenAI; meaning search open; five minutes of silence before Reflect.
- **Two were missing from the activation plan and are added:** `LIVE_CALL_PROVISIONAL_ATTENTION=ON`, without which no reconciliation ever opens, and
  `ANDEEL_KNOWLEDGE_CORRECTIONS=on`, without which a separation is recorded and never confirmed. The second was found by the first paid conversation, which ran without it.
- **Person:** the approved text `COGNITIVE_ANALYSIS_V1`, the seven responsibilities `ACTIVE`, unified path `ENABLED`.
- **Instructions:** `andeel-personal-reply-v4`, `isr-01-interpretation-v10`, `andeel-reflection-v3`. Understanding and Reflect ran on `gpt-6-luna` with medium effort.

## 5. Requests and cost

| Role | Requests | USD |
|---|---:|---:|
| Reply | 57 | 0.010268 |
| Read | 67 | 0.067565 |
| Reflect | 10 | 0.024157 |
| Live attention, calls only | 20 | 0.001903 |
| Reconciliation, calls only | 12 | 0.004674 |
| Embeddings | 82 | 0.000101 |
| **Total** | **248** | **0.108667** |

| Conversation | Messages | USD | Head |
|---|---:|---:|---|
| 1. Capabilities: 25 written, 4 voice notes, 7 call turns | 36 | 0.072293 | `374c62b4` |
| 2. Topic changes, corrections switched on | 10 | 0.014366 | `741d84fe` |
| 3. The words of conversation 1 that failed, said again | 12 | 0.022008 | `a163370b` |

- About USD 0.0018 a message without the two call roles, against about USD 0.0016 in the earlier runs. The conversations differ, so this is not a measured increase.
- The call roles added USD 0.0066 for 7 call turns, close to USD 0.001 a turn. 8 of the 12 reconciliation requests found nothing new. This cost was not in the earlier economy figures.
- Stage 5 ledger after this step: USD 0.692416 of 6.00.

## 6. Limits

- One run of each conversation. Voice notes and the call ran through the product's own runtime with synthetic speech results, not with real audio.
- No quality score was computed. Stage 4 and Stage 5 formal acceptance stay NOT PASSED. `QAN-BL-INTEL-22`, `-26` and `-29` were accepted for this test only and stay open.
- CI on `main` at `515ed18e`, read once: iOS World gate and Mobile CI passed. API CI failed at the final live-PostgREST step, and its evidence record with it.
  The failing line was not isolated here. The iOS Targeted Gate was cancelled with no step run, so it proves nothing. Nothing was started again.
