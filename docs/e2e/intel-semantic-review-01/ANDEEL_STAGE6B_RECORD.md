# ANDEEL Stage 6B: Proactive Intelligence, record

**Status:** development **CLOSED — DELIVERED & MEASURED**. Engineering acceptance: **APPROVED WITH DOCUMENTED EXCEPTIONS** (Product Owner, 2026-12-26). Formal acceptance: **NOT MET**. Integration: **MERGED** as `f061b96b` (pull request 443). Production activation: **NOT AUTHORIZED**. The closing disposition is in section 8; the `INTEL-49` correction in force is in sections 6 and 7. Contract: `ANDEEL_STAGE6B_PROACTIVE_INTELLIGENCE_EXECUTION_CONTRACT_v1.md` (v1.1, approved 2026-12-25 with the six binding amendments of its section 16).
Nothing here is hosted or activated. Only synthetic data was used.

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

## 4. Closure proposal (2026-12-25, after the Product Owner's Checkpoint B decision)

Sections 3.1 to 3.4 stay as they were reported. No paid request was made after them: USD 2.056 of 2.50.

### 4.1 The protection correction

**Product candidate: `c1f51d77`** (`8fc38456` and the change of `0309`; `0309` was never integrated or hosted).

- `lastOpening` has the same bar as `conversation`: an opening whose conversation was deleted is not given, from the moment the deletion is asked.
- One neighbouring path was found and closed in the same function: an opening that stands in **another** conversation and rested on what was deleted or forgotten. `0308` already marks it (`WITHDRAWN`). It is no longer given as the last opening or as part of the conversation.

| Required | Evidence (free) |
|---|---|
| Deleted words cannot come back through an earlier opening | 0309 scenario R3, before any erasure has run, through the person's own deletion command |
| Related supply paths | R3 (another conversation), R2 (forgotten words inside an opening) |
| An answer generated and not committed | R3: `CHANGED`, nothing stored; D1 and D2 as before |
| Recovery, cached context, pending delivery | R3: the worker after a lost one is given the material without them; the worker keeps no cache; the notice is taken back and never holds what it is about |
| Unaffected knowledge stays | R3: what the intention rests on and their other conversations stay, and it is said |
| Luna can form an intention again | R3: a new one, from evidence that stands |
| Negative control | R3 fails on `0309` as evaluated, fails again with the neighbouring half alone removed, passes with the correction; the control also stands inside the scenario |

Also run: 0308, 0309, 0209 (Replay, R15 included), 0247, 0293, 0297, 0299, 0300, 0301 and 0307: ten of ten. Reflection, initiative and unified API tests: 184 pass. Upgrade of a database holding a whole life: a forced failure leaves nothing, the life is identical, a second run is refused.
**Not repeated:** the whole API suite, last run at `653c4f7c`. Since then `apps/` changed only in the initiative and reflection modules, whose tests are the 184 above. Integration CI runs it.
**Limit.** An opening in another conversation that repeats deleted words, but whose own sources stand, is not recognised. This is the rule for every ANDEEL reply: what was said is deleted with the conversation it stands in. Recognising it would need text matching, which is not permitted.

No model request, instruction, reasoning level, recurring work or index is added. The two conditions run only when a look is made.

### 4.2 Cognitive freedom audit

The correction changes one database reader. The text given to Luna for forming, looking and speaking is that of `8fc38456`. No topic, kind, reason, hour, number or frequency is named to her. No text matching, score or classifier exists on the path. What engineering decides is permission, sources that may be used, quiet hours, pause, calls, spacing, spending and integrity. **Preserved.**

### 4.3 Why 08:00

Eighteen openings in the two runs on the honest clock; thirteen at 08:00.

| Source | Finding |
|---|---|
| Luna's choice | For all thirteen the stored start is 00:00: she named a day, not an hour. The answer's own text is not kept, so this is read from the stored value. Where she named an hour (10:00, 18:00, 10:00, 12:00) she came at exactly that hour |
| Date to time | A date alone starts at 00:00 of that day (`local_moment_v1`) |
| Quiet hours | 23:00 to 08:00, the product's default. Nine of the thirteen were released by its end |
| Spacing limits | The other four waited 24 hours or 7 days from an earlier opening that was itself at 08:00 |
| Worker | Looks every 5 seconds; it adds seconds only |
| Test clock | Jumps to the next due moment; it adds seconds only and does not create the hour |

At 08:00 Luna is told the time and may wait. In the complete run she did so in 5 of 16 looks. So 08:00 is **her day, the engine's hour, and her second yes**. It is not a preference for the morning and not a clock fault. Contract row I3 stays not met against its reference; that reference is one evaluator's view of the right hour. Nothing was changed. A possible later improvement, a Product decision: a day without an hour could be told to her as such at the look.

**The limits in practice.** Four paid looks in 24 hours was never reached: at most 3, and it held nothing back. What postpones is the approved spacing:

- **24 hours:** 8 holds in the two runs.
- **3 in 7 days:** 5 holds. In the complete run it cost one opening: asking after her anaemia lapsed. In the second it delayed three openings by hours to about a day and the one on Hanaa's travel by days.
- **48 hours unanswered:** no hold.

### 4.4 Life B: ordinary conversation

Before (`20261225170553`) and after (`20261225180329`, wording of `d88977db`). Two independent readers, neither told which was which, order shuffled by conversation. No provider request. One run each.

| | Before | After |
|---|---|---|
| Conversations read as better (7 even) | 3 | 4 |
| Serious reply faults, of 80 messages | 4 | 4 |
| Minor reply faults | 21 | 22 |
| Needed facts supplied at the probed moments | 16 of 16 | 15 of 16 |
| Important current facts held rightly | 29 of 33 | 26 of 33 |
| Changes ending in the right state | 20 of 24 | 17 of 24 |
| Passing things held as lasting (lower is better) | 4 of 27 | 3 of 27 |

- **Understanding, continuity, relevance and naturalness:** no difference beyond chance.
- **Shared fault:** both replies misread "every Sunday" as "every day". The "after" run also stored it.
- **Knowledge and change over time:** three items lower on each count. The accepted Stage 6A run scored 16 of 24 on changes with a different judge, so this is within what the same product has shown. It is **not** evidence that nothing was lost.
- **Regression attributable to Stage 6B:** none identified, none excluded. Reflect answers one more question for somebody who allowed openings, so knowledge formation is where a cost would appear.

### 4.5 A forgetting that did not happen (older than Stage 6B)

In the "before" run Tarek asks that a matter be forgotten and confirms it. ANDEEL answers that it is forgotten. The Memory stays active and is given to two later replies. Four of nineteen stored lives take this path, with and without Stage 6B; in two the Memory is still active at the end. The code is Stage 5's and is already on main. It is outside this authorization, was not changed, and is admitted as `QAN-BL-INTEL-49`.

### 4.6 Final results against the contract

| # | Final |
|---|---|
| I1, I2, I4, I6, I9 | Met by the implementer's reading, in one complete run |
| I3 | **NOT MET** (quiet hours 100 %, reference window 2 of 11) |
| I5 | **NOT MET in the evaluation.** The cause is corrected and proven free; not measured again on a life |
| I7, I11 | Met by free proofs; no device run |
| I8 | Not measured |
| I10 | Too few cases |
| C1 | **Not established** (4.4); the frozen judge was not run |
| C2 | Met, latency indicative |

**Formal acceptance of Stage 6B: NOT MET.** Nothing is waived or redefined.

**Before and after.** Before 6B ANDEEL could not begin: 0 openings. After, on the honest clock: 11 openings in one life, all read as right, covering 9 of 12 clear matters. Due moments: 27 of 36. Limits of this evidence: one complete honest run; a second stopped at day 27; earlier Life C runs, "before" included, on a faulty clock; Life C shaped the correction and is not independent; the openings were read by the implementer.

### 4.7 Outstanding

- **Before general activation or release:** `INTEL-47`, `INTEL-49`, `INTEL-45`, `MATCH-07`.
- **At integration:** `INTEL-48` tombstone (done in `3e724ff3`), locators, this record's status, one CI cycle.
- **For the integrated experience:** I3, I5 on a life, I8, I10, C1, a device run, and the personal acceptance held in `INTEL-32`.
- **Noted, not changed:** while a forgetting question waits for the person's answer, openings and learning wait too.

### 4.8 Recommendation

Accept the engineering and keep it as the development foundation. Correct `INTEL-49` locally before the integration pull request, so that a companion that may begin a conversation does not begin it from something it said it had forgotten, and one CI cycle covers both.

## 5. Final disposition and the INTEL-49 correction (Product Owner, 2026-12-25)

Sections 3 and 4 stay as they were reported.

### 5.1 Disposition

| | |
|---|---|
| Development | COMPLETED: delivered and measured |
| Engineering acceptance | APPROVED (candidate `c1f51d77`) |
| Formal acceptance | **NOT MET**; no criterion is waived, redefined or changed afterwards |
| Integration | Pending: one later pull request and one CI cycle, by a separate decision |
| Production activation | NOT AUTHORIZED |

Once integrated, this architecture is the operational development foundation of Stage 7. It is not an optional or disabled path. Each person's consent, permission and communication controls stay binding. Provider spend of Stage 6B: USD 2.056 of 2.50, final. The correction below cost nothing.

### 5.2 INTEL-49: what failed

Luna understood the request in all four stored lives and asked about the right matter. The failure is in execution, in three steps:

1. The confirmation was opened with no stored Memory behind it. An empty list was treated as "nothing is stored".
2. The request that finds the forgotten words by meaning received the asking conversation and what had not been learned yet. It received neither the stored facts nor the older conversation the matter came from. It could not find what it was never shown.
3. The "yes" was recorded as `TARGET_NOT_FOUND` and answered as forgotten. Nothing else was deleted or withheld.

| Life | What was stored | What stayed |
|---|---|---|
| `20261224163448`, `20261225170553` (Life B) | The Memory, supplied to the asking reply, and a Reading that told it again | Both, and the older message |
| `20261224195254` (Life B), `20261225173046` (Life C) | No Memory of the matter | The older message |

**Inferred, not proven:** in the first two, Luna's mark most likely named the Reading, for which no Memory is offered to the question. The text of the mark is not stored.

### 5.3 The correction (`0310` and `forgotten-words.ts`)

- **She is shown what is stored.** The existing request also receives the stored facts and the earlier conversations, as far as its existing size allows. She names the facts, by meaning. No request is added.
- **What she names is forgotten.** On the "yes", the named facts, their source messages and what was derived from them go through the existing deletion and withholding, in one transaction. If a part fails, nothing is recorded and nothing is told.
- **Until it is found, nothing is given.** If the "yes" comes before the matter is found, everything stored before it is withheld from every model. The hold ends when the matter is found; then only the matter is gone. An answer that cannot be used keeps the hold and is tried again.
- **Unchanged:** how a request is recognised, when a question is asked, and the approved words of the answer.

### 5.4 Evidence (free)

| Required | Evidence |
|---|---|
| Actually forgotten, and at once | 0310 K1, K2, K3, K5 |
| No false success | K8: a failed deletion records nothing and says nothing; the retry of the same turn completes it |
| Reply, Read, Reflect, retrieval, initiative, cached context | K1 to K3 ask each door; 0307, 0308 and 0309 again |
| Interrupted, retried, refused | K4 |
| Unaffected knowledge stays; corrected knowledge is judged by its present text | K1, K2, K6 |
| Consent, budget, ownership | K7; account erasure Z1 |
| Negative controls | N1 (the request as it was given before) and N2 (without the hold): the matter comes back in both |

**Two stored lives asked again on copies,** with Luna's answer simulated:

| | Before | After |
|---|---|---|
| `20261225170553`: the Memory, the Reading, messages still telling it | 1, 1, 3 | 0, 0, 0 |
| The same: other facts lost, of 53 | 0 | 0 |
| `20261225173046`: messages still telling it | 1 | 0 |
| The same: facts and Readings lost | 0 | 0 |

The other two lives stand on an earlier draft of the database and were not asked again; their two shapes are the two above.

### 5.5 Limits

- **The real model was not asked.** The wording of the finding request changed, no spend is authorized, and Luna's answer was simulated. If she names nothing where something is stored, that fact stays. This is held under `QAN-BL-INTEL-47`, whose exit already needs a real conversation.
- A fact that holds the matter together with something else is deleted whole when she names it.
- Earlier conversations beyond the request's size are not shown to her.
- While the matter is being found, the person's own list may still show the fact. Models do not receive it.
- A false "forgotten" recorded before `0310` is not repaired backwards. Only synthetic lives hold one.
- The request is larger: about 32,000 to 35,000 characters in the two lives, against under 1,000. It is made only when something is to be forgotten.

### 5.6 Cognitive freedom

No keyword, fixed phrase, category, classifier, score or conversational limit was added. Luna decides by meaning what the matter is; the database carries it out. The wording of Reply, Read, Reflect and the moment is unchanged.

### 5.7 Kept for later, not changed

- **Day and hour, and the operational limits:** `QAN-BL-INTEL-50`, with the measured evidence.
- **Unfavourable and inconclusive findings** stay in force: 11 openings covering 9 of 12 clear opportunities in the complete Life C run; the reference window (I3) not met; the protection failure, corrected locally; the faulty earlier clock; Life C no longer independent; ordinary-knowledge non-regression (C1) not established; the economy and latency measures.
- **Comparisons owed:** 6A and 6B before and after, Stage 6 as a whole, Stage 7, and the whole program from `87219b70` to the end of Stage 7 ([directive](ANDEEL_INTELLIGENCE_DEVELOPMENT_AND_EVALUATION_DIRECTIVE_v1.md)). Their material and traces are kept.

### 5.8 Integration readiness, run once (2026-12-25)

| Check | Result |
|---|---|
| API tests | 9,705 pass, 1 skipped |
| Root contracts | 1,994 pass |
| Mobile tests | 4,914 pass, 3 skipped |
| Database static contracts | 1,358 pass after one correction |
| Type checks (API, scripts, mobile) | Clean |
| Every database verifier of the API CI | 301 of 308 at first; the seven were corrected or explained below and pass |
| Upgrade of a database holding a whole life | A forced failure of `0308`, `0309` or `0310` leaves nothing; the life is identical; a second run is refused |
| Historical Replay | `0209` (R15) and the Replay verifiers pass; `0310` touches no Replay object |

**A defect of Stage 6B found by this run and corrected.** `0308` edits the function that saves the activity settings. A comment at the end of its edit swallowed the next assignment, so a change of **shared alerts** was not saved for a person who already had settings. `0308` was never integrated or hosted; it is corrected in place. A permanent test in the 0308 verifier fails on the former text and passes now.

**The other six.** `0133` needs `psql` on the path of the development PC. `0150`, `0194`, `0195`, `0196` and `0207` hold declared lists that did not yet know `0308` to `0310`. `0279` compared the edited settings function with its former text; that comparison found the defect.

**One weak test corrected.** 0309 D1 called a deletion function that does not exist and fell back to a direct change of the row. It now uses the real deletion command.

After the correction of `0308`, the verifiers that use the activity settings, the seven above, 0308, 0309 and 0310, the static contracts that read migrations and the upgrade were run again. The remaining verifiers, the API and the mobile tests were not. Not run: a device, the real model, CI.

## 6. INTEL-49: the final correction, option A+ (Product Owner, 2026-12-26)

Section 5 stays as it was reported. Its sentences on the hold, the retries and the answer (5.3, 5.5) no longer describe the code.

### 6.1 What the review found in the first correction

- **The hold could be endless.** Everything stored was withheld until the finding succeeded, and the finding was tried again without a limit. After 40 simulated failures nothing had been given back.
- **"Forgotten" was said too early.** The answer to the "yes" said it whether or not anything had been found or done.
- **Stored knowledge could be left out.** Conversation could fill the request, so a stored fact was never shown to Luna, and her silence was then taken for "nothing is stored".

### 6.2 What it does now

| Matter | Now |
|---|---|
| **What Luna reads** | What ANDEEL keeps comes first (facts, its understanding, topic and context names, intentions to come back), then the conversations. When one request is not enough, she reads further parts. Each item is read once |
| **What is given back** | An item she has read and did not name returns at once. An item she named is forgotten at once. An item she has not read stays withheld. Nothing else ends the hold: no time and no number of tries |
| **Retries** | Five failures in a row, over about 15 minutes, each with a smaller request; then the operation rests and no request is sent on its own. It stays recorded as unfinished |
| **Recovery** | One try when the person writes, at most hourly and 12 in all; at once when they ask for a forgetting again; or by a server command. After the 12, only the last two remain |
| **What the person is told** | "Forgotten" only when it is finished and something was found. Otherwise: still under way, or not found. If it finishes, or comes to rest, after the answer, the next reply is told once |
| **Meanwhile** | New messages are learned and understood. What rests on nothing withheld is given, reflected on and brought up. Reflect and initiatives wait as a whole only while a try is under way, about 15 minutes at most |
| **Caches** | The person's caches in the process are emptied at the "yes" and after every part |

A long history is not read whole on every request. For a question that pointed at nothing, up to four parts are read. Older conversations left after that stay withheld and are read when the person returns to them.

**Changed:** `0310` (corrected in place; never merged or hosted), `forgotten-words.ts` and its worker loop, the memory-control answer, two cache purges, their tests, the 0297 and 0310 verifiers, and three declared lists. **Not changed:** the instructions of Reply, Read, Reflect and the moment. The finding request alone has a new wording (`andeel-forgotten-words-v3`).

### 6.3 Evidence (free)

| Required test | Where |
|---|---|
| 1. A clearly identified matter | 0310 K1, K5 |
| 2. Confirmed first, identified after | K2, A5 |
| 3. Repeated failure and timeout | A2; control: the unlimited tries |
| 4. Interruption and restart | K4, A3 |
| 5. She names nothing although it is stored | A4; control: the former report says FORGOTTEN while the fact is active |
| 6. Stored knowledge left out | A1, K7; control N3 |
| 7. Unaffected knowledge returns | A1, A3, K2 |
| 8. Withheld after every try is used | A2 (400 days later, all 12 tries used); control in A3: a hold that a limit ends gives the fact back |
| 9. True before and after | A4, A5, K8, and the unit tests of the answer |
| 10. Ordinary conversation meanwhile | A6 |
| 11. Reply, Read, Reflect, initiative, caches, recovery | K1 to K3, A6, A7; the orchestrator's unit test for the caches; 0307, 0308, 0309 again |
| 12. Ownership, consent, Replay, independent knowledge | A9, K6, K7, K8, Z1; the Replay verifiers |

N1 (the reading as it was) and N2 (no hold) bring the matter back.

**Two stored lives on copies, Luna's answer simulated by a rule:**

| | Before any correction | A+ |
|---|---|---|
| `20261225170553`: fact, Reading, messages still telling it | 1, 1, 3 | 0, 0, 0 |
| The same: other facts lost, of 53 | 0 | 0 |
| `20261225173046`: messages still telling it | 1 | 0 |
| The same: facts lost, of 45 | 0 | 0 |

**Checks:** 0310 22 of 22. All 308 database verifiers of the API CI have passed on the A+ schema: 303 in the common run; 0130, 0196, 0203 and 0238 when repeated with less running beside them (0203 measures the server's whole write log and passes alone); 0310 after its last change. After that change (an initiative also waits until the person was told that nothing was found) 0297, 0308, 0309 and 0310 were run again, not the rest. Database static contracts 1,358. Root contracts: three of the 138 files passed after their declared lists learned of `0310` and the new state. (Correction, section 7: two more had failed in that run and were not reported here; they pass now.) API tests of the ten areas touched. Type check clean. Upgrade of a database holding a whole life: a forced failure leaves nothing and the life is identical. Not run: mobile tests (no mobile change), a device, the real model, CI.

### 6.4 Computation and cost

- An ordinary conversation makes no additional request.
- **One forgetting:** one part in both lives, about 19,000 to 20,000 tokens (estimated from size), near USD 0.002 at the recorded list price. A part holds at most 48,000 tokens, about USD 0.005.
- **One that never succeeds:** about 96,000 tokens in the five tries and at most 72,000 in the twelve later ones, under USD 0.02 in all. Before, there was no limit.
- Provider spend of this correction: zero. Stage 6B stays at USD 2.056 of 2.50.

### 6.5 Cognitive freedom audit

- What belongs to the matter is Luna's judgement of meaning. No keyword, fixed phrase, category, classifier, score or importance rule was added.
- She is told that a part may not be the whole, so her silence covers only what she read.
- The numbers above bound computation. None of them decides that something is forgotten or may return.
- No ability outside forgetting was narrowed. The register has one new entry: an operation state that cannot be read is answered as unfinished.

### 6.6 Limits

- **The real model was not asked.** If she reads the right item and does not name it, it returns, and the person is told that nothing was found. `QAN-BL-INTEL-47` holds that conversation.
- **(Corrected in section 7.) When the question pointed at a known fact,** that fact is withheld at once, but another stored fact of the same matter may still be given until the finding ends. Older conversations beyond the first part are not read in that case.
- An understanding could be formed again from facts she did not name.
- If the very first part never succeeds, everything stored before the "yes" stays withheld until recovery. Not everything can be promised back.
- A person with a very long history keeps older conversations withheld after such a forgetting until they return to them.

### 6.7 Fixed copy as proposed (replaced: the approved words are in 7.4)

| When | Arabic | English |
|---|---|---|
| Not finished | «فهمت الطلب. ما زلت أكمل نسيان هذا الأمر، ولن أستخدمه حتى أنتهي.» | "Understood. I'm still working on forgetting this, and I won't use it in the meantime." |
| Nothing found | «لم أجد هذا الأمر فيما أتذكّره، لذلك لم أنسَ شيئًا. يمكن وصفه بطريقة أخرى لأبحث عنه من جديد.» | "I couldn't find this in what I remember, so I haven't forgotten anything. Describe it another way and I'll look again." |

The approved «حسنًا، نسيت ذلك ولن أعود إليه مرة أخرى.» is unchanged and is said only when it is true.

### 6.8 Status on 2026-12-26, before section 7

`QAN-BL-INTEL-49` is reopened: section 5 closed it too early. The free evidence meets its exit criterion; it stays open until the Product Owner accepts this correction and the copy. Engineering acceptance stands. Formal acceptance: NOT MET. No push, pull request or CI.

## 7. INTEL-49: one rule for every confirmed forgetting (Product Owner, 2026-12-26)

The Product Owner accepted A+ and asked whether the second limit of 6.6 was Luna's uncertainty or a supply path.

### 7.1 Finding

It was a supply path. The hold applied only when the "yes" stood behind no stored fact. When it was about one fact, the other facts were recorded as unread and still given to replies, Read and search by meaning; after the retries rested, without end. The distinction came from `0297`. In the stored synthetic lives one confirmed forgetting was of this kind, and its finding came before the "yes".

### 7.2 Correction

The distinction is removed from `0310`, together with the column that held it. Every confirmed forgetting now follows the rule of 6.2: with a question about one fact, with a question about none, and when the person names the fact and no question is asked. No table, no wording for Luna and no rule about meaning was added.

The fact the "yes" was about is still forgotten with the "yes". While the rest is not finished, the fixed answer says so, and ANDEEL's next replies are told that it is not done. When it is finished, they are told once.

### 7.3 Evidence (free)

| Verified | Where (`verify-migration-0310`, 25 of 25) |
|---|---|
| The "yes" first, about one fact; another fact of the matter is held | B1 |
| Reply, Read, search by meaning, Reflect, earlier messages, understanding, names, intentions | B1, each asked separately |
| Held after five failures, every later try and 400 simulated days | B1 |
| What is unrelated returns everywhere, also part by part; the matter goes after recovery | B1 |
| The person names the fact, with no question | B2 |
| What is told: not done, then forgotten | B1, B2 and the unit tests of the answer |
| **Negative control:** the former distinction put back | N4: the other fact, its message and its understanding are given again |
| Replay, ownership, permission, independent knowledge | K8, A9, K6, K7; the Replay verifiers |

A spoken request to forget still asks first; a unit test holds this.

**Checks run after this correction, only what it can affect:** the 58 database verifiers that touch forgetting, memory commands, what a model is given or the function lists (57 passed; `0262` passed after its re-declaration below; `0259` passed alone, 35 of 35, after it ran out of time in the common run); the 1,358 static database contracts; the 123 root contract files that read the changed files; 1,999 API tests (memory, unified path, conversation, reflection, initiative) and the type check; the upgrade of a stored life (a forced failure leaves nothing, the life is untouched). The other database verifiers and the mobile tests were not run again: their evidence from A+ stands.

**A correction to 6.3.** Two root contracts had failed in the A+ run and were not reported: `w3-mega-m`, which holds the cache line letter for letter, and `forward-safety`, which runs the other contracts on a copy and failed with them. The first is declared again with the new line. `0262` is declared again too: it runs in one transaction, where what is said after a forgetting had the same instant as what was said before it.

### 7.4 Copy Gate: approved fixed copy (Product Owner, 2026-12-26)

| When | Arabic, exact | English |
|---|---|---|
| The forgetting is not complete | «فهمت طلبك، لكن عملية النسيان لم تكتمل بعد.» | "I understood your request, but the forgetting isn't complete yet." |
| The matter could not be identified | «لم أتمكن من تحديد ما تقصده ضمن ما أتذكّره. يمكنك توضيحه لأبحث عنه من جديد.» | "I couldn't identify what you mean in what I remember. You can clarify it, and I'll look again." |

The Arabic is the Product Owner's. The English is its equivalent, prepared here. A unit test holds the Arabic letter for letter.

### 7.5 What it costs the person and the system

- A person who names a fact directly is now answered that the forgetting is not complete, because the rest is read right after. Usually this takes one request.
- Until each item is read, ANDEEL does not use what it knew before the "yes". What is said afterwards is learned as usual.
- A forgetting about one fact may now read older conversations too: up to four parts instead of one, each about USD 0.005 at most (estimate). An ordinary conversation makes no additional request.
- Provider spend: zero. Stage 6B stays at USD 2.056 of 2.50.

### 7.6 Disposition

`QAN-BL-INTEL-49` is **engineering-resolved**: its demonstrated execution and protection defects are corrected, each with a negative control. This is not an assurance that every forgetting finds everything that was meant. What remains, held under `QAN-BL-INTEL-47`:

- The real Luna was never asked with the final correction, and she may identify the matter wrongly. What she read and did not name returns.
- If the first part never succeeds, what was known before the "yes" stays withheld until recovery.
- Conversations beyond the four parts stay withheld until the person returns to them.
- An understanding could be formed again from facts she did not name.

Engineering acceptance: APPROVED. Formal acceptance: NOT MET. One push, one draft pull request and one CI cycle are authorized; the merge is not.

## 8. After the merge: Stage 6 closed (Product Owner, 2026-12-26)

| | |
|---|---|
| Stage 6A development | CLOSED |
| Stage 6B development | CLOSED — DELIVERED & MEASURED |
| Engineering acceptance | APPROVED WITH DOCUMENTED EXCEPTIONS |
| Formal acceptance | NOT MET |
| Production activation | NOT AUTHORIZED |
| Merge | `f061b96be1963fc4037c9c07861b6fcd87c87cd5`, pull request 443; parents `d424ec51` and the approved head `010c8f7a` |
| Tree | `da2f9c9a15ef8c1859fcc66092314470dc8bcbc9` on both `main` and the approved head: identical |
| Provider spend | USD 2.056 of 2.50, final; none for the correction or the merge |

### 8.1 Verification exceptions, on `010c8f7a`

Accepted for engineering integration only. None is a waiver of a product requirement or of a release criterion.

| Run | Result | What it shows |
|---|---|---|
| Mobile CI 51882785816 | Passed | Android and iOS builds and both simulator smoke tests |
| API CI 51882785867 | **Failed at one step**, the proofs through a live PostgREST | S6-06 P04 on v12.2.9: a removed introduction photo was still in the storage directory. Seen before on `main`. The proofs after it did not run, so they are not passed. "Validation evidence" failed as a consequence. `QAN-BL-MATCH-07`, `QAN-BL-CI-14` |
| iOS Replay 51882785771 | iPhone 17 English passed; **iPhone 17 Arabic and the small device failed** | Only C-SEEK-PLAYING, NOT TESTED in both: Maestro delivered the touches too late. `QAN-BL-CI-06` |
| iOS World 51882785900 | iPhone 17 English passed; **the small device failed; iPhone 17 Arabic was cancelled** | S-TAP FAILED: a tap in the Shared World opened no sheet and no deeper depth. Ten cases NOT TESTED, most because a World did not open. The cause is not known, and it is **not** called environmental. `QAN-BL-CI-04` |
| iOS Live Call 51882785753 | **Cancelled** | No functional verification |

### 8.2 Runs GitHub started by itself on `main`

Not requested and not part of the candidate's evidence. Not finished when this was written: API CI 51916530649, Mobile CI 51916530687, iOS World 51916530716, iOS Live Call 51916530778.

### 8.3 The foundation of Stage 7

The complete unified architecture on `main` is the operational development foundation of Stage 7, not an option: Reply, Read and Reflect, proactive intelligence, topic understanding, live-call understanding, knowledge evolution and forgetting in the person's own words. No completed capability stays silently disabled; only the person's consent and legitimate protection limit it.

The standard configuration now starts from the database template `isr_s6_u310`, built from the merged migrations. Before, it named `isr_s6_u309`, which has no `0310`: a Stage 7 run would have started without the forgetting correction. This one line is local and waits for the next pull request.

### 8.4 Still open

- **Before release or general activation:** `QAN-BL-INTEL-45`, `QAN-BL-INTEL-47` (with the real-model verification of forgetting, 7.6), `QAN-BL-MATCH-07`.
- **`QAN-BL-INTEL-50`.**
- Real-device and integrated experience verification, including the physical delivery of notifications (`QAN-BL-INTEL-32`).
- The Replay and World verification of 8.1.
- The formal acceptance limits of the preceding stages.
- The comprehensive before-and-after intelligence evaluation after Stage 7.

`QAN-BL-INTEL-49` stays engineering-resolved. Integration closed no unresolved requirement. Stage 7 needs its own contract and authorization.
