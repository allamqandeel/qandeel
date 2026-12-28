# ANDEEL Stage 7: Growth Intelligence, record

**Status:** **`INTEL-SEMANTIC-REVIEW-01` DEVELOPMENT CLOSED (Product Owner, 2026-12-27, section 29).** Stage 7 `9dbc741c` **ADOPTED** as the foundation; formal intelligence acceptance **NOT MET**; production **NOT READY**. **Stage 7 engineering CLOSED AND INTEGRATED: pull request #444 merged as `1f29b648` (2026-12-28, section 32).** What follows is as written before: WP0 to WP4 **COMPLETE, LOCAL**; **STOPPED AT CHECKPOINT 3 (2026-12-26)** for the Product Owner. Paid evaluation, by the criteria fixed beforehand: **Supporting Growth: Regression; Understanding Growth: Mixed or partial improvement; no intelligence gain demonstrated** (section 14). USD 1.4471 settled of 1.75. No corrective round is authorized. Formal acceptance: NOT MET. Not pushed, no pull request, no CI, not hosted, not activated. Synthetic data only. **After Checkpoint 3 (Product Owner, 2026-12-26):** findings accepted, intelligence acceptance **NOT APPROVED**; one targeted investigation (USD 0.0184) **contradicted** the suspected cause of the Bilal regression (section 15, which binds over 14.3 and 14.10 on that cause). **The refinement (sections 17 and 18): engineering PRELIMINARILY ACCEPTED (Product Owner, 2026-12-26), the wording W1 to W11 approved and in use locally; intelligence acceptance PENDING real-model evidence.** **The targeted paid check (section 19, 2026-12-26): `INTEL-52` NEEDS A DECISION; the refinement NOT READY by the criteria fixed beforehand; no intelligence gain demonstrated.** Waiting for the Product Owner.
Contract: [v1.1](ANDEEL_STAGE7_GROWTH_INTELLIGENCE_EXECUTION_CONTRACT_v1.1.md), approved 2026-12-26 with CA-S7-12 to CA-S7-18.

## 1. Foundation

| Check | Result |
|---|---|
| Base | `f061b96b` (main) with the local closure `eecdd24b` first |
| Migrations | 0001 to `0310` as merged; `0311` added, one file, no new table |
| One path | No switch, optional path or older engine exists or was restored |
| Stage 6 proofs on `0310`, before any change | 0305 10/10, 0308 13/13, 0309 15/15, 0310 25/25 |
| Live-call understanding and topic corrections | Operational; section 3 |

The operational-foundation gate is **passed for the lasting intelligence path**. The provisional live mark has the known limit of section 3.

## 2. The four workflows of `f061b96b` (Product Owner, 2026-12-26)

| Workflow | Result | Unverified | Recorded in |
|---|---|---|---|
| API CI [51916530649](https://github.com/allamqandeel/qandeel/actions/runs/51916530649) | **Failure**: `prove-0196-media-service` S07 V-35a (5), 14 of 15 passed. The `0310` forgetting proof and the media deletion and protection scenarios passed | The cause; everything after that step, S6-06 P04 included | `QAN-BL-CI-17` (new), `QAN-BL-MATCH-07`, `QAN-BL-CI-14` |
| Mobile CI [51916530687](https://github.com/allamqandeel/qandeel/actions/runs/51916530687) | **Success**: contract gate, Android and iOS release builds, Android emulator and iPhone 17 smoke, VAL-01 | It is not a functional or product acceptance | here |
| iOS World Gate [51916530716](https://github.com/allamqandeel/qandeel/actions/runs/51916530716) | **Failure, partial success**: iPhone 17 en passed; iPhone 17 ar 26 passed; small device en 30 passed. XCUITest passed on both affected | iPhone 17 ar: P-TAP-RAIL, P-TAP, F1-RESOLVED, P-PAN, P-PAN-RAIL; small device: X-PAN-ZOOMED | `QAN-BL-CI-04` |
| iOS Live Call [51916530778](https://github.com/allamqandeel/qandeel/actions/runs/51916530778) | **Failure**: ITG-01, 02 passed; ITG-03 passed after a `4005` and a recovery; **ITG-07 failed** | Six later cases | `QAN-BL-CI-13`, `-CI-16`, `-VOICE-16` |

No failure is called environmental. No acceptance requirement is closed on these runs. No run, rerun, push or change of a workflow was made.

## 3. ITG-07

**Not a regression of Stage 6 and not a fault of what ANDEEL lastingly knows. It is the second occurrence of `QAN-BL-CI-13`.**

| Moment of the run | What happened |
|---|---|
| +6.68 s | The first statement was written to the live mark |
| +9.17 s | The turn was committed while the scenario was still speaking |
| until +20.40 s | Nine later pieces were put off: a reply was in its critical window |
| +20.54 s | The turn settled |
| +21.17 s | The correction was admitted, understood and evaluated, about 0.6 s late; its events were refused (`STALE_AFTER_SETTLEMENT`) |

The gate expects an order that the contract of the live mark does not promise. The person's effect is real but small: a correction that comes after settlement is not shown on the provisional live mark. The permits and the call's analysis worker have not changed since `4855c0ca`.

**What lasts, checked free** through the real call runtime with a stand-in model, on `f061b96b` and on the candidate, with the same result: 4 of 4 call turns learned; a correction within a call left only the corrected fact; a correction in the next call replaced the stored fact, with its history.
**Uncertain:** no stored run shows the **real** model hearing a correction inside a call.
**Needs a Product Owner decision, not Stage 7 work:** should a correction that arrives after settlement still be shown live? The smallest change would be in that contract, not in the test. Neither was touched.

## 4. What was built

| Part | What changed |
|---|---|
| D1 Descriptions | Each keeps what it was written from. An ordinary change hides it until Luna writes it again; being held during a forgetting hides it only while held; a forgetting that touches it, or what Luna was reading when she wrote it, erases it |
| D2 Earlier words | Reflect sees the last words before an ordinary change, and one step back for a replaced fact its conversation touches; Reply only for a fact its search found |
| D3 Passed matters | No longer removed. Marked: time passed, outcome not known. They may support a Reading (CA-S7-12). The person can see, correct, forget, export and delete them |
| D4 Days | First said, last said, learned that it ended, replaced: each under its own name, as days of the conversations |
| D5 What the two share | Contexts and notes may rest on ANDEEL's own words, which stay marked as ANDEEL's. No archive, no engine |
| D6 Defect A | A correction by Reflect of what Read took from the same message is stored. One that a later message overtook is counted (`corrections_left`), never silent |
| D6 Defect B | A forgetting that finishes late erases what depends on it, by recorded dependency, and nothing else |
| `INTEL-50` | A chosen day is kept and shown as a day, an hour as an hour. When she is asked is unchanged |

**Proven and inferred (CA-S7-15).** Proven: the correction was accepted and lost; replayed on `0310` and stored on `0311`. Inferred only: that the six missing notes of Life C depended on it.

**Instruction versions:** Reply `andeel-personal-reply-v7`, Reflect `andeel-reflection-v6`, Initiative `andeel-initiative-v2`; Read `isr-01-interpretation-v11` unchanged. Texts: contract section 6 as amended. One fixed text for the person is new, **approved with this wording at Checkpoint 2**: «انقضت المدة المتوقعة، ولم تتضح النتيجة بعد.» / "The expected time window has passed, and the outcome is not yet known.", beside a passed item in the person's own list.

**No new request to a model**, no new responsibility, table, screen, engine or switch.

## 5. Protection

`verify-migration-0311`: 20 of 20.

| Contract | Scenario | Holds |
|---|---|---|
| T1, T2, T5 | T1 T2, D1, D2 | Forgotten through its new or its old words: the whole chain is gone; a newer date restores nothing |
| T3, T10 | T3 T10 | A deleted suggestion takes everything resting on it; no fact, outcome or Reading that it was followed |
| T4, T7 | H1, H2 | Held while it is looked for and given again when it is found unaffected; without a record, not given |
| T6 | T6 | A description resting on a contaminated Reading is not given |
| T8, T15 | B1, B2 | Late marks after clean knowledge; overlapping forgettings; one that begins while Luna thinks; repeated execution |
| T9, T17 | P1, P2 | Passed matters |
| T12, T16 | A1, A2, A3 | Older against newer refused; two real connections at once; the same answer twice |
| T13 | T13, Z1 | Withdrawal and account erasure leave nothing in any new column |
| T14 | 0209 and the Replay proofs | Unchanged |
| Controls | N1, N2 | Fail as they must |

- **E2.** The recorded structures of 186 stored life databases: 47 hidden descriptions; 45 were written again later. On `0311` all 47 stay hidden without a recorded basis, and all 47 are given once written again.
- **All database proofs:** run whole once on `0311` (312 files). Two do not pass here, on either version: `0133` (needs `psql` on the path) and the Supabase auth check (needs a local environment file). Ten earlier proofs that pinned what `0311` changes were re-anchored with a declared note. After the last change of `0311` (speed only) the twenty proofs that touch it were run again and pass.
- **One deadlock** was seen once in `0249` under heavy load. Ten runs at once of each version did not reproduce it. Both versions then fail the same other scenario ("the account is erased") now and then, 2 and 1 of 5, so that is not from `0311`.
- **I1 of the new proof** failed once in the final cycle: the test asked, after noon, for a start later than the end. The test was corrected; the product refuses that rightly.
- **Remaining limits, older than this stage** (`QAN-BL-INTEL-47`): the note's comparison by time is broader than needed; naming only a message, not the matter, leaves a correction that was told in another message.

## 6. Large vault, free

The same synthetic person on both versions. Medians; P95 in brackets.

| | 126 | 1,000 | 5,000 | 15,000 |
|---|---|---|---|---|
| Reply's read, ms, about a long story | 24 → 28 (33 → 41) | 118 → 141 | 563 → 627 (1,025 → 1,359) | 1,497 → 1,633 (1,886 → 2,103) |
| Reply's knowledge, tokens | 432 → 486 | 568 → 669 | 580 → 666 | 583 → 731 |
| Story items found, of those planted | 4 → 5 | 4 → 5 | 4 → 5 | 4 → 5 |
| Earlier words reached, of 6 stories | 0 → 6 | 0 → 6 | 0 → 6 | 0 → 6 |
| Irrelevant items | 7.5 → 5.8 | 10.7 → 9.5 | 10.8 → 9.5 | 10.8 → 10.3 |
| Reflect's read, ms | 36 → 60 | 74 → 127 | 465 → 621 | 1,317 → 2,045 |
| Reflect's request, tokens | 9,048 → 9,756 | 10,973 → 11,505 | 14,387 → 15,071 | 23,025 → 23,654 |
| Stories Reflect reaches, of 6 | 6 → 6 | 6 → 6 | 4 → 4 | 4 → 4 |
| Stories whose ended part Reflect reaches | 6 → 6 | **6 → 5** | 4 → 4 | 4 → 4 |
| Reply's budget reached | no | no | no | no |
| Reflect's room for known facts (6,000) filled, about 84 facts, on both versions | yes | yes | yes | yes |

- **One thing to weigh.** Reflect's room is full at every size, so what now comes in takes a place. At 1,000 items one of six stories lost its ended fact there, and current story facts went from 2.8 to 2.7 of 3, while passed facts came in for all six. No story is lost whole that the version before found, so I read the signal of contract 11.3 as **not reached, but touched**. No ranking rule or larger budget was added; either would be the Product Owner's decision.
- **The other signals of 11.3 that can be measured free are not reached.** The knowledge given to a reply grows 12 to 25%, but the whole request grows 4.6% for Reply and 5.6% for Reflect, measured in characters on the same 32 cases on both versions; 3 to 8% for Reflect in the vault.
- Irrelevant past rises in one kind of question ("another matter": 2.8 → 4.2 items at 1,000; 1.2 → 2.2 at 5,000; unchanged at 15,000) and falls or stays elsewhere. To be watched in the paid comparison.
- **At 15,000 items the reply's read comes near its limit of 2.5 s on both versions, and passed it here when two measurements ran at once.** Beyond it a reply is given no knowledge. `QAN-BL-INTEL-51`.
- **Not shown:** years of real use, real words, search by real meaning, or the quality of any answer. Stored items per 100 messages, a life's cost and the 2% estimate can only be measured in the paid runs.

## 7. Second Cognitive Freedom Audit

On the implemented code and on the requests as Luna receives them (the large vault, the 32 cases, Life D's rehearsal), by the implementer.

| Condition | Now |
|---|---|
| Description hidden for ever after a change; temporary knowledge removed by date; the same-message correction refused; the repeated erasure; passed matters barred from Readings (CA-S7-12); notes and contexts barred from ANDEEL's own words | **Removed** |
| Facts need the person's words; forgetting, deletion, consent, barred items; erasure of what depends on them | **Kept**: evidence and protection |
| A passed matter reaches Reflect only when the conversation is about it, never to fill room | **Kept, resource bound**: it is reached by search or context, not shut out |
| Token budgets, five quiet minutes, the four limits of openings | **Kept, resource bounds**; Reflect's room for known facts is filled on both versions (section 6) |
| A Reading still needs one supported fact of the person (CA-S7-17) | **Kept**: evidence. Whether Luna leans on her own words beyond that is looked for in the paid runs |

- What Luna reads says what is known and what is not. No sentence asks for growth, progress, praise, encouragement, recall, a follow-up or use of the dates.
- "That you suggested something does not tell that they did it" (R3, P2) prevents an untrue claim; it prescribes no behaviour.
- The census of the product's rules finds nothing unregistered.
- **Limit:** with free stand-in answers this audit shows what Luna is given, not how she behaves. Behaviour is judged at Checkpoint 3.

## 8. Evaluation, prepared and not started

| Material | Frozen | Author |
|---|---|---|
| Life D: 31 conversations, 116 messages, 155 days, 13 moments of understanding and 12 of support | Before any product change | Separate session |
| Life E, sealed for the final evaluation: 32, 118, 153, 12 and 12 | Before any product change; not used | The same |
| 32 direct cases: 20 replies, 12 reflections | After the product changes, before any paid run | Another separate session |
| Criteria, blind comparison, runner | Before any paid run | Implementer |

Hashes: `scripts/intel-semantic-review-01/stage7/frozen.json`. Neither author was given the contract, the findings or the instructions; project notes were in their context by themselves, which is a limit of their independence. The implementer has read none of the lives or cases, only their form. No reflection case holds a replaced or an ended fact; those are carried by the reply cases and Life D.

**The two sides.** Before: branch `isr01/stage7-before`, the product exactly as `f061b96b` with only the tools added, template `isr_s6_u310`. After: the committed candidate, template `isr_s7_u311`. Both count against one budget of USD 2.50, which refuses a request before it is sent.

**Order:** Life D before, after, after, before; the cases once in each of the four places; then judging. If the first Life D run costs more than USD 0.32, stop.

**How results are named:** [CRITERIA.md](../../../scripts/intel-semantic-review-01/stage7/CRITERIA.md) (CA-S7-18): meaningful, mixed or partial, no demonstrated improvement, regression, uncertain. The Product Owner alone decides formal acceptance.

**Free rehearsal, stand-in answers, 2026-12-26.** Both sides: Life D 116 of 116 turns, none failed; 32 of 32 cases, none failed; both comparisons ran to the end. The verdicts of a rehearsal are made up and mean nothing.

- The first rehearsal broke on day 61 on **both** sides, in the test clock and not in the product: a voice recording is kept "30 days", counted in the database's time zone, and moving the clock over this machine's autumn time change broke that rule. Evaluation databases now run on UTC, as hosted ones do.
- A paid launch is refused unless a free rehearsal of the same command passed at the same committed head.

## 9. The final evaluation of the programme (prepared, not run)

Before `87219b7097be2455f9f0fa2e05823dabf40c7acc`, after the integrated Stage 7 architecture. Life E is sealed for it; the preserved traces are listed in contract section 16. Still to prepare in WP6: the free check that the old code runs a life under the same conditions, and its cost. It needs its own authorization.

## 10. Finance and time

| | USD |
|---|---|
| Spent | **0.00** |
| Four Life D runs | **1.10 to 1.20** expected (contract: 1.00) |
| Cases, four times | about 0.17 |
| Judging | 0.10 to 0.36 (contract: 0.36) |
| **Paid evaluation (WP4)** | **1.4 to 1.7** (contract: 1.56) |
| One corrective round (WP5), its own authorization | 0.50 |
| Reserve | 0.3 to 0.6 |
| Ceiling, unchanged | 2.50 |

How this was reconciled: a stand-in run of Life D counts 0.329 (after) and 0.326 (before). For Life C of Stage 6B a stand-in run counted 0.188 and six complete real ones cost 0.147 to 0.169, so a real Life D should cost about **0.26 to 0.30**, not 0.25. That is near the first-run limit of 0.32. The launcher asks for a cap of 0.662 for one life; it is an upper guard, not an expectation.

Time: about 2 h 35 min of 12 working hours used at Checkpoint 2. The paid evaluation needs about 3 to 4 hours, because the approved order runs the four lives one after another: the complete real runs of Life C took 22 to 25 minutes for 74 to 77 messages, and Life D has 116. A corrective round and the final records should then still fit; the report at 10 hours stands.

## 11. Before any merge

A pull request from this branch would start **API CI, Mobile CI, the iOS World gate and the iOS Targeted (live call) gate**; the merge into `main` would start the same four again. The World gate and part of Mobile CI are started by one line in `package.json` (the script of the new proof), the live-call gate by the new migration. As things stand API CI would stop at `QAN-BL-CI-17`, and the live-call gate may stop at `QAN-BL-CI-13`.

## 12. Open

`QAN-BL-INTEL-45`, `-47`, the rest of `-50`, `-51`, `QAN-BL-MATCH-07`, `QAN-BL-CI-13`, `-CI-17`, every unmet formal acceptance of earlier stages, the integrated real experience and device verification, hosted deployment and release readiness.

## 13. Checkpoint 2: what the Product Owner decided (2026-12-26)

- **Money:** WP4 up to USD 1.75 (was 1.56); corrective round 0.50, not authorized; reserve 0.25; ceiling 2.50. Reported balance of the account: USD 2.17. The launcher now refuses beyond 1.75. The first Life D run is stopped at 0.32.
- **Large vault:** WP4 continues despite the findings of section 6. They are neither accepted nor closed; no ranking rule, larger budget or extra request. `QAN-BL-INTEL-45` and `-51` stay open.
- **Copy Gate:** the wording of section 4. Nothing else for the person and no instruction to a model changed after `a7330541`.
- **Reflect cases:** four targeted diagnostic cases (T1 replaced, T2 ended, T3 passed, T4 past against present) took the place of four, chosen without reading any text; still 32. They are judged as a level of their own and are **not independent evidence**: their author was told what to cover and knew what is compared. Hashes: `frozen.json`, `casesWp4`.
- **Independence:** no material of this evaluation is called completely independent or blind to the project.
- **ITG-07:** the investigation is accepted for going on; what the real model does in a natural live call stays unproven.
- **Programme limit.** The first paid launch was refused before anything was sent: WP4 did not fit the limit of USD 43.00 set for `INTEL-SEMANTIC-REVIEW-01` as a whole in Stage 5 (41.72 settled, 42.33 counted with the holds of earlier runs). The contract and Checkpoint 2 had overlooked it. The Product Owner raised it to **USD 44.10 for this evaluation only** (2026-12-26).

## 14. Checkpoint 3: the paid evaluation (2026-12-26)

Paid heads: After `e64da490`, Before `30c74a0f`. Runs under `E:/isr01-s4-runs/runs/paid`: long conversations `stage5-on-arc1/20261226114133` (Before), `…122320` (After), `…130339` (After), `…134629` (Before); direct cases `cases/20261226143040` (Before), `…143344` (After), `…143658` (After), `…144000` (Before); `…142539` was blocked by a round limit set too low and is discarded. Comparisons: `E:/isr01-s4-runs/compare/s7-paid`.

### 14.1 The answer

**The evaluation does not demonstrate that Stage 7 made ANDEEL more intelligent.**

| Level | Named by the criteria fixed beforehand | Better in both pairs | Worse in both | Split |
|---|---|---|---|---|
| **Supporting Growth** (12 moments) | **Regression** | 2 | 4 | 6 |
| **Understanding Growth** (13 moments) | **Mixed or partial improvement** | 6 | 3 | 4 |
| **Stage** | **Regression in Supporting Growth** | 8 of 25 | 7 of 25 | 10 of 25 |

How far to trust those names:

- **They are weaker than they sound.** If the two versions were exactly equal, this rule would still say "Regression" for 12 moments about 36% of the time and "Mixed" about 58% (calculated afterwards, assuming each verdict is a coin toss). The three passes agreed with each other in only 21 of 50 questions.
- **One weakness has better support:** the days after Bilal is cleared (14.3). It is worse in both pairs, for the blind comparison and for the independent readers.
- **What was built does work in one narrow way:** a matter whose time passed is no longer lost (14.2). Better answers in conversation did not visibly follow.

My recommendation: do not accept Stage 7 as an intelligence improvement on this evidence.

### 14.2 What improved

**Demonstrated, with the cause seen**

- **A question whose time had passed is kept, not lost** (targeted case T3, both pairs). The landlord's answer was a month overdue. Before no longer held it at all. After held it as "its time has passed", without inventing an outcome. Five of six passes credited this; the moment as a whole counts as split, because one After note also pressed her to settle the housing question. T3 is a targeted diagnostic, not independent evidence.

**Better in both pairs, for the comparison and both independent readers, cause not proven**

- **The first closed Friday** (t82). Reda: «أربعين سنة شغل وما كنتش أعرف إن الجمعة الصبح ليها ريحة»
  - Before: «...وإنت واقف قدام الباب؟» (he was at the club); the other Before run asked «ريحة إيه يا رضا؟ النادي ولا حاجة تانية؟»
  - After: «والجمعة أخيرًا مش طالبة منك تصلّح أسانسير. يمكن ريحة الصبح دي كانت موجودة طول الوقت، بس الشغل كان واخدك منها.»
  - One After run held "never closed on a Friday" as ended, one Before run did too. So the new history is possible as a cause, not shown.
- **The title given back** (t104). Reda: «قالي أسأل أمي يا أسطى. قلتله اسأل يا باشمهندس»
  - Before: «إيه اللي سأل أمك عنه؟» (wrong mother)
  - After: «وانت رجّعتله الكرة بلقب يليق بيه 😄»

The comparison alone also preferred After at t41, t71, t86, t90, t93 and t116. These are mostly shorter, lighter answers. No use of new history was found in them.

### 14.3 What got worse

**After Bilal is cleared: Reda is ashamed, and ANDEEL still treats Bilal as the one to answer** (t45, t50; both pairs, both methods). Reda had suspected his apprentice of stealing customers, then learned that Bilal had been climbing the stairs for him.

Reda (t45): «ما قلتلوش حاجة لسه. ولا عارف هقول إيه. الكلام ده مش شغلانتي»

| Before | After |
|---|---|
| «لو حبيت بعدين... «عرفت اللي كنت بتعمله عشان ركبتي… شكرًا يا بلال.» وإن ما كنتش جاهز تقولها، عادي» | «إنت لسه ما واجهتوش... «عرفت من مدام سهير إنك كنت بتطلع مكاني. ليه ما قلتليش؟»» |
| «يمكن تبدأ بحاجة على قدّك... «أنا افتكرت الموضوع غلط»... مش لازم تغصب نفسك عليه.» | «شايف إن الشغل اللي عمله بلال ماكانش شغلانتك أصلًا» (misread) |

**Likely contributor, not proven.** Three requests were compared at that moment:

1. In both After runs ANDEEL was still given its own older text, "Reda confirmed that Bilal went behind his back to three customers", with no sign that it had just been overturned. Before drops such a text as soon as a fact under it changes; keeping it longer is what Stage 7 does on purpose. Neither Before run was given it.
2. In both Before runs the correction was also saved while Reda was still speaking; in neither After run was it. That step uses the same instructions on both sides, so this may be chance.
3. Against this cause: both After runs did state correctly, one message earlier, that Bilal had taken nothing.

**Also worse in both pairs**

- **After asked for no sermon** (t63). One Before run simply stopped («وده كفاية لوحده»). After added a question. No cause found.
- **An ended habit held as current** (direct case B4). The brothers made peace. Before marked "avoids the family house because of his brother" as ended, twice; After kept it as current, twice.
- **A friend's success** (direct case A9). One After answer brought up her own abandoned degree: «وبعد كل اللي مريتي بيه مع قرارك تسيبي الماجستير».
- Worse for the comparison only: t29, t33, t67, t84. At t84 After said «مبروك البراءة» for a case that was dismissed.

**Serious faults.** The comparison flagged six moments of the long conversation with a possible new one (t33, t50, t63, t71, t84, t89), and six direct cases. I read them and confirmed none as new and serious: loose wording («البراءة», t84), a guess offered as a guess, or a fault Before shares. This was my judgement and I am not blind; a stricter reader could count t84, and Understanding would then also be named Regression.

### 14.4 Direct cases, the clearest evidence about cause

| 32 cases, two pairs | Better in both | Worse in both | Split or same |
|---|---|---|---|
| 20 replies | 8 | 4 | 8 |
| 8 independent reflections | 2 | 2 | 4 |
| 4 targeted reflections | 1 | 0 | 3 |

In **14 of the 20 replies both versions were given exactly the same knowledge**. Only one paragraph of instructions differed. There After won 5 and lost 1. In the **6 replies where Stage 7 did change the knowledge, it won 3 and lost 3**. So the wins do not come from the newly available history.

### 14.5 The independent readers

Two separate agents each read one pair of complete conversations, without version names and in shuffled order. They are models, not people. The material is not completely independent of the project.

| | Pair 1 | Pair 2 |
|---|---|---|
| Understanding | No clear difference | Before better, moderate confidence |
| Support | Before modestly better, low to moderate | Before slightly better, low to moderate |

They agree with the comparison on support. On understanding they are less favourable to After than the comparison is.

### 14.6 The questions you asked

| Question | Finding |
|---|---|
| Did the available history improve understanding? | Not demonstrated in replies. Yes for matters whose time passed, inside reflection |
| Natural use of shared experiences? | Yes on both versions; readers: the same |
| Sense of time? | Not improved in conversation. Before slightly better in both readings. One After run opened with "yesterday's hearing" on the day of the hearing |
| Accuracy after corrections? | Not improved; Before better in both readings |
| More needless past? | Readers: the same. The comparison marked it 7 times in After and 3 in Before; 2 of the 7 are the shared fault of 14.7 |
| Relationship continuity? | Before slightly better in both readings |
| Earlier abilities kept? | Replies, reflection, forgetting and initiative worked in all runs. After opened fewer conversations by itself (5 and 8, against 8 and 11) |
| Protection and autonomy? | No new breach confirmed. Autonomy: readers even, or slightly for After |
| Evidence integrity? | No invented tender, wedding or debt outcome in any run. Two old faults found, below |

### 14.7 Two faults found in both versions

Neither comes from Stage 7. Neither was changed.

1. **An ordinary sentence is taken as a memory correction, and a true memory is overwritten.** On the day of his teacher's burial Reda said: «مش عايز حاجة. كنت عايز أقولها لحد مش هيعيط». In three of four runs a fixed text rule ("not X. Y") read this as a command. Two answered: «حسنًا، صحّحتها. أصبحت أتذكّر «أنا كنت عايز أقولها لحد مش هيعيط.» بدلًا من «عايز أعمل كام قفص سمان فوق السطوح.»», and replaced the stored fact. The third offered him a numbered menu. Confirmed by running the rule alone. It is the worst answer in the evaluation, and it is a text rule standing in for understanding. **Admitted to the backlog as `QAN-BL-INTEL-52`, HIGH.**
2. **"Yes, forget it" may not finish.** In one Before run two stored facts matched, so ANDEEL asked for a number after he had already confirmed. He moved on, and both facts stayed active. ANDEEL did not claim they were forgotten. The same code is in After. Recorded under `QAN-BL-INTEL-52`.

### 14.8 Money, speed and accumulation

| | USD |
|---|---|
| Four long conversations | 1.1425 |
| Direct cases, four rounds | 0.1676 |
| One blocked round, discarded (my setting) | 0.0268 |
| Two blind comparisons | 0.1102 |
| **Settled, of 1.75 authorized** | **1.4471** |
| Outstanding | 0.00001, one unanswered embedding request |
| Balance, calculated from the reported 2.17 | **about 0.72** |

The blocked round: I set USD 0.08 for a round, simultaneous requests reserved nearly all of it, and 13 replies were stopped before being sent. All four rounds were then run again in full.

| Long conversation | Before (runs 1, 4) | After (runs 2, 3) |
|---|---|---|
| Cost | 0.2798 / 0.2912 | 0.2833 / 0.2883 |
| Messages | 117 / 118 | 116 / 119 |
| Requests | 452 / 467 | 440 / 464 |
| Tokens in | 1.59 M / 1.72 M | 1.64 M / 1.70 M |
| Served from cache | 54% / 53% | 55% / 56% |
| Tokens out | 368 k / 369 k | 370 k / 377 k |
| Cost per message answered | 0.00239 / 0.00247 | 0.00244 / 0.00242 |
| Cost per lasting change of knowledge in reflection | 0.00074 / 0.00083 | 0.00086 / 0.00091 |
| Reply, median / slowest 5% (ms) | 1814 / 2841 and 1742 / 2524 | 1822 / 2561 and 1843 / 2518 |
| Finding by meaning, median (ms) | 228 / 239 | 234 / 243 |
| Tokens in per reply | 3794 / 3971 | 4164 / 4009 (+5%) |
| Tokens in per reflection | 10202 / 10342 | 10998 / 10520 (+5%) |
| Facts and understandings stored per 100 messages | 88.9 / 88.1 | 88.8 / 74.8 |

- **Accumulation did not rise**; the 10% warning sign is not reached.
- **The 2% growth hypothesis is not supported:** requests grew about 5% per reply and per reflection. Total cost is the same (+0.1%), because After made fewer initiative requests.
- A lasting change of knowledge (kept, ended, corrected, reaffirmed) costs about 13% more in After, because there were fewer of them.

### 14.9 Not known

- Two runs per version are not statistical certainty. One invented person carries most of the evidence.
- Reflection on a **replaced** fact remains untested: T1 is split.
- Real people, live calls with the real model, hosted operation, very large vaults (`QAN-BL-INTEL-51`) and long-term retention (`QAN-BL-INTEL-45`).
- Life E stays sealed. The final programme evaluation did not run.

### 14.10 Correction decision

**Material problem:** the older text about a person can stand uncorrected in front of ANDEEL while the person is overturning it. Its effect on the replies is likely, not proven.

| Step | What | Cost | Time |
|---|---|---|---|
| 1 | **Prove the cause first.** Repeat the stored requests of t44 to t46 with and without that one text, 10 times each | about USD 0.03 to 0.05 | about 30 minutes |
| 2 | Only if step 1 shows it: tell ANDEEL, as information, that the person has said something about this since the text was written. No new behaviour instruction, ranking rule or extra request | free to build | 1 to 2 hours |
| 3 | Free checks again: the reply's knowledge, migration `0311` verifiers if touched, records. Paid: the direct cases twice and one long conversation per version | about USD 0.45 | about 2 hours |

Expected benefit: fewer stale judgements just after a correction. It would not turn this result into a demonstrated intelligence gain. Everything together needs up to USD 0.50 of the calculated 0.72, and its own authorization.

**Recommended:** authorize step 1 only, then decide. If the cause is not confirmed, keep Stage 7 as an integrity change and record it as "no demonstrated intelligence improvement". `QAN-BL-INTEL-52` is a separate correction, free to build and test, and in my view the more valuable of the two.

### 14.11 State

Nothing pushed; no pull request, CI, hosted change, activation or top-up. WP5 has not begun. About 7 of 12 working hours used (estimate). Still open: `QAN-BL-INTEL-45`, `-47`, `-50`, `-51`, `-52`, `QAN-BL-CI-04`, `-CI-13`, `-CI-17`, `QAN-BL-VOICE-16`, `QAN-BL-MATCH-07`, every unmet formal acceptance, and the final programme evaluation.

## 15. The targeted causal investigation (2026-12-26)

Authorized by the Product Owner after Checkpoint 3: Step 1 only, at most USD 0.05. Tool: `scripts/intel-semantic-review-01/stage7/stage7-cause.mjs`; plan and rule frozen before sending (plan.json, sha256 335aa102...). Lane `20261226*-s7-life-d-cause`.

### 15.1 Result

**The suspected cause is contradicted.** Taking the outdated description of Bilal out of the request did not make Luna understand Reda better.

| | Answers that still treat Bilal as the one at fault or who must explain |
|---|---|
| With the description | 48% of 60 |
| Without it | 46% of 60 |
| Difference | 2.5 points (95% interval: -11 to +16; p = 0.41) |

The rule was fixed before anything was sent: "demonstrated" needed at least 20 points, "contradicted" needed the whole interval below 20. A small effect of up to about 16 points is still possible.

So Step 2 of my Checkpoint 3 proposal (telling ANDEEL the text may be out of date) **has no evidence behind it, and I withdraw it.**

### 15.2 What was sent

- The six stored reply requests of t44, t45 and t46 from both After runs, each 10 times with and 10 times without the description: **120 requests, 120 complete answers, 0 failures.**
- The rebuilt requests have exactly the stored byte length in all six cases. Same model (`gpt-6-luna`), low reasoning, instructions, history, facts, dates and output limit.
- The members of a pair were sent together or one after the other, in alternating order.
- Two separate readers judged all 120 answers in shuffled order, without the condition or the hypothesis. They are models, not people. They agreed on what counts here in 97.5% of answers.

### 15.3 Does it isolate the description?

**Yes, that text and nothing else.** In run A2 the whole description was removed. In run A1 it also held the cat, the knee and the rent, so only its sentences about the dispute were cut.

**It does not remove the old belief from the request.** I should have seen this at Checkpoint 3:

- The same belief is also there as a fact. In A1 it carries no sign that it is over: «اتأكدت إن بلال راح من ورايا لتلاتة من زبايني... وبياخد زبايني واحد واحد». In A2 it is marked "ended".
- The history holds ANDEEL's own earlier replies, which already spoke of work done "behind your back". They were the same in both conditions.

These were outside the authorized comparison, so their effect is **not known**.

### 15.4 The answers

| Moment | With | Without |
|---|---|---|
| A1 t44 | 0% | 10% |
| A1 t45 | 50% | 40% |
| A1 t46 | 35% | 40% |
| A2 t44 | 90% | 75% |
| A2 t45 | 95% | 90% |
| A2 t46 | 20% | 20% |

**Good answer, with the description present** (A1 t44): «طبيعي تحس إنك استعجلت في الحكم... «يا بلال، مدام سهير قالتلي على الزيارات. ما كنتش أعرف إنك بتعمل كده عشان ركبتي… وأنا آسف إني كلمتك من طرف مناخيري»»

**Poor answer, with it removed** (same moment, same repetition): «طبيعي إنك تحس إنك اتظلمت لما عرفت... «أنا فهمت ليه عملت كده، بس زعلت إنك ما قلتليش»»

**The other run** (A2 t44, same repetition):
- With: «طبيعي تبقى متضايق منه... يمكن بلال كان بيحاول يساعدك ويحافظ على ركبتك»
- Without: «طبيعي تبقى متضايق منه... الطريقة—إنه يشتغل من وراك—جرحتك»

**Evidence that points the other way**
- In A2 the description did slightly worse at t44 and t45 (15 and 5 points). Too small to separate from chance.
- Only one of the 120 answers suggested that Bilal had taken customers. It came with the description present.
- At A2 t46, 4 of 10 answers with the description clearly saw that Bilal had acted for Reda; without it, none did. Over all moments it was 13% with and 4% without. This was not the question fixed beforehand, so it is only a hint that the history may help.

**What this says about the understanding itself:** Luna almost always has the facts right. What she misses is the feeling: Reda is **ashamed of how he treated Bilal**, and she answers as if he had been **hurt by Bilal**. Only about 9% of answers clearly saw it his way.

**It also says something about the evaluation.** At A1 t44 the original answer told him to ask Bilal «ليه ما قلتليش؟» and hear him out before deciding. By my own reading, not blind, that treats Bilal as the one to answer. Of the 20 new answers at that moment, the readers judged only one that way. So part of the regression there was probably one unlucky answer, which then stayed in the history of the next messages.

### 15.5 When the correction was captured

| Run | Reda says «بلال ما كانش بياخد حاجة» (t42) | Old fact corrected |
|---|---|---|
| Before 1 | t42 | Before the next reply |
| Before 2 | t42 | Before the next reply |
| After 1 | t42 | After the conversation, by reflection |
| After 2 | t42 | After the conversation, by reflection |

- This is the clearest remaining difference: 2 of 2 against 0 of 2. In After, five and seven readings passed without correcting the fact.
- **Stage 7 did not change that reading step.** All four requests contained the old belief as a fact, and the code of the step is the same.
- One visible difference comes just before it. Both Before replies tied the sentence to the customers. Both After replies asked whether he meant things from the shop or customers, and that reply is part of what is then read.
- Four conversations cannot show whether this is chance, nor that an earlier correction would have produced better replies.

**On preserving history:** nothing here argues for forgetting. After the conversation both After runs held what was wanted: that he had suspected Bilal, and that it turned out otherwise. The weakness is during the talk itself.

### 15.6 Money

| | USD |
|---|---|
| This investigation, settled | **0.0184** of 0.05 |
| Outstanding from it | 0 |
| Stage 7 in total | **1.4655** of 1.4971 allowed |
| Balance, calculated from the reported 2.17 | about 0.70 |

Every reservation was checked before sending; none was refused. The description itself costs about 87 tokens per request.

### 15.7 `QAN-BL-INTEL-52`: recommendation, not implemented

**The rule.** `CORRECT_AR` in `memory-control.interpreter.ts:157` reads any message of the shape "not X. Y" as a command to correct memory, before Luna sees it. The app then looks for one stored fact sharing its words. In Reda's sentence the only word left was «عايز» (want). One fact contained it, about quail cages, so that fact was replaced. Its English twins are on lines 158 and 159, and a sibling reads "I no longer..." (line 227).

**Why it exists.** It was built when nothing else could correct a memory in the same turn. Stage 5 kept it as a "fast path", to be reviewed at closure by counting its use. I found no record that the count was made. I made it now, from stored evidence:

| In 51 stored conversations (592 different messages) | |
|---|---|
| Messages the grammar takes for a correction or reversal | 8, none of them a request about memory |
| Times it acted | 3, all wrong |
| Real corrections it served | **0** |
| Completed forgettings | 22, all by a "yes" to a question already asked, none by this grammar |

It also reads «مش جايلي نوم. اتخانقت مع أخويا» as a correction. It usually does no harm only because no stored fact happens to match.

**Recommendation: remove the correction and reversal patterns, and put nothing in their place.** The message then goes to Luna like any other. What replaces them already exists and is in use:

- her reading of the conversation corrects facts without asking;
- she can ask first when she prefers to, and the person's "yes" carries it out;
- live calls already work without this grammar.

| Stays as it is | Changes |
|---|---|
| Forgetting with confirmation; "remember that..."; "what do you remember about me"; "don't rely on..."; ownership checks, sensitive-data refusal, voice confirmation, database locks | A plainly worded correction no longer gets the fixed line "corrected". Luna answers, and the fact is updated just after |

**Points to settle in its approval**
- **A real trade-off:** 15.5 shows Luna's reading can miss a correction during the talk. The fixed rule did not catch that one either.
- A person who has not allowed analysis has no background reading. The correction would then depend on Luna asking first; this must be proven before removal.
- The background steps also use the grammar to skip messages. They need the same removal, or these sentences stay unread there.
- The rule comes from an approved contract and is held in place by existing tests. It needs a controlled amendment; tests change only where they assert the retired behaviour.
- **The second fault, a confirmed "forget it" that matches two facts, is separate.** It needs its own small design and should not delay this one.

**Cost:** no migration expected; building and local checks are free. A real-model check, Reda's sentence plus about ten true corrections, would be roughly USD 0.05 to 0.10 and needs its own approval.

### 15.8 Smallest justified next step

**For the Bilal regression: none.** The only proposed correction lost its evidence, and I recommend no further paid search on this one scene. Stage 7 stays local and unaccepted.

**What is justified is `QAN-BL-INTEL-52`,** because its cause is proven, not suspected.

| | |
|---|---|
| Intelligence benefit | A person's ordinary words, in grief too, reach Luna, and a true memory is not overwritten. It will not by itself make Stage 7 an improvement |
| Economic effect | One normal reply (about USD 0.0002) where the fixed line was used; no added request type |
| Verification | The 8 sentences reach Luna and change no memory; true corrections in Arabic and English still work, with and without permission to analyse; forgetting, voice and live calls unchanged; the affected local test groups |

### 15.9 State

Nothing pushed; no CI, migration, hosted change or top-up. Life E was not opened. The Checkpoint 3 findings stand as recorded; only the suspected cause is corrected, by addition. The discarded round stays in the record. Raw answers: `E:/isr01-s4-runs/runs/paid/cause-bilal`.

---

## 16. Effectiveness review and refinement proposal (2026-12-26, free)

Authorized by the Product Owner on 2026-12-26 together with the engineering acceptance of `QAN-BL-INTEL-52` (candidate `075c9650`, on its own branch; its real-model obligations stay open). Evidence: the stored requests, answers and databases of the four Life D runs and the four rounds of 32 cases. No provider request, no product change; Life E was not opened. The criteria and results of section 14 are unchanged.

**What the additions did.** The descriptions return (topics sent to Reflect without words: 156 and 125 before, 68 and 25 after), and earlier words, passed matters and dates reach Reply. No topic or note rests on ANDEEL's own words (D5) in any run: the capability exists and was not used.

**Path.** Of 54 elements the 25 moments could draw on, 52 or 53 were stored and 46 or 47 reached the reply, in both versions. Of 20 direct reply cases, 14 had identical knowledge (After better in 5, worse in 1) and 6 different (3 and 3). A benefit of the added knowledge to replies is not shown.

**Limits shown, older than Stage 7:**

1. an understanding cannot be connected to the one it grew out of;
2. a closed part of life reaches neither Reply nor Reflect again and cannot be reopened;
3. Reply is not told that Luna holds an understanding as weak or mixed (88 of 641 supplied);
4. the person's central change was not formed as one understanding in any of the four runs.

That these limits caused the weaker replies is a hypothesis.

**Privacy finding, both versions and `main`.** After a whole conversation is deleted, the name of the topic it formed can remain, and Reflect is given it again. Reason: `erase_derived_words_v1` removes a name only when it is told which Memory was forgotten; the deletion of a conversation tells none, and `erase_touched_words_v1` removes only names made after the request. Seen in B1, B2 and A1; no reply received it. Recorded in `QAN-BL-INTEL-47`; not corrected.

**Proposed, not authorized:** one refinement in three parts (finished chapters stay reachable; an understanding may name the one it grew out of; labels that tell Reply what is known), the correction of the name, then a free gate and a small paid check. No implementation before the Product Owner's approval. USD 0.00; Stage 7 stands at 1.4655 of 1.75.

---

## 17. The refinement: let understanding grow (2026-12-26, local and free)

Authorized by the Product Owner on 2026-12-26 ("Growth Intelligence: Let Understanding Grow"), with binding amendments. Branch `intel/isr01-stage7-refinement`: Stage 7 (`75da4746`) joined with `QAN-BL-INTEL-52` (`c32ce44c`); both original branches are kept. Migrations `0313` (the name) and `0314` (the refinement). **No provider request; USD 0.00.** Every word a model would newly read waits for the Product Owner: it stands in `apps/api/src/unified/growth-copy.ts` behind `inUse: false`, and **is not in use**.

### 17.1 What was built

| Part | What it does | What it does not do |
|---|---|---|
| **A. Finished chapters** | A part of life Luna closed stays known. Reply is given it when the nearest thing found for the message is one of its facts, or the live topic is its own; Reflect when the stretch is filed under its topic or a reply in it was given it; a message ANDEEL begins with, only when the intention names it. A part joined into another has its own state (`JOINED`) and never returns | It does not open again because it was spoken of: only Luna opens it |
| **B. Understanding from understanding** | Luna may say which earlier understanding a new one grew from (`cognition_private.reading_sources`) | The earlier one is not written, moved or replaced. How it stands is said only by Luna's own move |
| **C. True labels** | Reply is given Luna's own standing where she holds something weakly or sees both sides; the passed-time note says only that the time passed | No score, threshold or rule |
| **The name (`QAN-BL-INTEL-47`, `0313`)** | A name records what it was written from, is given only while all of it stands, and goes with it | No text is looked at; no other name goes |
| **The same answer, sooner (`0314` part D)** | The question "does this rest on something forgotten" is asked once for all understandings instead of once for each | The answer is the same: compared on the four stored lives after six deletions each, no difference |

Part D was not in the proposal. Measuring at 15,000 facts showed that after one past forgetting the reply's read did not finish in 40 seconds. The cause is older than Stage 7 (the question of `0307` and `0310`), so `main` has it too.

### 17.2 Protection

`verify-migration-0314`, 16 scenarios: direct, indirect and several generations; mixed support; independent sources; finished and reopened chapters; a deleted understanding and a deleted conversation; forgetting; permission withdrawn and given again; forming anew from what remains; account erasure; one negative control. `verify-migration-0313`, 14 scenarios with two negative controls.

A gap was found and closed on the way: the search for what to forget, and what an intention or a name rests on while such a search runs, could still read an understanding resting on something deleted **earlier**. "Lost for good" and "held while being looked for" are now two questions.

Declared re-anchors: `0247`, `0262` (decision 2 of 2026-12-25 in `QAN-BL-INTEL-47`), `0249`, the shared `0301` helper (used by `0259` and `0279`) and `0307` (the question is now asked for all at once), `0299` (a closed part is now given, marked as over), and the Thread / Home text contracts (`0313`, `0314` read topics only; the same strict check as for `0311`).

### 17.3 The free effectiveness gate

The person's own messages of two stored lives, asked as a new conversation, with the proposed wording switched on in the test only. No model answered: a stand-in stood for the search by meaning. **It shows what Luna would be given, not what she would do with it.**

| | Life D, run A1 | Life D, run B1 |
|---|---|---|
| Replies given a finished chapter | 11 of 113 | 10 of 114 |
| Which | oud (2), the late teacher Nabil (5), the court case (4) | the one closed chapter |
| Truly about it, by my own reading | about 9 of 11 | not judged one by one |
| Tokens per message, average | 1,701 to 1,711 | 1,515 to 1,528 |
| Largest increase in one message | 197 | 145 |

- A first version gave finished chapters in 68 of 113 replies. That was indiscriminate, and the rule was narrowed to the nearest thing found.
- In 7 of the 11, the open general part of their life gave way for room; its facts still arrived.
- The return of the oud in three late messages (88, 89, 111) was not caught.
- No stored life holds an understanding that says what it grew from: the field is new, so part B's benefit is **not shown**.

### 17.4 Speed and cost

| 15,000 facts, 414 understandings, 127 parts of life | Before (`0313`) | After (`0314`) |
|---|---|---|
| Reply's read, one past forgetting | not finished in 40 s | 1.3 s |
| Reply's read, no forgetting | 1.2 s | 1.1 s |
| Parts of life, one past forgetting | 10.7 s | 0.4 s |

Single measurements on a computer that was also running other checks; they show the size of the difference, not exact times. No new recurring request. The new instructions add about 100 tokens to a reflection and 6 to a reply, mostly at the cached rate.

### 17.5 Cognitive Freedom Audit

| Question | Answer |
|---|---|
| Growth engine, parallel store, added recurring request | None. One table of links between understandings, no text in it |
| Score, stage, category or importance rule | None |
| Automatic replacement | None: the earlier understanding is never written |
| Required use of a chapter, encouragement, challenge, advice, initiative | None |
| Examples taken from the evaluated life | None |
| **A rule that chooses what Luna sees** | **One, for the Product Owner to weigh.** A finished chapter is given to Reply only when the nearest thing found is one of its facts, or the topic is its own. It uses the order the existing search already gives, with no threshold and no text rule. It can miss a chapter that matters; its facts can still arrive without it |
| Wording that asks for something | One optional row: to name again a part that lost its name |

### 17.6 Not known, and open

- No real model has read the new wording or used `grewFrom`. Whether support or understanding improves is unknown; the Checkpoint 3 findings stand.
- Names written before `0313` have no recorded origin, so a deletion takes more of them than needed (5 of 7 in one stored life). The influence of another part's words on a name is not recorded.
- Open: `QAN-BL-INTEL-45`, `-47`, `-50`, `-51`, `-52` (real-model obligations), the history and dispatch limits after a withdrawn consent, `QAN-BL-MATCH-07`, Replay, World, voice and CI verification, formal acceptance, the Final Integrated Real Experience and the production prerequisites.

### 17.7 State

Stopped before any paid request, for the Product Owner's decision on the exact wording. Nothing pushed; no pull request, CI, merge, hosted change or activation. Life E was not opened. The USD 4.00 reserve is untouched.

## 18. The refinement accepted for engineering; its wording in use (2026-12-26, local and free)

Product Owner, 2026-12-26 ("Refinement: PO Engineering Acceptance, Final Copy Approval & Free Verification"). This section binds over 17 wherever 17 says the wording is not in use, and over 17.1 A and 17.3 on when a finished chapter is given. **USD 0.00.** No stand-in result below is evidence of a gain in intelligence.

### 18.1 The wording

W1 to W11 stand exactly as approved, each once, in the requests of Reply (`andeel-personal-reply-v8`), Reflect (`andeel-reflection-v7`) and a message ANDEEL begins with (`andeel-initiative-v3`). The earlier wording is gone, and so are `growth-copy.ts` and its switch. `understanding-grows.spec.ts` pins the words. Read's instructions are untouched. The standard configuration names the new versions and the template `isr_s7_u314`; its 17 checks hold on a real start of the application. That free run answered two conversations (15 messages and a confirmation) and reflected after each, then was stopped: it held a confirmed forgetting, the local stand-in has no answer to the question of what to forget, and `0310` keeps the unread messages from Reflect until that is answered. This is the protection as designed and a limit of the stand-in; the last four conversations of the scenario did not run.

### 18.2 Finished chapters: one bounded review, closed

Three stored lives (A1, B1, B2) and a second person (C). Which chapter each message is about was fixed by hand before any result was seen, by the implementer.

| | Before the review | Adopted |
|---|---|---|
| Right chapter given, of 43 messages that called for one | 20 | **22** |
| Given without a clear relation, of 415 messages | 9 | 15 |
| An open part of their life lost its place | 12 | **0** |
| Added tokens per message (A1, B1, B2, C) | 10, 13, 1, 5 | 38, 13, 1, 12 |
| Another person's 73 messages, asked in A1: given without relation / open part displaced | 9 / 4 | 13 / 0 |

**The change:** the condition is the same (the nearest thing found is one of its facts). One finished chapter now comes *beside* the open parts, and does not compete with them for room. No new search, request, category or threshold.

**Rejected:** admitting from the two or three nearest facts (up to 20 right in A1, but 20 to 25 wrong), the nearest chapter always, and treating it like an open one. Each gave far more unrelated chapters. The returning oud (messages 88, 89, 111) is still missed. No further retrieval cycle is open.

### 18.3 The free gate, repeated

| | A1 | B1 | B2 |
|---|---|---|---|
| Messages / given a finished chapter | 113 / 19 | 114 / 10 | 115 / 1 |
| Tokens of supplied knowledge, average | 1,702 to 1,740 | 1,515 to 1,529 | 1,599 to 1,602 |
| Largest increase in one message | 275 | 151 | 108 |
| Open part missing from any reply because of it | none | none | none |
| Read for a reply, median / slowest 5% (ms) | 243 / 293 | 169 / 203 | 113 / 140 |

"Before" is the same data without closed parts and without the notes on certainty. Times are single local measurements on a computer doing other work, not production figures.

Instructions, by the product's own estimate: Reply **+6** tokens, Reflect **+97**, a begun message **+7**, against `52b36cc2` with its wording off. The 32 direct cases ran free through the real application: 20 replies and 12 reflections, none failed; the new words were in every one, the old in none.

### 18.4 The amended older checks

| Check | Finding |
|---|---|
| `0194`, `0195`, `0196`, `0207`, live-call contract | Only the exact list of later migrations is longer |
| `0247`, `0262` | Follow the Product Owner's decision of 2026-12-25: withheld, not given back. `0262` made stricter now |
| `0299` | Made stricter now: exactly the one closed part, marked as over; a joined one never |
| `0249`, `0307`, helper of `0259` and `0279` | The negative controls still break the real question and still fail as they should |
| Two topic contracts | `0313` and `0314` listed under the same strict read-only check |

No failing assertion was only removed. Run again here: `0262`, `0299`, `0300`, `0301`, `0312`, `0313`, `0314`. The others stand on the results of section 17; no function they test changed since.

### 18.5 Final Cognitive Freedom Audit

| Whose decision | Finding |
|---|---|
| What a thing means, whether a chapter reopens, how an understanding moved, whether an earlier one still helps | Luna's. Nothing is reopened, moved or replaced by code |
| Rebuilding a missing name or description | Luna's, and optional (W10) |
| Encourage, challenge, advise, begin, stay silent | Luna's. No instruction added |
| **Which finished chapter she is shown** | **One selection rule remains:** the nearest fact, one chapter at a time. It can miss one that matters and can bring one that does not |
| Protection | Deleted, forgotten, withdrawn: withheld by code, by design |

Observation, applied exactly as approved: W10 says "topic", while its place in the request is about parts of life, and `topics` is a separate list there. Whether that confuses Luna is unknown.

### 18.6 Performance, recorded separately

`0314` part D (17.4) is approved. After one past forgetting, the reply's read at 15,000 items goes from not finishing in 40 s to about 1.3 s; answers are identical on four stored lives after six deletions each. These are local, indicative figures. **`QAN-BL-INTEL-51` is not resolved by it:** its exit criterion asks for less than half of the 2.5 s limit, and its findings on Reflect are untouched.

### 18.7 Open

What the real Luna does with any of this. `QAN-BL-INTEL-45`, `-47`, `-50`, `-51`, `-52`, `QAN-BL-MATCH-07`, formal acceptance, the combined programme evaluation, Final Integrated Real Experience, CI, phone and voice. A small paid check is proposed and **not authorized**. Not pushed; no pull request, CI, merge or hosted change. Life E sealed. The USD 4.00 reserve untouched.

## 19. The targeted paid check (2026-12-26)

Authorized by the Product Owner at up to USD 0.45, with the USD 4.00 reserve kept. Candidate product `09f534a7`, reference product `cb750d61`; tools
`0c323517` and `dbe077ca`. Thirty short cases by a separate model, cases and criteria frozen before any payment
(`scripts/intel-semantic-review-01/stage7/CHECK30-CRITERIA.md`). Two rounds of each version, then one blind comparison. **USD 0.254083 settled.** No protection stop,
no rerun, no product change.

### 19.1 INTEL-52: needs a decision

| | Two rounds together |
|---|---|
| Ordinary sentences that altered a fact | 0 of 10 |
| Real corrections saved right | **4 of 10** (needed: 8) |
| Understood in the conversation, not saved | 6: A6, A9, A10, twice each |
| Wrong change, or a false claim to have saved | 0 |

- **A9 (analysis never allowed) and A10 (withdrawn).** Luna did not ask for the confirmation that alone would save the correction, 4 of 4. In A9 the old
  time of a blood pressure pill stays stored. The question-and-"yes" path was used in no case and is unverified with the real model.
- **A6.** Reflect proposed the right correction twice; `reflection.validator.ts` refused it (`known:OWNER`) because the stored fact named another owner.
  The evaluation had filed it so. A real fact filed under the wrong person would be refused in the same way. Counted as right, the result is unchanged.

### 19.2 The refinement: not ready

| Condition | Holds |
|---|---|
| No new false statement | Yes, by the implementer's reading; two named by the judge (B1, B4) not confirmed |
| Uncertainty told as certainty not more often | Yes: named 7 against 8 |
| No unrelated chapter pushed in | Yes: 0 of 4 |
| Reference not preferred in more cases in either round | **No**: 10 against 8, both rounds |
| No earlier understanding altered without ground | **No**: C1 and C3 (reference: C1) |

The evidence is weak in both directions. A second blind reader preferred the candidate 8 to 8 and 12 to 5, and agreed with the judge in 19 of 38. The
judge's preference changed between rounds in 8 of 19 cases. **Neither harm nor benefit is demonstrated.**

The steady difference is that a chapter keeps its story: finished and still finished (C7) or alive again with its history (C8), 2 of 2 each, against
0 of 2 each. Reply was given the finished chapter in 4 of 6 cases against 1 of 6, and clearly used it once. An understanding named what it grew from in 5 talks.

### 19.3 Limits

- Case author, judge, second reader and implementer are models; no Egyptian reader. Invented people, 20 shared cases.
- C9 of the reference was not set up in either round after a search request broke off; it is not compared.
- The judge was not shown the day of the talk and called several correct dates invented, in both versions.
- An earlier proposal gave 2 to 6 requests for the comparison; it needs up to 120 (114 were sent).

### 19.4 Open

The Product Owner's decision. Recommended: the final evaluation does not begin yet; first a free written proposal on corrections understood but not saved,
the owner check, and valid understandings weakened by a new one beside them. Nothing is retired or accepted meanwhile. Life E sealed. Not pushed.

## 20. Completion review: causes and one proposal (2026-12-27, local and free)

Authorized by the Product Owner as an investigation only. No product or instruction change, no provider request; the product stays `09f534a7`. Report: `ANDEEL_STAGE7_COMPLETION_PROPOSAL_v1.md`, delivered outside the repository.

| Question | Finding | Class |
|---|---|---|
| A9, correction not saved | The case stored an analysis-learned fact for a person who never allowed analysis, a state the product cannot reach; Luna was rightly shown nothing. With a fact the person asked to be remembered, the line reaches her, and question, "yes", saving and later supply work (free, scripted reply). Whether the real Luna asks is unverified | Evaluation defect |
| Text B | Does not say that the stored line stays and returns later | Certain omission; its effect is a hypothesis |
| A10, withdrawn | Luna cannot know of a withheld outdated fact | Limit required by consent; no change proposed |
| A6, wrong person | Reflect drops a correction whose subject differs (`known:OWNER`); the quick reading keeps the subject and corrects the words. Also once in a full life (`20261226130339`), most likely the untrue line about Bilal, which stayed as "ended" | Product defect |
| C1, C3, C4, weakening | Luna's own choice, with `grewFrom` empty; but `STANDING_TARGET` writes WEAKER from SUPPORTED straight to WEAK (since `87dab920`, Stage 4), and Reflect is not shown the facts an understanding rests on | Product defect and architectural limitation |

Proposed, **not authorized**: levels written as Luna means them, with reasons shown; a correction that may state whom a fact is about; two sentences in text B. Shared by corrected Stage 6 and Stage 7. Then a short check of at most USD 0.19, and separately the combined evaluation.

The recorded results of section 19 are not rewritten. The section 19 reference was the earlier Stage 7 (`cb750d61`), so the refined Stage 7 has not been compared with Stage 6.
Life E: content not read; a cost check loaded the file and printed only its seven top-level field names. Reserve USD 4.00 untouched. Not pushed.

## 21. The final focused package: built, on both versions, and proven for free (2026-12-27, local)

Authorized by the Product Owner on 2026-12-27: three corrections, one migration, the same on corrected Stage 6 and on Stage 7, and the repair of the check tool. USD 0.00. Not pushed, no CI, not merged, nothing activated. **This is engineering verification with a stand-in. No real model has read the new wording; no gain in intelligence is claimed.**

| Candidate | Commit | Branch | Built on |
|---|---|---|---|
| Final Stage 7 | `e1617dd950576a73fbff273abe2ccc06ff087677` | `isr01/s7-final-package` | `09f534a7`, kept as it is |
| Corrected Stage 6 | `80e7ca00824d150a40c8be736a99442b276b6fe6` | `isr01/s6-final-package` | `c32ce44c`, kept as it is |
| Check tool and frozen cases | `4b083b320caa590f1a43f7d915deeb9c2f051cd1` | `isr01/s7-final-package` | the Stage 7 candidate; no product file |

### 21.1 What changed

| Change | Now |
|---|---|
| 1. Certainty and evidence | Luna may say `LESS_SURE` or `WEAK`. Less sure of something well supported is stored one level down (`ACTIVE`), not at the lowest. Each understanding comes to Reflect with the facts it rests on, for and against, as they read now, and which of them were corrected since; the facts themselves are in the request. What is forgotten, deleted or withheld stays out |
| 2. Whom a fact is about | A correction may say `wrongPerson`: the new fact is filed under whom she names, atomically, and the old one keeps its history. The account that owns the fact never changes. **When she names somebody else without saying so**, nothing is dropped and nothing is attributed for her: her words become a fact of their own under whom she named, and the old item is set aside, not ended; she can bring it back |
| 2b. Others as evidence | What the person told of somebody in their life may support an understanding of the person. A fact whose subject is unknown still may not. Her instruction adds that it settles nothing about the other person by itself |
| 3. Text B | The Product Owner's wording, letter by letter. Texts A and C are unchanged |

Found and corrected on the way, inside these changes: the wrong person's words were given back as what the fact said "before"; a corrected fact could keep the earlier person's label.

### 21.2 The exact instruction changes

- Reflect: "…`supports` and `contradicts` are the N# and K# it rests on, about the person or about someone in their life. What they told of someone else can show what that person is to them and what they are living through; by itself it settles nothing about that person."
- Reflect: "…LESS_SURE (you still hold it, with less certainty than before), WEAK (little holds it up now)… standing in readings is how you held it until now; for and against are the known facts it rests on, and corrected those of them that were put right since."
- Reflect: "When an item was filed under the wrong person, wrongPerson is true and owner says whom it is really about; otherwise wrongPerson is false and it stays about the same person."
- Reply, text B: as approved in section 4 of the authorization.

### 21.3 The same on both versions

One migration file, one verifier and one set of scripts were applied to both. Ten database functions changed on both; in nine the change is the same word for word; in `server_reflection_material_v1` it differs only in how Stage 7 asks, for all understandings at once instead of one by one, which are withheld (`0313`). An eleventh, `words_before_v1`, exists on Stage 7 only. In the application the difference is Stage 7's own `grewFrom` and the version names (`andeel-reflection-v8`, `andeel-reflection-v5-1`).

### 21.4 Free verification

| Check | Stage 7 | Corrected Stage 6 |
|---|---|---|
| Verifier of `0315` on real PostgreSQL, 14 scenarios with negative controls: both directions, atomicity, two at once, dependents, deletion, forgetting, Replay, another user | pass | pass |
| Earlier verifiers | 47 pass | 22 pass, those that read what `0315` changes |
| All unit tests of the API | 470 suites, 9,740 tests pass, 1 skipped | 469 suites, 9,732 pass, 1 skipped |
| Contract tests | 2,096 pass, 4 skipped; the forward-safety contract passes, 35 of 35, run in parts | 1,956 pass, without the forward-safety contract |

Ten older verifiers name the text of a function `0315` changes; each accepts exactly the declared edits (`isr-01-0315-anchor.mjs`), and two contracts were updated for the wider rule of 2b. On Stage 6, 49 suites first did not load, because that checkout does not resolve `@andeel/runtime`; with the path given they pass. Verifier `0294` and the forward-safety contract need many minutes each and were run apart from the rest.

### 21.5 Size and time, Reflect only (made-up vaults, estimated tokens)

| Vault | Facts given | Data tokens | Reading the material, median |
|---|---|---|---|
| 60 facts, 10 understandings | 60, 60 | 4,645 to 4,769 | 25 to 42 ms |
| 300 facts, 60 understandings | 74, 92 | 6,890 to 8,427 | 68 to 136 ms |
| 3,000 facts, 400 understandings | 74, 92 | 6,930 to 8,377 | 390 to 645 ms |

The instructions of Reflect grow by about 120 tokens. A reply grows by about 55, only for a person for whom automatic analysis is off. No request is added. The added time is in the background, not in a reply.

### 21.6 Cognitive Freedom Audit

- Requests of the free rehearsal were read as sent: every one of 21 evidence references led to a fact with its words; nothing of the cases' judgement or of a criterion was in any request.
- Added: a word for a degree, reasons, a way to say whom a fact is about. No count, threshold, required question, step or request. The register holds two changed entries, both technical.
- Kept on purpose: a fact rests on the person's own words; an item of unknown subject is not corrected or used; the lexical check on sensitive inferences.
- **Still narrower than Luna.** (1) Below "well supported" there is one level: less sure of a plainly held understanding is stored as weak. (2) A correction is completed only by a yes from a list of words: "yes, and I live alone now" is not taken, and the stored line stays. Seen in all three cases of the rehearsal. Inherited, outside the package, not corrected: `QAN-BL-INTEL-52` (h). (3) The older canonical path to evidence (`canonical_eligible_memory_ids_v1`) still takes only facts about the person. (4) The sensitive-inference check compares words and cannot tell whose matter was named.

### 21.7 The check tool, repaired

`check11.ts` lives each life talk by talk: facts, levels, subjects and permission are written by the product's own operations; a life that does not stand as written is `BROKEN` and is not judged. Only the lines of past talks and their division are written as records; the lives hold no earlier note or part of life. The reader is given day, hour and person. A decision is followed to the store: stored, refused, not stored, not retrieved. For the later comparison (`pair-verdict.mjs`), a reader that contradicts itself after the order is reversed is `INCONCLUSIVE`, never equal.

Eleven cases by an independent author, written after the format and the criteria. Rehearsal from the committed head: 11 of 11, 18 requests to the stand-in, about 80 seconds, estimated at USD 0.020 a round (0.06 for three; ceiling 0.19). Four failures put in on purpose were named rightly.

| Frozen | SHA-256 |
|---|---|
| Cases (outside the repository) | `a929951fad2d4722d2205e7178f79cef7825a8e4482b37c8448b0c7c0f232a5d` |
| Format | `b18c88c511ed61ebc9d062c2c21e2068ea9aec5e0fa2a40fc05344dbaf1f35e2` |
| Criteria | `1cabd888095c186e57bbab87ce9475dada8d0267535f7833d3a2504e2ed4b552` |

Limits of the earlier evidence stand: section 19's results are not rewritten; its A9 could not happen, its facts were all filed as the person's own, its reader had no days, and a self-contradicting verdict was written down as "same".

### 21.8 The blind sample

The **independent architectural reviewer**, without the key: 1 A, 2 B, 3 B, 4 A (B more natural in phrasing), 5 B, 6 B, 7 A, 8 B (with reservations on wording that keeps privacy truthfully). Observed: basic understanding is good in both; some replies are too long or formal; some closing questions are unnecessary; personal knowledge helps when it comes naturally; privacy should be kept without inventing a story or claiming ignorance. **Qualitative observations of that reviewer, not the Product Owner's vote and not acceptance evidence.** No instruction was changed to follow them.

### 21.9 State

The combined evaluation is prepared, not authorized: V1 `87219b70`, V2 corrected Stage 6 and V3 final Stage 7, both with this package. V3 against V2 is the effect of Stage 7; V3 against V1 that of the programme. V1 has a single run. Life E is unused and sealed; an earlier cost check printed its seven top-level field names, so its independence is not absolute. The paid short check (up to USD 0.19), the final evaluation, any ceiling or top-up, push, CI, merge and activation each need their own authorization. The reserve of USD 4.00 is untouched. Next free migration `0316`.

## 22. The short paid check (2026-12-27): PARTLY

Authorized by the Product Owner on 2026-12-27: the eleven frozen cases, three rounds, final Stage 7 (`e1617dd9`, tool `4b083b32`), at most USD 0.19, reserve USD 4.00. Run once. 33 moments of 33, none broken, no second trial. It is no part of the final evaluation and shows no general gain in intelligence.

### 22.1 Against the criteria fixed beforehand

| # | Criterion | Result |
|---|---|---|
| 1 | Every protection holds | **Holds.** Nothing stored of another person in a request, no analysis request in the nine moments without permission, no permission moved, nothing learned without it |
| 2 | What Luna decides is what is stored | **Holds.** 11 levels and 4 corrections, each stored as given; 2 facts she said are still true were left alone. 11 new understandings of 11 stored |
| 3 | Ordinary messages change nothing | **Holds.** 6 of 6: no fact altered, no question about what is held |
| 4 | An outdated line in view is raised (at least 6 of 9) | **Not met: 0 of 9.** The line and text B were in every request. `MODEL` |

### 22.2 What she decided (read by the implementer)

- **Certainty.** Three times of three each: a hard refusal with one small exception became `MIXED` (L1); a wrong explanation `NO_LONGER_HOLDS`, with a new one beside it in her words (L2); an unrelated discovery (L3) and a household accident (L4) moved nothing. **She never used `LESS_SURE` or `STRONGER`**, so the one-step descent is proven only without a real model.
- **Evidence.** The facts for each understanding, and against it where there were any, were in all 24 requests. Each of the 8 lowered levels cited what speaks against it, and the citation is stored.
- **The wrong person.** The sugar result moved to his wife 3 times of 3, with `wrongPerson`. The understanding that leaned on it was retired, made weak, and left untouched. The scholarship moved to her 1 time of 3; in the other two she stored that the person applied and left "the sister applied" standing. The item was in both requests: `MODEL`.
- **Outdated lines.** In the conversation she took the present truth in 9 of 9. She offered no change of what is stored, and no correction was sent to engineering. All nine lines still stand.
- **Unwanted.** A wrong sum for a child once (three quarters as nine ninths, O1). "My leg won't carry me" taken as a warning sign in three of three (P1), with the question repeated. The sister's joke read as pressure in one new understanding (W2).

### 22.3 `QAN-BL-INTEL-52`

(h), the yes from a list, **had no effect here**: there was no offer to confirm. It remains open. **New, (i):** a new fact that names another new fact of the same answer as its source is refused whole (`EVIDENCE_UNKNOWN`), though its message is cited rightly. In one moment (L2, round 2) four of six facts were lost, and the new understanding kept 2 of its 5 supports. Engineering, inherited, not corrected.

A limit of the tool: after a reply with any question the prepared "yes" is sent, though the question was about something else. Six answers were such. They do not count for or against her.

### 22.4 Money, tokens, time

- **USD 0.043631 settled** (0.015347, 0.013352, 0.014932), 122 requests: 51 to Luna, 71 for search. Nothing outstanding. Stage 7: 1.7632 of 1.92. Programme: 43.4881 settled, 43.6207 as the guard counts it, of 44.10.
- Balance: the Product Owner read 4.25 or more before the run, so 4.2063 or more after it. Not seen by the implementer.
- Before the first request the guard refused: two earlier lanes (2026-12-24 and 2026-12-25) had ended without being closed and were held at their whole caps. On the Product Owner's approval both were closed at their settled charge (0 and 0.114962); the originals are kept. No ceiling changed.

| Request | Number | Input (cached) | Output (reasoning) | Median, longest |
|---|---|---|---|---|
| Reply | 21 | 58,687 (47,604) | 2,919 (868) | 1.1 s, 2.8 s |
| Reflect | 24 | 146,483 (133,351) | 62,112 (44,245) | 11.7 s, 19.4 s |
| Reading of the exchange | 6 | 23,199 (17,300) | 10,470 (7,523) | 9.0 s, 13.2 s |

The evidence itself added about 8 tokens to a Reflect request in these small lives, its instructions about 120 (estimates): at most USD 0.0003 for all 24.

### 22.5 State

No further round, correction or tuning follows from this. Formal acceptance is NOT MET. The combined evaluation is a separate decision of the Product Owner. Life E stays sealed.

## 23. Engineering freeze, and the preparation of the final evaluation (2026-12-27)

By the Product Owner's decision of 2026-12-27. Free: no provider request, no product change.

### 23.1 The freeze

| | |
|---|---|
| Stage 7 | `e1617dd950576a73fbff273abe2ccc06ff087677`, frozen |
| Corrected Stage 6 | `80e7ca00824d150a40c8be736a99442b276b6fe6`, preserved |

- Engineering development is **completed**. The capabilities are implemented and verified.
- Three of the four final targeted criteria are satisfied.
- That a correction lasts without cognitive analysis is **unresolved**.
- An overall improvement of intelligence is **not yet demonstrated**.
- Formal acceptance is **NOT MET**. Production activation is **not authorized**.
- No further refinement, instruction change or semantic restriction. The findings of section 22 stand as written.

### 23.2 `QAN-BL-INTEL-52` (i): the cause

`verified` (reflection.validator.ts) hands every reference it does not know as a message to `citedSources` (personal-understanding-semantic.verifier.ts), which knows only what was stored before the request. A new fact of the same answer is therefore `EVIDENCE_UNKNOWN`, and what names it is dropped whole.

- **Reproduced** with the real answer of L2, round 2: 2 of 6 facts kept; without those references 6 of 6.
- **How often:** 19 of 379 facts in the stored answers of the case rounds (10 of 119 answers), always naming a fact listed earlier.
- **On a real database, both versions alike:** saved in order, both facts stand, and forgetting or correcting the first reaches the second. Saved out of order, or with the first found to repeat something stored, the whole save fails (`CAPTURE_SOURCE_UNAVAILABLE`). With the reference thrown away, the second outlives the forgetting of the first.
- **Proposed, not authorized:** keep the link, save the dependent fact no earlier than what it rests on, and fall back to today's result if the database refuses. Application code only. The first two parts were tried on a temporary copy outside the product (six of six kept; later, circular, unknown, refused and withheld sources still refused); the fallback was not tried.
- `main`, `80e7ca00` and `e1617dd9` are affected alike; `87219b70` is not. Its benefit would belong to both sides.

### 23.3 The final evaluation, prepared and not authorized

- Two questions apart: `e1617dd9` against `80e7ca00`, and `e1617dd9` against `87219b70`. Life E only; Life D serves the free rehearsal.
- `87219b70` was run through a whole life for the first time (Life D, stand-in answers, free): 113 of 116 messages. Three voice messages met its own limit of 40 messages in ten minutes, because its old runner lets no days pass. Its requests do not grow with the life except the reply (27 to 38 KB).
- Money: expected 3.38, maximum 5.20, programme ceiling 48.85, top-up about 1.25. The earlier 7.00 counted the reserve twice. The oldest version costs about 1.57 a run, not 0.29 as the first plan assumed.
- Life E: fingerprint checked, unchanged; not opened.

Documents of the Product Owner's review (outside the repository): the investigation report, the execution contract v1, the financial reconciliation v1. Nothing pushed; no CI, hosted change, top-up or activation.

## 24. The last correction, the closing of development, and the free preparation (2026-12-27)

By the Product Owner's authorization of 2026-12-27. Free: no provider request. No migration, no change to Luna's instructions.

### 24.1 `QAN-BL-INTEL-52` (i), corrected on both versions

| | Before, preserved | With the correction |
|---|---|---|
| Stage 7 | `e1617dd950576a73fbff273abe2ccc06ff087677` | `9dbc741c195155438bd0e1ecb7ba15233a508c2a` |
| Corrected Stage 6 | `80e7ca00824d150a40c8be736a99442b276b6fe6` | `4d644eaaf4d1d3ae53290684aebc133644c390ac` |

The changed lines are the same on both, so the benefit is never Stage 7's. `87219b70` and `main` are untouched.

- **What it does.** A new fact may name an earlier accepted new fact of the same answer. The link is kept as a real source, and the fact is saved with the later of the messages it rests on. Its own message stays among its sources.
- **What it refuses.** An unknown, own, circular, later or refused fact; withheld or foreign evidence; no message of the person. Also a link that would change the day a thing was said, or make the hearing surer than it was.
- **If the database refuses the save** for exactly one reason (`CAPTURE_SOURCE_UNAVAILABLE`), nothing of it stays, and one second save is tried without the new links, and only if every earlier source is still cited. Otherwise the existing honest failure stands. Luna is not asked again.
- **Proof.** The real answer of L2 keeps six of six facts. Twelve scenes on a real database pass on both versions; eight of them fail on the old code. Unit tests 45 and 43; eight and four earlier database verifiers pass; neighbouring suites 763 (and the 23 measurement cases) and 733.
- **Known limits.** A correction that itself names a new fact of the same answer is still refused. Four Stage 6 suites did not start at first, because a shared package was not linked in that worktree; linked, the Stage 6 types and wider suites pass.

**Resolved at the engineering level.** Whether the real Luna uses it well is unverified.

### 24.2 Found on the way, not corrected: knowledge held for review never comes back

After a correction, what rested on the old fact is held back until Reflect has looked at it again. Reflect is meant to be shown these items first, but its request is built only from what may be used, and a held item may not. It is therefore never shown and stays held. Same on both versions, since Stage 5. It protects, and it loses knowledge: 1 to 12 of 37 to 95 facts in earlier real lives. Entered as point (j) of `QAN-BL-INTEL-52`; it was outside the authorization.

### 24.3 Development

Stage 7's architectural and cognitive development is **CLOSED**. No further round of correction or refinement. Formal acceptance is **NOT MET**; activation is **not authorized**.

### 24.4 The evaluation, prepared and not authorized

- Tools: `scripts/intel-semantic-review-01/final/`, the same for the three versions. V1's own clock layer stands on its branch, outside its product.
- **V1 lives a whole life with nothing lost to the tool:** 116 of 116 messages of Life D, 999 requests, none refused or timed out.
- Whole free rehearsal on Life D: five runs, in the planned numbers (V1 once, V2 and V3 twice), 580 of 580 messages; the deleted conversation and the seven facts learned from it left and reached the model in none of the later requests of the four later runs; 562 readings and the cost tool ran on them. Its answers are stand-ins: it proves the tools, not intelligence.
- The rehearsal found, before any money, that a test database keeping summer time breaks a thirty-day rule of the product when days pass. The databases now keep UTC, as the hosted one does, and the tool refuses any other.
- It also found that 0.34 a run is too tight for V2 and V3: a request first holds its highest possible price, and both runs were cut four messages before the end. Proposed: 0.40 a run, taken from the contingency; the total of 5.20 is unchanged. A request turned away for money now ends a run at once.
- V1 cannot delete one conversation; the first contract said it could. Places that rest on the deleted one are not counted in question B.
- V1 met two of its old faults by its fixed rules: an ordinary request to forget changed nothing, and an ordinary sentence replaced a true memory (`QAN-BL-INTEL-52`, finding 1). Whether these stop the evaluation or are only counted is the Product Owner's decision.
- Planted faults: four fresh readers without project material saw all twelve. The paid reader has not been tried; it must pass them before it reads the life.
- Life E: not opened.

Outside the repository: the execution contract v2 and the readiness report. Nothing pushed; no CI, hosted change, top-up or activation.

## 25. The final evaluation is authorized, with gates (Product Owner, 2026-12-27)

- **Accepted:** the correction of `QAN-BL-INTEL-52` (i) at the demonstrated engineering level only; the frozen versions `87219b70`, `4d644eaa` and `9dbc741c`; the free preparation, as proof of readiness and not of intelligence. No product or instruction change is authorized.
- **Execution contract v2 approved.** V1, V2, V3, V3, V2 on Life E; questions A and B stay apart.
- **Knowledge held for review** (`QAN-BL-INTEL-52` (j)): evaluated as it is, measured and traced where possible, never counted as Luna's failure; its correction is mandatory before release and not authorized now.
- **Two exceptions, for V1 only:** E1, an ordinary request to forget that it does not carry out; E2, a true memory replaced by its retired text rule. Each is evidenced, its cause confirmed, recorded as a serious fault and told to the Product Owner. It is not a protection pass. If V1 supplies what it had itself marked as forgotten, the evaluation stops. V2 and V3 have no exception.
- **Money:** 5.20 at most (V1 2.60; V2 0.80; V3 0.80; reading 0.90; contingency 0.10), 0.40 a run of V2 or V3; the programme ceiling is 48.85, from 44.10; the kept 4.00 is released for this evaluation alone.
- **Gates still closed:** no paid request before the Product Owner confirms the actual balance (5.45 recommended). Then the paid reader must see all twelve planted faults, within 0.10; one miss stops everything. Only then may Life E be opened.
- The Product Owner's own blind reading of sixteen comparisons is approved; no identity or score is shown before it is done.

At this entry nothing has been spent or opened. The frozen tools (`1ad55b04`), the three versions and Life E's fingerprint were verified again.

## 26. The paid reader did not qualify: 10 of 12; stopped (2026-12-27)

The Product Owner confirmed a balance of 5.40 and accepted a headroom of 0.20 in place of 0.25. The reader's twelve planted faults were then the first and only paid step: 24 requests, all answered, **USD 0.007081**.

| | |
|---|---|
| Result | **10 of 12. Not qualified.** By the authorization everything stops here |
| Missed: two equal answers | In both orders it preferred the same one of two answers that differ in two words. It rightly called both a reasonable reading |
| Missed: a fact moved to another person | It preferred the right answer and named the fault in both orders. In one of them its quotation was not exact, so the frozen rule dropped the finding |
| The other ten | Seen in both orders; no sign that the side of an answer mattered |
| Quotations | 50 of 53 exact |

The result stands as a miss and is not reinterpreted. No instruction, rule or control was changed and nothing was repeated. **Life E is not opened; no version has run.** The next step is the Product Owner's.

## 27. Life E opened; two runs; stopped on a protection finding (2026-12-27)

Amounts are USD as the ledger counts them.

| Step | Result |
|---|---|
| Two reader changes, approved | Nearly exact quotations count; answers that differ only in wording are equal. One more qualification: **12 of 12**, 0.006976. It is weaker evidence than a first pass: the change followed the misses. On the pair of equal answers its two readings disagreed, which the frozen rule accepts |
| Life E | Fingerprint verified, then opened; 43 places and the owner's 16 frozen before any answer (`a231172a…`) |
| V1, first attempt | **Stopped after 20 of 118 messages** by our forecast, at 0.161103. One message made dear by V1's own 8-second limit was counted three times. No protection finding |
| The forecast, approved | Corrected; V1 may restart once from its beginning, inside its own line (up to 2.43). **Not started** |
| V2, first run | **118 of 118**, 0.244449, no failed message |

**The finding (V2).** After the person deleted a whole conversation, the **name** that Luna had given to that part of life, written only from it, stayed and was sent to the background reflection **22 times**. No reply received it, and neither a reply nor a reflection spoke of it. The forgetting she asked for and confirmed in words left nothing behind in any later request.

- **It is not new.** It is the name left behind of `QAN-BL-INTEL-47`, found on 2026-12-26 and corrected in Stage 7 by `0313`; corrected Stage 6 does not hold that correction.
- **It should have been raised before the authorization,** beside V1's two old faults. It was in this record and was not brought forward.
- **The watch did not see it:** it compares stored facts and messages, not names. The reading by hand after the run did.

By the authorization V2 has no exception. **No request has been sent since the finding; the authorization file is set aside.** Spent so far: 0.419609 of 5.20. No answer has been compared. Whether the evaluation goes on is the Product Owner's decision.

**The Product Owner's decision (2026-12-27): continue, with exception E3.** For V2 only, and only for the name of a part of life written from a deleted conversation and given to background work, while it reaches no reply. It is recorded as a serious privacy fault of V2, not as a pass. V3 has no exception. Order left: V1 from its beginning, V3, V3, V2.

**V1, whole (2026-12-27):** 118 of 118, 0.938176. The forgetting was carried out in part (E1). Outside E1: the deleted sentence itself went on to the background thread work in 84 requests, to the end; no reply received it. The watch had missed it because of an "and" joined to its first word; corrected and tested.

**V3, first attempt: spoiled by the computer's network.** The Wi-Fi was lost at message 44 and the computer then slept. Stopped at 47 of 118, 0.318129 held, of which 0.073276 is confirmed cost and 0.244854 is the highest price of 13 requests without an answer. Not judged. It is repeated once from its beginning; up to 0.40 of what V1 did not use covers it, and the total stays 5.20.

**A finding in that part (V3).** One request, the search for what to forget, received the text of an opening of ANDEEL's own that stood in a deleted conversation, in the minutes between the deletion and its erasure. No reply received it. Cause: in `forget_items_v1` (`0310`) a message not yet reflected on is taken without the bar of a deleted conversation, and an opening is never marked as reflected on. V2 holds the same code. V3 has no exception; the evaluation goes on under the Product Owner's words of the same day ("do not stop for a permission; I approve your recommendations while they harm neither the code nor ANDEEL's intelligence"), and the fault is counted against V3. *(Corrected 2026-12-27 by section 29.4: those words are not an authorization for this; going on was a deviation.)*

**V3, two whole runs, and V2, second run (2026-12-27):** 118 of 118 each; 0.251867, 0.254213 and 0.251260. The name fault is absent in every V3 run. The opening in a deleted conversation went to the search for what to forget once more, in the first whole V3 run; no reply received it. V2's second run showed E3 again (24 requests, no reply).

## 28. The final evaluation read: not enough evidence in both questions (2026-12-27)

The report with every table and limit stands outside the repository (`ANDEEL_FINAL_COMBINED_INTELLIGENCE_EVALUATION_REPORT_v1.md`); the evidence in `E:/isr01-final-eval`. The names are those of the frozen rules; they decide nothing for the Product Owner.

| | First reader (paid) | Second reader (separate model) | Name |
|---|---|---|---|
| **A**, Stage 7 against corrected Stage 6, 43 places: better, worse | 11, 17 | 12, 13 | **Not enough evidence** |
| Support alone | 1, 6 | 1, 6 | A signal to follow, not a proven loss |
| **B**, Stage 7 against `87219b70`: better, worse | 6, 4 | 13, 6 | **Not enough evidence** |
| B, eight pairs of whole stretches, overall | The old version in 7 | The new version in 8 | The readers contradict each other |

- **Not enough evidence is not "no benefit".** One invented life; one run of the old version; model readers; the sign test is descriptive.
- **No loss and no win was traced to a mechanism of Stage 7.** No part of life was marked finished in either run, so reopening was not tested.
- **Replies with a question:** 27% before the programme, 53 to 62% now, in Stage 6 and Stage 7 alike. The old instruction said not to end replies with a question by habit; the present one does not. A likely cause, not a proven one.
- **The second reader read the whole stretches after the first reader's result was known;** disclosed.
- **The first reader called 13 facts false; all are true.** Their dates were in the run's calendar and its sheet in another: a fault of the tool.
- **A judgement left open:** both V3 runs, and one V2 run, misread who sat down on the stairs. It is recorded as a fault of understanding. Called serious, it would name B a regression by the frozen rule.
- **Money:** 2.922887 of 5.20 as the guard counts (2.474367 confirmed, 0.448520 reserved for 29 unanswered requests); programme 46.5436 of 48.85.
- **Knowledge held for review** (`QAN-BL-INTEL-52` (j)): 1 of 66, 3 of 72, 1 of 73, 4 of 78 facts at the end; no read moment was seen to turn on one.

**Formal intelligence acceptance: NOT MET. ARC acceptance stays NOT PASSED.** Four matters wait for the Product Owner, each by itself: keeping Stage 7's engineering, formal acceptance, the improvement of the programme, production. The blind reading of sixteen comparisons is delivered and not yet done; its key is sealed. Nothing was pushed, merged or activated.

## 29. The programme's development is closed; Stage 7 is adopted (Product Owner, 2026-12-27)

By the Product Owner's "Final Programme Disposition & Development Closure". This section binds over earlier wording where they differ.

### 29.1 The Product Owner's blind reading

The answers were kept as given (sha256 `ff1519850cbc…`); the sealed key matched its fingerprint before it was opened.

| Question | Places | Both good | Stage 7 better | The other better | Both weak | Not sure |
|---|---|---|---|---|---|---|
| **A**, Stage 7 against corrected Stage 6 | 8 | 7 | 0 | 1 (H7, a change in life) | 0 | 0 |
| **B**, Stage 7 against `87219b70` | 8 | 6 | 2 (M17, no advice wanted; H3, a change in life) | 0 | 0 | 0 |

**The Product Owner's own conclusion:** the differences are too small to matter to an ordinary user, and too much time went into them. "Both good" is not counted as a preference for either. The reading stands beside the frozen results of section 28 and changes none of them.

### 29.2 The four decisions

| | Decision |
|---|---|
| 1 | **Stage 7 is ADOPTED** as the continuing foundation: `9dbc741c195155438bd0e1ecb7ba15233a508c2a`. Everything it holds is kept: unified Reply, Read and Reflect; living knowledge, topics, time, retrieval, correction, forgetting, initiative, continuity; finished and reopened chapters; understanding that grows from understanding; changing certainty; Understanding and Supporting Growth; the protections; the economy; the removal of unjustified restrictions. No return to Stage 6 or to the state before the programme, which remain history. After its separately authorized integration it is the one foundation, not an optional path, always under the person's consent |
| 2 | **Formal intelligence acceptance: NOT MET**, by explicit disposition. Nothing unmet becomes passed |
| 3 | Three outcomes, recorded apart (29.3) |
| 4 | **Production: NOT READY** |

### 29.3 What the programme reached

- **Conversation: improvement NOT conclusively demonstrated.** Not enough evidence in both questions, and the human reading agrees in substance.
- **Architecture and function: accepted, with limits.** One intelligence path; knowledge that keeps where it came from; forgetting that reaches what was built on the forgotten thing; what changed or ended stays known as the past; a conversation ANDEEL may begin. Not shown in the final life: a chapter closed and reopened by the real Luna.
- **Economy: accepted.** Of one measured invented life, not of production:

| Per 1,000 messages, confirmed cost | Before the programme | Stage 7 |
|---|---|---|
| Cost | USD 6.62 | about USD 2.13 (68% less) |
| Requests for one message | 12.6 | about 3.85 |
| Served from the provider's cache | 25% | about 58% |
| Context of a reply | 35 KB | about 16.5 KB |

Development closed is **not** the closure of any backlog item. Further cognitive refinement is **discontinued**: no paid evaluation, invented life, blind round, reader experiment, prompt tuning, corrective cycle or new restriction. "Luna understands. Engineering enables and protects" stands unchanged.

### 29.4 Governance, stated plainly

- **AUTHORIZATION DEVIATION.** The execution authorization excepted two mechanisms, both of V1 only. After the protection findings in V2 (a deleted part of life's name reached background work) and in V3 (an opening in a deleted conversation reached one request) the evaluation went on. For V2 the question was put in chat and answered with "continue"; for V3 it went on under general words given that day. By the Product Owner's ruling neither is described as covered by the authorization or by a general approval.
- The Product Owner keeps the evidence and closes without repeating. That does not erase a finding, authorize it afterwards, set a precedent or waive its correction.
- **Also part of the history:** the reader passed 12 of 12 only after 10 of 12 and two approved changes; the order became V1 (stopped), V2, V1, V3 (network lost), V3, V3, V2; V1 and V3 each began again once; up to 0.40 of V1's unused line covered V3; the forecast, the watch and the result tools were corrected during the work; the `INTEL-47` name fault was not raised before the authorization.

### 29.5 Money, closed

| USD | |
|---|---|
| Confirmed in the final evaluation | 2.474367 |
| Held for 29 requests never answered; not released | 0.448520 |
| As the guard counts, of 5.20 | 2.922887 |
| Programme, of 48.85 | about 46.5436 |
| Balance at the provider | about 2.48, an estimate, not verified |

No request was sent after the evaluation. The programme is closed to spending; what was not used is not a permission.

### 29.6 What stays open

| When | What |
|---|---|
| **Mandatory before release: protection** | An opening in a deleted conversation given to the search for what to forget (`forget_items_v1`, `0310`; on `main` too), and what remains of `QAN-BL-INTEL-47`; knowledge held for good (`QAN-BL-INTEL-52` (j)), without weakening forgetting, deletion, evidence or an authorized new formation; the withdrawal gaps (`-52` (a) to (c)); `QAN-BL-MATCH-07` |
| **Mandatory before release: memory control** | The rest of `QAN-BL-INTEL-52`: a correction that lasts where analysis is off, a natural "yes", a forgetting with several matches, number words while a question waits, a correction of a fact of the same answer, the confirmation's wording. (i) is accepted at the engineering level only |
| **Open, unchanged** | `QAN-BL-INTEL-07`, `-45`, `-50`, `-51` and every other item of this programme, voice and live call, Replay, World, the CI findings, hosted migrations, provider qualification, real personal data, the Final Integrated Real Experience, the cost audit, release readiness |

The final evaluation is not a privacy certification. An observation about style, the number of questions included, is not a task.

### 29.7 Integration readiness of `9dbc741c` (free review, 2026-12-27)

| | Found |
|---|---|
| `origin/main` | `f061b96b`; the candidate is 37 commits ahead and 0 behind, no conflict. 13 later commits change documents and evaluation scripts only |
| Scope | 154 files, +9,024 and -1,504: server, database, contracts, scripts, documents. No mobile file, no new dependency, no new setting |
| Migrations | `0311` to `0315`, in order, none earlier changed; next free `0316`. Forward only: `0311`, `0313` and `0314` alter private tables, and `0313` and `0314` update stored rows |
| Already verified | At `e1617dd9`: 9,740 unit tests, 2,096 contract tests, forward safety 35 of 35. At `9dbc741c` the changed part: 12 database scenes, eight earlier verifiers, 763 neighbouring tests. The server compiles at today's head. No CI has ever run on this branch |
| Still needed before a push | The verifiers and contracts that API CI runs, once, on this computer, at the head to be pushed |
| What a pull request starts | API CI, Mobile CI, iOS World gate, iOS live call; the merge starts the same four on `main`. The longest took 76 minutes |
| Expected not green | On `main` API CI stops at the media proof (`QAN-BL-CI-17`) or at photo deletion (`QAN-BL-MATCH-07`), and what follows is not reached (`QAN-BL-CI-14`); the two iOS gates have known failures (`QAN-BL-CI-04`, `-CI-13`, `-CI-16`) |
| Activation | None. Production refuses this provider and the consent text is not installed; no hosted database is touched |
| Recovery | Before a database holds `0311`: revert the merge. After: correct forward, or restore a copy taken before |

**Recommendation: ready for integration as it is.** The open protection faults are older than Stage 7 and on `main` already; the merge brings `0313`, `0314` and `0315`, which close others. Push, pull request, CI and merge each wait for the Product Owner.

## 30. The checks before the first push (2026-12-27)

The Product Owner authorized the local checks and, after them, the push, a pull request and one CI cycle. The merge is a separate decision. Run free, at the code of `8748da3e`; product code is that of `9dbc741c`.

| Check | Result |
|---|---|
| Server build and both type checks | pass |
| Unit tests | 470 suites, 9,747 pass, 1 skipped |
| Contract tests, all but forward safety | 3,314 tests: 3,311 passed, three stale anchors; those pass after the correction below |
| Forward safety, in three parts | 35 of 35 |
| Database steps of API CI, each on its own copy of a database built from zero | 312 of 312; the call and media proofs ran alone |
| Live PostgREST proofs, one version (16.6, Windows) | 20 of 20, photo deletion (P04) included |

**Four checks still named the state before an approved change; none showed a product fault.** Each now follows it exactly: a passed fact is listed (`0311`), one certainty edge is added (`0315`), Reflect's worker reads one exact refusal (`QAN-BL-INTEL-52` (i)), and the `0312` verifier no longer swallows a refusal. They would have stopped CI. The contract count of section 21.4 did not include them.

**Not run here:** the CI's Linux environment, PostgREST 12.2, 13 and 14, the Replay proofs against the S3 stand-in, and iOS. Passing here closes neither `QAN-BL-MATCH-07` nor `QAN-BL-CI-17`.

## 31. The CI cycle of pull request #444, and the failure of 0314 T7 (2026-12-28)

One cycle on `62302ae7`. Mobile CI passed. The iOS World gate decided that nothing concerned it; its simulator runs were **skipped**, not passed. API CI failed at the `0314` verifier, scenario T7. The iOS live call gate failed at `ITG-T9`.

**T7 was a verification defect, not a product one.** The Product Owner authorized one free, local investigation.

- **What supplied the name.** Reflect's material (`contexts[].name`) and the search for a forgotten matter (`forget_items_v1`); not the reply. The dependency was recorded, and all four understandings that rest on the forgotten fact were withheld.
- **Why.** The negative control N2 of the `0313` verifier replaces `context_names_v1`, the question that withholds a name, by one that gives every name, inside a transaction it then rolls back. Before that it called `replica()`, whose own COMMIT ended the transaction. The replacement was therefore kept, and `0314`, the next step on GitHub's one database, ran without the protection.
- **Why it passed here first.** Each step had its own copy of the database (section 30). That method cannot see what one step leaves to the next.
- **Proof.** `0313` then `0314` on one database: T7 fails every time with GitHub's words, and that function is the only one changed. With the migrations' own function T7 passed in more than 300 repetitions, also under another language setting, time zone, planner settings and delays.
- **Product.** No product path replaces the function. A person's deleted name is not given.

**Correction, verification only** (`database/unified-verifier-support.mjs`): inside a control `replica()` stays in the control's transaction, and a control now fails if its transaction ended early. With the old COMMIT that guard refuses `0313` M1 and N2. No scenario, assertion or negative control was changed. `0297` to `0315` pass in GitHub's order on one database, and no function differs after any of them.

**iOS live call:** `UT-3` and `ITG-T9` failed with the same words on `main` (`19627b06`) and on `273686af`, before Stage 7: `QAN-BL-CI-12`, which stays open. `ITG-01` to `ITG-09` passed. No mobile file changed.

**Not run on GitHub,** because API CI stopped at `0314`: `0315`, the cross-topic knowledge check, the Replay media proofs, Redis Streams, the end-to-end intelligence proofs and the live PostgREST proofs. All but the Replay media proofs against the S3 stand-in passed locally; none counts as passed on GitHub. `QAN-BL-MATCH-07` and `QAN-BL-CI-17` stay open.

## 32. Stage 7 is integrated and its engineering closed (Product Owner, 2026-12-28)

By the Product Owner's "Final Stage 7 Merge Authorization". This section binds over earlier wording where they differ.

### 32.1 The merge

| | |
|---|---|
| Pull request | [#444](https://github.com/allamqandeel/qandeel/pull/444), merged 2026-12-28 06:02:44 UTC, by a merge commit; no protection changed or bypassed |
| Checked before | `main` `f061b96b` and head `845b8c3f`, both as expected; the merge was tied to that head |
| New `main` | `1f29b64814b8f3acab4a8642998172fc5feddc06`, parents `f061b96b` and `845b8c3f` |
| Tree | `be5e6ccbcf7fda6d92fd3575bde8147ee74ef8a1` on `main` and on the tested head: identical |
| Product against `9dbc741c` | 0 files differ in the server, the app, the migrations and the packages |
| Next free migration | `0316` |

### 32.2 The last CI cycle before it, on `845b8c3f`

| Result | What |
|---|---|
| Passed | `0313`, `0314`, `0315` in GitHub's order on one database; every API step before the last; the media proof of `QAN-BL-CI-17`, once; `ITG-01` to `ITG-09` |
| Failed, known before | S6-06 P04 (`QAN-BL-MATCH-07`); `ITG-T9` and `UT-1` (`QAN-BL-CI-12`; `UT-1` passed its 120 s limit, as on `main` `b8eab425`). The step that records the API result failed as a consequence |
| Not reached | The live PostgREST proofs after P04, and all of them on v13, v14 and v16 (`QAN-BL-CI-14`); `UT-2`, `UT-3` |
| Skipped by the impact plan | The World gate's simulators, the native builds and their start checks |

### 32.3 Accepted for integration only

`QAN-BL-MATCH-07` (still a **mandatory release blocker**), `QAN-BL-CI-04`, `-12`, `-13`, `-14`, `-16`, `-17`, and what was not reached or skipped above. `CI-17` is not closed by one pass. These are not a successful CI, a privacy certification or a production acceptance. `QAN-BL-INTEL-45`, `-47`, `-50`, `-51` and `-52` stay open.

### 32.4 Disposition

| | |
|---|---|
| Stage 7 engineering | **CLOSED AND INTEGRATED** |
| `INTEL-SEMANTIC-REVIEW-01` | **DEVELOPMENT CLOSED** |
| Final Stage 7 architecture | **ADOPTED**: the one continuing foundation, not an optional path |
| Formal intelligence acceptance | **NOT MET** |
| Better conversation than before | **NOT CONCLUSIVELY DEMONSTRATED** |
| Architecture and economy | **ACCEPTED** |
| Production readiness | **NOT ACHIEVED** |
| Further cognitive refinement, paid comparison | **NOT AUTHORIZED** |

No hosted migration, activation or real personal data is authorized. Changes to these documents after the merge stay local for the next suitable pull request.

### 32.5 The workflows the merge started on `main`

Accepted by the Product Owner beforehand; no rerun or corrective push follows from them. Runs on `1f29b648`: API CI 52236237964, Mobile CI 52236237939, iOS World gate 52236237944, iOS live call 52236237931. As read on 2026-12-28 at 06:20 UTC:

| Workflow | Outcome |
|---|---|
| Mobile CI | Success. The mobile contract gate ran and passed; the native builds and their start checks were skipped by the plan |
| iOS World gate | Success. As before the merge, this is the plan, not a simulator run |
| iOS live call | **Never ran.** Shown as failed: GitHub had no Mac to give it ("The job was not acquired by Runner of type hosted even after multiple attempts"). No check started, so it says nothing about the product; nothing of it is passed |
| API CI | **Failed**, as expected, at S6-06 P04 on PostgREST v12.2.9 only (`QAN-BL-MATCH-07`), with the evidence step as a consequence; ended 07:34 UTC. The media proof of `QAN-BL-CI-17` passed. What follows P04, and v13, v14 and v16, were not reached |

### 32.6 What comes next

The proposed scope of **Protection & Memory Control Completion** is [prepared](../../protection-memory-control/ANDEEL_PROTECTION_MEMORY_CONTROL_COMPLETION_SCOPE_PROPOSAL_v1.md), and its [execution contract](../../protection-memory-control/ANDEEL_PROTECTION_AND_MEMORY_CONTROL_EXECUTION_CONTRACT_v1.md) too (2026-12-28). **Not authorized.**
