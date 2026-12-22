# ANDEEL — INTEL-SEMANTIC-REVIEW-01 — ARC 2 / Stage 4 (Deep Personal Understanding) — Implementation Record (v1)

**Status:** **IN PROGRESS — LOCAL IMPLEMENTATION, STOPPED AT THE CHECKPOINT FOR PO REVIEW** (2026-12-22; the checkpoint is taken early, at about 2.5 elapsed engineering hours of the 8 allowed before it, because everything that does not need a Product Owner decision is done). Nothing is pushed,
no pull request exists, nothing is activated on a hosted environment, and no paid provider request has been made.
The acceptance evaluation has NOT been run: every figure in this record comes from free local checks, and none of
them is an acceptance result.

- Branch `intel/isr-01-arc2-stage4`, local only, on main `580c84c3` + the Stage 3 post-merge closure documents (`c6a3e006`).
- Migrations `0288` (knowledge formation) and `0289` (knowledge organization). Next free number: `0290`.
- ARC 1 is unchanged by this stage: independent acceptance NOT PASSED, personal acceptance DEFERRED TO FIE — NOT PASSED
  (`QAN-BL-INTEL-32` … `39` stay open with their criteria unchanged).

## 1. Authority

| Date | The Product Owner's instruction | What it allowed |
|---|---|---|
| 2026-12-21 | Stage 4 — Architecture Review, Targets & Scope Lock | Step 1 only: the [proposal v1](QANDEEL_INTEL_SEMANTIC_REVIEW_01_ARC2_STAGE4_ARCHITECTURE_PROPOSAL_v1.md) |
| 2026-12-21 | Architecture Review Response (amendments A–E) | the [binding addendum v1.1](QANDEEL_INTEL_SEMANTIC_REVIEW_01_ARC2_STAGE4_ARCHITECTURE_ADDENDUM_v1.1.md) |
| 2026-12-21 | Final PO Authorization — Local Implementation | Steps 2 and 3 locally; Step 4 = evaluation artifacts prepared locally only |
| 2026-12-22 | Merged Baseline Confirmation | reconcile on main `580c84c3`; integrate the closure documents without a PR or CI cycle of their own |

The two architecture documents are filed beside this record exactly as they were approved. Where this record and
they disagree, section 6 says so; nothing else departs from them.

**Limits that bind the stage.** No push, no pull request, no hosted activation. The evaluation budget (hard cap
USD 5.00, expected 4.46, sealed reservation 0.95, a calibration stop after the first four candidate cases) is
approved, but **paid dispatch is not authorized**: it needs the Product Owner's separate evaluation admission.
Engineering timebox 25 hours, with a mandatory checkpoint after 8 actual hours. The approved Interpretation,
Consolidation and Stewardship prompts stay byte-identical. Acceptance targets, frozen before any evaluation:
K1 discovery ≥ 90 %, K2 correctness ≥ 95 %, K3 evolution ≥ 95 %, K4 retrieval ≥ 90 %, K5 duplicates ≤ 5 %,
K6 retained noise ≤ 10 %, K4-N irrelevant supplied context ≤ 20 %; no critical violation.

## 2. What the person gets (implemented, off by default)

1. **What they say is kept even when no topic exists.** Knowledge formation runs on the turn's existing
   understanding request and commits Memories, Readings and open matters without waiting for topic discovery,
   establishment or attribution.
2. **Understanding grows instead of repeating.** The same request may form a new Reading from several things the
   person said, or move an existing one (support, contradiction) — the evidence of a turn is analysed once.
3. **A matter the person is waiting on is remembered as open** until they say how it ended, and the reply is told
   it is awaited. Nothing is scheduled and no notification is sent (that is Stage 6).
4. **A short, revisable Personal Picture** — a few sentences, each resting on named Memories and Readings, each
   dropped the moment one of them is corrected, ended, forgotten or deleted. It is derived, never a second source
   of truth, and carries no personality classification.
5. **The reply receives what is relevant now**: the Picture, the open matters, the person's standing facts, and the
   Memories that share a context key with what is being talked about — read under the turn's existing fences, and
   omitted (never served stale) when validity cannot be established.

## 3. How it is built

**Step 2 — formation (`0288`, `apps/api/src/knowledge-formation/`).**
- Turn level: the frozen capture adapter is wrapped, not edited. The same single request per turn carries a second
  data block and a widened answer schema; `splitFormation` separates the capture answer from the formation answer.
  A verifier checks the formation answer against what the person actually said before anything is committed.
- One fenced commit: `complete_post_response_knowledge_formation_v1` writes the capture and the formation in one
  transaction on the existing post-response effect (same idempotency key, lease and fences). A failed or
  uncommitted formation leaves the effect retryable; evidence is not lost.
- Episode level: `cognition_private.formation_episodes` is a leased watermark per conversation. After a quiet
  period, a stretch that formed at least two new Memories is claimed once
  (`server_claim_formation_episode_v1/v2`), read once, and completed (`server_complete_formation_episode_v1/v2`).
  The two-Memories test is part of the claim's selection, before its limit, so older quiet conversations cannot
  starve a due stretch.

**Step 3 — organization and active context (`0289`, `apps/api/src/memory/active-knowledge-context.ts`).**
- `cognition_private.memory_context_keys` (short keys on Memories) and `cognition_private.personal_picture`
  (sentences with the rows they rest on), both written only by the episode pass through
  `apply_knowledge_organization_v1`; one text rule (`organization_text_v1`) for keys and sentences.
- `public.server_active_knowledge_v1` returns, for one person, the valid Picture, the open matters, the keyed
  bundles and a version. Barred, ended, forgotten and deleted rows are excluded at read time
  (`servable_memory_ids_v1`, `servable_context_keys_v1`, `personal_picture_valid_v1`).
- The API keeps **no Memory or Reading content in process** (DEC-11): only key names and the version, per person,
  dropped after 30 idle minutes. The reply context is composed per turn, inside the existing budget, in this order:
  Picture, open matters (flagged `awaitingOutcome`), standing facts, keyed recall.
- Erasure: `erase_knowledge_organization_v1` is part of account deletion; forgetting or correcting a Memory removes
  its keys and invalidates the sentences that rested on it.

**Switches (all default off).** Activation modes `READING_FORMATION = ACTIVE` (formation and organization are
written) and `PICTURE = ACTIVE` (organization is served), set per person through the existing operator command and
requiring cognitive consent; environment `ISR_FORMATION_EPISODE_WORKER=on`, `ISR_ACTIVE_KNOWLEDGE=on`, and
`ISR_FORMATION_EPISODE_QUIET_MS` (60 000 … 86 400 000; 300 000 when unset). With the switches off the product
behaves as on main.

**Step 4 — evaluation tooling (`scripts/intel-semantic-review-01/stage4/`, local, free).**
Case format and checker with a seal, the frozen measures (`ISR01_STAGE4_SCORING_V1`), a free launcher on Stage 4's
own database cluster, stand-in answers for the formation requests, a state dump, checkpoints, the observer that
turns a run into the scorer's record, the scoring and comparison command, and a judge whose rubric is a **draft**
(a paid judge run is refused in code until the rubric is approved). A carrier's earlier knowledge is seeded through the product's own commits (`isr-stage4-seed.cjs`), the same rows
for the baseline and the candidate. The development set (20 scenarios; K1 114, K3 49, K4 95, K6 66) is in
`stage4/cases-dev/`; the sealed set (12; K1 88, K3 45, K4 46, K6 36, every minimum met) is outside the repository,
sealed by manifest and never opened by the implementing session. ARC 1 holdouts are not reused.

## 4. Protection of Stages 1–3

- Byte-identical to main: the Interpretation, Consolidation and Stewardship prompts, the capture adapter
  (`brain-personal-understanding-capture.provider.ts`) and the foreground gatherer.
- No topic identifier appears in `0288` or `0289`; the topic pipeline's `OPEN_MATTER` semantics are untouched.
- Declared re-anchors only (each names the two new migrations or the new files; no historical check was weakened):
  the migration filename censuses in `verify-migration-0194/0195/0196/0207.mjs` and
  `tests/s8b-05-live-call-contract.test.mjs`; `cognition/in-process-cache.census.spec.ts`;
  `cognition/sensitive-inference.spec.ts`; CI registration of the two new verifiers.
- Existing files changed in behaviourally neutral ways: the capture service (`propose` split into three steps,
  one helper exported), the semantic verifier (one helper exported), the post-response dispatcher (formation
  path behind the switch), the retriever and memory module (active context behind the switch), the model-router
  types (tier `PICTURE`, `awaitingOutcome`, one guidance sentence).

## 5. Verification at this checkpoint (free, local)

Every check below ran on the Stage 4 worktree against Stage 4's own PostgreSQL cluster (port 55840). Stage 3's
databases, reports and artifacts were not touched. Spend: USD 0.00.

| Check | Result |
|---|---|
| Baseline | main `580c84c3` has the tree of the reviewed Stage 3 head `273686af`; main ends at migration `0287`; the five Stage 4 commits rebased onto `c6a3e006` with no conflict and no change to the Stage 4 code tree |
| `0288` + `0289` apply on a database built from `0001`–`0287` | clean |
| `database/verify-migration-0288.mjs` | 19 / 19, including EP8 (starvation); EP8 fails on the uncorrected claim, as it must |
| `database/verify-migration-0289.mjs` | 15 / 15 |
| API type-check | clean |
| API unit tests: `src/knowledge-formation` | 33 / 33 |
| API unit tests: `src/knowledge-formation` + `src/personal-understanding` | 189 / 189 |
| API unit tests: `src/memory`, `src/intelligence-runtime`, `src/post-response-intelligence` | 46 suites, 1507 / 1507; `active-knowledge-context.spec.ts` 16 / 16 after the last change to it |
| Censuses `src/cognition` (in-process cache, sensitive inference) | pass |
| Root contract tests | 1979 / 1979 (one full run, after the declared census re-anchors) |
| Task-closure governance contract | 25 / 25 |
| Stage 4 evaluation tooling tests | 38 / 38 (case checker and seal, frozen measures, observer and scoring command); carrier seeding verifier 22 / 22 on a real database, LEGACY and ACTIVE |
| Existing replay-harness tests after the runner, guard and emulator changes | 34 tests, 0 failures |

**Free end-to-end replays through the real application** (stand-in provider answers; they prove the path, not the
quality):

- Stage 4 active, one conversation of 12 turns: 12 turn requests + 1 episode request (no extra request per turn);
  10 Memories, 1 open matter, 1 Reading formed and then moved 8 times through the canonical update core, keys on all
  10 Memories, 1 valid Picture sentence; the open matter reached every later reply flagged as awaited.
- Stage 4 active, three conversations (text, voice message, call): 3 episode passes, each done on its first attempt;
  the Picture reached the replies of the second and third conversations.
- Legacy architecture, same case: no key, no Picture, no episode, no open matter — the switches off leave main's behaviour.
- The whole chain replay → observed record → judge → score runs free; the stand-in judge's verdicts mean nothing.
- **Dry run of the whole development set, free, on both architectures:** all 20 scenarios (337 turns; text, voice message and call; the 3 seeded carriers; checkpoints) replayed completely and were observed on the legacy architecture and with Stage 4 active: 40 of 40 runs, no probe with an unreadable reply request. The set scores and compares end to end (every measure NOT_ASSESSABLE without judgements, as designed; about 8,600 and 9,100 judge records are owed per architecture). Three legacy runs first stopped on a harness defect (the checkpoint list was refused); it was fixed and they were re-run. With Stage 4 active the 17 non-carrier scenarios took about 25 minutes, three side by side. The sealed set was not run and not opened; its seal verifies (list hash `29442cdb…`).

**What these replays found and fixed:** an open matter that was also a standing fact was served without its awaited
flag (now served first, once); the episode claim could be starved by older quiet conversations (now part of the
selection; verifier EP8).

**Request sizes measured on the real request bodies of the free replays** (same 12-turn case): background requests
per conversation 23 → 13 (the separate Reading-intent request is not made when formation is active); their total
input about 178 KB → 189 KB; the reply request about 24.8 KB → 29.7 KB, almost all of it the existing Reading
context now having a Reading to carry (the memory context itself grew by 48 bytes). No provider-billed figure
exists, and none is claimed.

## 6. Departures from the approved architecture, and risks

| # | Departure or risk | Why | Needs the PO |
|---|---|---|---|
| D1 | The Picture **supplements** the legacy standing projection; the approved design said it replaces it | replacing it changes what every reply receives before the evaluation exists to show it is safe | decision |
| D2 | Memory retrieval by meaning (one unified retrieval) is **not built** | the existing engine (`server_unified_retrieval_v1`, kind `MEMORY_ITEM`) answers only for a person whose ARC 1 `RETRIEVAL` responsibility is SHADOW / ACTIVE, and the turn's one query vector is keyed by the turn id, which the pinned gatherer call (QIR-003) does not give the Memory read; building it means changing that pinned call or embedding the query twice. Today's recall is by words, by the context keys the turn names, and by keys recently in play | decision |
| D3 | The guidance-level reordering of the reply prompt for provider caching is **not built** | it touches protected reply guidance; correctness does not depend on it | awareness |
| D4 | Context keys and the Picture are formed at episode level only (not per turn) | one background request per quiet stretch instead of one more per turn | awareness |
| D5 | Episodes use their own leased watermark table; keys live in a separate private table | the existing effect table is per turn; a per-conversation stretch has no row there | awareness |
| D6 | Readings formed by formation carry no topic binding and no confidence evaluation | formation must not depend on the topic pipeline (amendment A) | awareness |
| D7 | Formation shares the capture's AI feature family and format name | it is the same request; cost by responsibility is therefore not separated in the ledger | awareness |
| D8 | New model-facing copy: the formation block, the episode instructions, one reply guidance sentence | new responsibilities need words | copy review |
| R1 | The episode claim scans conversations quiet within seven days each minute | fine at present scale; an index or a due-queue is needed before large scale | awareness |
| R2 | One extra small service call per turn when `ISR_ACTIVE_KNOWLEDGE=on`; one background request per quiet stretch with at least two new Memories | the price of the capability | awareness |
| R3 | The replay harness does not drive calls through the live call path; scenario day offsets are not replayed as elapsed time; each conversation costs one real quiet period | harness limits, stated so no result is over-read | awareness |

No new semantic guard, model responsibility or mandatory model call was added beyond the approved architecture.

## 7. Open decisions for the Product Owner

1. D1 — supplement or replace. 2. D2 — build unified retrieval in this stage or defer. 3. The evaluation
architecture: baseline and candidate on the LEGACY base, or on ARC 1 ACTIVE (the launcher supports both).
4. The judge rubric text and the three scoring-definition questions in `stage4/STAGE4_CASE_FORMAT.md` §8.
5. The new model-facing copy (D8). 6. The evaluation admission itself (paid dispatch).

## 8. Remaining work

| # | Work | Depends on | Estimate |
|---|---|---|---|
| 1 | The Product Owner's decisions of section 7 | the PO | — |
| 2 | D1 / D2, only if decided for this stage | decisions 1 and 2 | 1–2 h / 3–5 h |
| 3 | Development campaign: 20 scenarios on the baseline and on the candidate, the calibration stop after the first four candidate cases, judge, score, comparison | the evaluation admission | 3–4 h, mostly unattended |
| 4 | One corrective round on the affected cases only | the campaign's result | 3–5 h |
| 5 | Sealed run (12 scenarios, opened only by the run) and the acceptance statement | the frozen candidate | 1–2 h |
| 6 | The bounded census inspection, one push, one CI cycle, the closing change (this record to its final state, backlog admission) | the PO's push decision | 2–3 h |

Without items 2: about 9–14 hours, inside the 25-hour timebox.

## 9. Backlog

This stage inherits `QAN-BL-INTEL-32` … `39`, `QAN-BL-INTEL-22`, `-26`, `-29`, `QAN-BL-CI-15` and `-16` and closes
none of them. No item is tombstoned or re-owned at this checkpoint; the departures above are work inside this stage,
not cross-task residue. They are admitted to the backlog at the stage's closure if they survive it.
