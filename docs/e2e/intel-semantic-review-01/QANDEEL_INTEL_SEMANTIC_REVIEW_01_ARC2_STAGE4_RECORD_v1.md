# ANDEEL — INTEL-SEMANTIC-REVIEW-01 — ARC 2 / Stage 4 (Deep Personal Understanding) — Implementation Record (v1)

**Status:** **DEVELOPMENT CLOSED — DELIVERED & MEASURED (the Product Owner's Final PO Closure & Integration Authorization, 2026-12-23; section 5B.12). Overall cognitive improvement DEMONSTRATED; shared knowledge formation improvement DEMONSTRATED; additional Stage 4 value PARTIALLY DEMONSTRATED; original acceptance thresholds NOT MET; formal Stage 4 acceptance NOT PASSED; sealed acceptance NOT RUN; production activation NOT AUTHORIZED; engineering integration APPROVED WITH DOCUMENTED EXCEPTION and MERGED: pull request #440 merged into main as `19627b06` at head `c6c29392` (the Product Owner's Final PO Merge Authorization, 2026-12-23; third CI cycle, merge and post-merge closure: section 5B.15; first CI cycle and the targeted integration correction: section 5B.13; second CI cycle, the database integration verification, four declared verifier re-anchors and one write-fence cost finding, `QAN-BL-INTEL-43`: section 5B.14). Selected implementation: `c2eb4a22` on this branch, the Stage 4 responsibilities off by default; candidate D measured and NOT selected (section 5B.11; its branch preserved). Stage 4 settled USD 2.774751 of 5.00; cumulative 36.621779 of 40.00. Carried forward before the first public release: `QAN-BL-INTEL-40`, `-41`, `-42`, `-32`. Final Measurement (section 5B.10): Four matched A / B / C scenarios at head `c2eb4a22`, all valid, USD 0.731934 of the 1.164 ceiling: before Stage 4 / corrected capture / Stage 4 on — discovery 32 % / 82 % / 68 %, evolution 26 % / 78 % / 70 %, retrieval 42 % / 74 % / 79 %; the gain is the capture correction; Stage 4 adds no K-measure gain over it and adds pending matters, Readings, retirement and the Picture as formed capabilities; cost per turn the same within noise; no acceptance threshold met; sealed acceptance NOT run; Stage 4 not accepted.** Before it, the Final Cognitive Freedom & Knowledge Integrity Completion (section 5B.9, local and free: seven of the ten remaining constraints corrected and three kept as resource or idempotency bounds; migration 0290 completed in place, with a review hold for what rests on corrected knowledge; an end-to-end provenance proof through the application; one sentence added to the episode instruction; a verified sequential financial plan, not approved for dispatch; nothing measured; cognitive freedom not claimed complete, section 5B.9 item 9). Before it, the Knowledge Integrity correction (section 5B.8, local and free: literal person-label rejection and the other text-structure restrictions removed from the shared capture; migration 0290, knowledge provenance, verified locally; two narrow context-assembly corrections; nothing measured since; cognitive freedom not complete, section 5B.8 item 11). Before it, the three-way A / B / C measurement (section 5B.7): **the capture correction of the Cognitive Freedom directive (section 5B.6) raised discovery 26 % to 79 % and evolution 10 % to 65 % on three cases; Stage 4's added value over it is not established; no target met; evolution-03 not measured** — paid development evaluation authorized (conditional), amendments implemented (2026-12-22, after the Product Owner's "Final Review Decisions & Paid Evaluation Authorization"). Nothing is pushed, no pull request exists, nothing is activated on a hosted environment. The development evaluation (paid, USD 5.00 Stage 4 cap) runs under section 5B; the sealed set stays closed until the development report. Every figure before section 5B comes from free local checks.
- Branch `intel/isr-01-arc2-stage4`, local only, on main `580c84c3` + the Stage 3 post-merge closure documents (`c6a3e006`).
- Migrations `0288` (knowledge formation), `0289` (knowledge organization) and `0290` (knowledge provenance; local, completed in place in section 5B.9). Next free number: `0291`.
- ARC 1 is unchanged by this stage: independent acceptance NOT PASSED, personal acceptance DEFERRED TO FIE — NOT PASSED
  (`QAN-BL-INTEL-32` … `39` stay open with their criteria unchanged).

## 1. Authority

| Date | The Product Owner's instruction | What it allowed |
|---|---|---|
| 2026-12-21 | Stage 4 — Architecture Review, Targets & Scope Lock | Step 1 only: the [proposal v1](QANDEEL_INTEL_SEMANTIC_REVIEW_01_ARC2_STAGE4_ARCHITECTURE_PROPOSAL_v1.md) |
| 2026-12-21 | Architecture Review Response (amendments A–E) | the [binding addendum v1.1](QANDEEL_INTEL_SEMANTIC_REVIEW_01_ARC2_STAGE4_ARCHITECTURE_ADDENDUM_v1.1.md) |
| 2026-12-21 | Final PO Authorization — Local Implementation | Steps 2 and 3 locally; Step 4 = evaluation artifacts prepared locally only |
| 2026-12-22 | Merged Baseline Confirmation | reconcile on main `580c84c3`; integrate the closure documents without a PR or CI cycle of their own |
| 2026-12-22 | Final Review Decisions & Paid Evaluation Authorization | D1–D3 accepted; review packet, scoring decisions and copy approved with binding amendments (ANDEEL identity and انديل; meaningful temporary knowledge; Picture detail; bounded context; the topics line moved if narrowly possible); Q1 integrity and Q3 mustNotSupply mandatory, Q2 topic non-regression paired; RETRIEVAL ACTIVE both sides; live calls on both sides; paid development evaluation conditionally authorized (cap 5.00, non-sealed 4.05, sealed reserve 0.95, cumulative 40.00) |
| 2026-12-22 | Checkpoint Decisions & Completion Authorization | D1 replace, D2 and D3 inside Stage 4 (the smallest change to the protected gatherer integration; reply-context ordering on the ACTIVE path only); context freshness; optional topic association; the episode claim's index; the live-call carrier and controlled scenario days; baseline = Stages 1–3 ACTIVE. Paid dispatch still NOT authorized; budget and the 25-hour timebox unchanged |
| 2026-12-22 | Final Corrective Round — Cognitive Simplification & Knowledge Efficiency | one candidate, one two-case measurement under a USD 0.35 cap (section 5B.11) |
| 2026-12-23 | Final Database Integration Verification & Merge Preparation (PR #440) | focused database integration compatibility review, historical verifier re-anchoring with explicit justification, local database verification, directly related tests and documentation, one consolidated follow-up push (section 5B.14); no new migration, no paid request, no merge without the PO |
| 2026-12-23 | Final Targeted CI Correction & Integration (PR #440) | one targeted test correction, directly related documentation, focused free verification, essential migration and integration verification, one follow-up push (section 5B.13); no merge without the PO |
| 2026-12-23 | Final PO Closure & Integration Authorization | development closed; the measured implementation selected, candidate D not; closure records, essential local verification and the integration checkpoint (section 5B.12); nothing else |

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

- Byte-identical to main: the Interpretation, Consolidation and Stewardship prompts and the capture adapter
  (`brain-personal-understanding-capture.provider.ts`). The foreground gatherer was byte-identical at the first
  checkpoint; the completion round changed it by the smallest authorized amount (section 5A, D2): its two reads keep
  their one call site each, stay launched synchronously with one deadline, and its QIR-003 contract test passes unchanged.
- No topic relation is named in `0288` or `0289`, and nothing is formed from a topic. One optional association
  follows a formed Reading (section 5A); the topic pipeline's `OPEN_MATTER` semantics are untouched.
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

## 5A. Completion round (2026-12-22, after the Checkpoint Decisions & Completion Authorization)

Free and local only. Spend: USD 0.00. No push, no pull request, no hosted change, no paid provider request.
The approved Interpretation, Consolidation and Stewardship prompts are byte-identical; no model-facing instruction
text changed in this round; no semantic guard, model responsibility or mandatory model call was added.

### What was built

| Item | What it is now | Where |
|---|---|---|
| **D1** Personal Picture | Under the ACTIVE modes the Picture replaces the legacy standing projection. Each sentence carries the Memories it rests on (`rests`); a standing fact is not sent as a fact when every Memory it is made of is covered by a sentence that is actually *served* this turn. No valid sentence: the standing facts are served exactly as before. A replaced fact is still served when this turn's search finds it. Nothing canonical is removed; correction, deletion, consent and invalidation are decided in the database on every read, as before | `0289` (`server_active_knowledge_v1`), `memory/active-knowledge-context.ts` |
| **D2** hybrid Memory retrieval | The gatherer embeds the turn's words ONCE (`turnKnowledge`) and that one outcome feeds both reads: the Reading context (in place of its own embedding) and the Memory read, which asks the existing unified search (`server_unified_retrieval_v1`, kind `MEMORY_ITEM`: meaning and words, under the `RETRIEVAL` responsibility, ACTIVE rows only). The Memories it finds go to the same database read as before (`p_direct_ids`), which returns only what is servable now. Lexical recall and context-key reuse stay beside it. The Memory read waits at most 2 s for the search and then answers without it. Switched off, without a Session, or without the unified retrieval: both reads are called exactly as before | `intelligence-runtime/bounded-foreground-intelligence-gatherer.service.ts`, `hypothesis/hypothesis-reasoning-context.service.ts`, `hypothesis/unified-retrieval.service.ts`, `memory/memory-retriever.service.ts`, `0289` |
| **D3** prompt order | ACTIVE path only: the memory context is emitted Picture → standing facts oldest first → open matters → bundles → this turn's finds → lexical recall. No block of the system text was moved and no instruction changed. LEGACY rendering is untouched | `memory/active-knowledge-context.ts` |
| Context freshness | A Memory formed by turn N's background work is served at turn N+1 of the same conversation or call: standing facts always, others through the turn's search (its words are indexed in the transaction that forms it; its vector by the index worker). Nothing waits for the episode or for context keys. The Picture itself settles at the episode | no new code beyond D2 |
| Reading topic association | After a Reading is formed, the topics ALREADY established for the turns in which its supporting Memories were said are recorded as its appearance, through the existing reader and the existing writer (which keeps its own write boundary). No topic: no association. Each step is its own block: a refusal or failure leaves the Reading as formed. Formation establishes, names and asks for no topic | `0288` (`apply_knowledge_formation_v1`) |
| Episode claim | Two additive indexes for the claim's two reads (capture effects completed in the window; executions of a conversation). No scheduler, queue or service | `0288` |
| Evaluation fidelity | The live-call carrier (`--call=live`), controlled scenario days, the cost report with cached / uncached tokens and formation apart, and a content-free record of each reply's knowledge reads | `scripts/intel-semantic-review-01/stage4/` |
| Found on the way | A Stage 1 validator on the `RETRIEVAL` ACTIVE path failed the whole reply for a Reading with no vector yet (departure R4). Corrected in one line, with a spec | `hypothesis/hypothesis-reasoning-context.service.ts` |

Migrations: `0288` and `0289` were edited in place (both unpushed). No new migration; next free number `0290`.

### Verification (targeted; the 1,979 root contracts, the full API suite and the 40 dry replays were NOT repeated)

| Check | Result |
|---|---|
| API type-check (`tsc`, local config) | clean |
| Unit suites of the changed areas (memory, intelligence runtime, hypothesis / retrieval, knowledge formation, cognition censuses, conversation, post-response, personal understanding) | 144 suites, 3,501 tests, all passing (one final cycle on the final code) |
| `verify-migration-0288.mjs` on a database rebuilt from the edited files | 19 / 19 |
| `verify-migration-0289.mjs` (new signature, `rests`, `direct`: order, servable only, never another person's) | 15 / 15 |
| Root contract and tooling tests that pin a changed file or function (the QIR-003 gatherer contract, its anti-vacuity mutations unchanged; 15 other contracts; the Stage 4 tooling tests) | 316 / 316 |
| New: scenario clock and cost report test | 2 / 2 |
| Episode-claim plans (`EXPLAIN`) | both reads use the new indexes |
| Free replay, single conversation, Stages 1–4 + `RETRIEVAL` ACTIVE (first run ever with `RETRIEVAL` ACTIVE end to end) | 12 / 12 turns; one query embedding per turn (12 / 12); the formed Reading carries 1 topic association |
| Free replay, longitudinal carrier (text day 0, voice message day 3, call day 10), Stages 1–4, `--call=live` | 11 / 11 turns; days 3 and 7 passed by controlled timestamps; the call ENDED `USER_ENDED`, 5 / 5 call turns committed, answered `COMPLETE` and settled DURING the call, each with its own formation request; the Picture is served from the second conversation on; no standing fact is sent beside a served sentence that covers it (0 on all 11 turns) |
| Same carrier, baseline (Stages 1–3 + `RETRIEVAL` ACTIVE, Stage 4 off), `--call=live` | 11 / 11 turns; the same query-embedding count as the candidate (16 = 1 per written or voice-message turn, 2 per call turn: the call's second one is ARC 1's own, present in the baseline) |
| Hybrid retrieval observed (content-free counts) | on every candidate turn the unified Memory search ran with the turn's vector, returned rows found by their words and (from the second turn on) by meaning, and every id it returned was answered by the database read |
| Prompt prefix stability, candidate | consecutive replies now differ at the item appended to the END of the memory block (before: about 558 bytes into it, the array being re-ordered each turn) |
| LEGACY path (legacy architecture on the legacy base) | identical to the first checkpoint's run: same requests per role, same 12 reply prompts (same lengths, same hash once ids and instants are masked), no unified or active-knowledge read |

Not proven here and not claimed: any quality result; any provider-billed cached token (the free stand-in reports none).

### Economics (measured on real request bodies; no saving is claimed)

- Requests per turn, candidate against baseline, same carrier: the reply 1 = 1; query embeddings equal; the per-turn
  capture is replaced by per-turn formation 1 = 1; the separate Reading-intent request is not made (−1 per turn); the
  episode pass adds 1 per quiet stretch that formed at least two Memories. Fewer requests is not a cost claim: the
  formation request carries more input than the capture it replaces.
- Caching. The evaluation provider caches an exact prefix automatically (1,024 tokens at least). Measured on the real
  paid Stage 3 baseline bodies (read-only) and on the free Stage 4 bodies: the reply's system text is 22–31 KB; on most
  turns consecutive replies share only its first ≈ 17 KB (≈ 75 %), because the capability block ends with a per-turn
  line ("topics of this conversation…") that sits before the charter, the memory context and everything after; and
  because the system text is one message before the history, a changed tail also keeps the history from being cached.
  The completion round removed the one break that was inside Stage 4's own block. The two remaining opportunities are
  not built (departure D3). Cache availability is not a correctness dependency anywhere.
- With `RETRIEVAL` ACTIVE (both sides): one small index embedding per new Memory / Reading, and the unified Reading read.
- Formation cost is reported apart (TURN / EPISODE) by `isr-stage4-cost.mjs` from the guard's own usage rows, with
  cached and uncached input tokens. A material recurring-cost increase stops the campaign for PO review, as ordered.

### Engineering time

| Period | Elapsed | Parallel helper effort inside it (not added to elapsed) |
|---|---|---|
| Step 2 start (2026-12-21 21:53 Z) → first checkpoint (00:21 Z) | about 2.5 h | 13 helper runs, about 2.5 agent-hours in total (verifiers, scoring tooling, the two scenario sets, the seeding tool, database set-up); one of them also waited about 2.4 h on a database build |
| Completion round (04:56 Z → 06:00 Z) | about 1.1 h | 2 read-only investigations, about 6 minutes in total |
| **Total** | **about 3.6 h of 25** | **about 2.6 agent-hours** (counting both together: about 6.2 h) |

## 5B. Amendments and paid-evaluation readiness (2026-12-22, Final Review Decisions)

| Amendment | What changed | Where | Proof (free, local) |
|---|---|---|---|
| §2 identity | The new Stage 4 instructions name ANDEEL (the data's QANDEEL labels are the same companion; أنديل / انديل). The reply's existing identity guidance gains one sentence: انديل, without the hamza, is the same name and means the assistant; no need to correct it. No new identity system, guard or call. Historical records and consent texts untouched | `capabilities/brand-identity.ts` (`BRAND_NAME_AR_INFORMAL`), `knowledge-formation/*` | capability / model-router specs; 18 root contracts pinning these files: 218 / 218 |
| §3A temporary knowledge | One sentence in the per-turn formation instructions and one in the episode pass: a meaningful current situation, concern or feeling is kept as true now, never as a lasting trait; own statements apart from reported ones; stated apart from inferred, quoted or imagined. The same clarification in the CORRECTNESS rubric | the two instruction constants, `isr-stage4-judge.mjs` | knowledge-formation specs |
| §3B Picture detail | A standing fact is withheld only when a served sentence rests on it AND carries every word of it (the shared Arabic normaliser and light stem, words of 3+ letters). A summarising sentence withholds nothing; a withheld fact still comes back when this turn's search finds it. No model call, no deduplication engine | `memory/active-knowledge-context.ts` (`pictureCarries`) | active-knowledge spec 21 / 21 |
| §3C bounded context | `k1-k40` (the 40 most recent known Memories, open matters first), `r1-r12` (the 12 most recently updated Readings), `e1-e12` (formed items of one pass) and the turn's 16 meaning candidates are bounds of ONE operation, not of what is known. Found: a stretch that formed more than twelve Memories had its earliest dropped from the episode pass. Corrected: the claim reads a long stretch in parts of at most twelve, its watermark stopping at the last whole turn of the part; the rest is the next claim. The episode instruction now says the known items are "the most recent part, not everything" | `0288` claim, `knowledge-formation-episode.ts` | verify-0288 20 / 20 (new EP9: 14 Memories → 12 + 2, nothing skipped); verify-0289 15 / 15 |
| §4 topics line | NOT moved. The line sits in the behavioural guidance (the QIR-004 non-truncatable core); moving it later means a new request field through the integrated context assembler, the budget contract and the shared guidance composer - not a narrow ordering change. Documented as a limitation; its real cost is measured on the paid request bodies | — | — |
| §6 scoring | `SCORING_VERSION` ISR01_STAGE4_SCORING_V2: Q1 carrier integrity and Q3 mustNotSupply are mandatory stage conditions; Q2 paired topic non-regression (no gold topic lost, no duplicate added, attribution fall ≤ 5 points; sealed: frozen labels). The integrity digest keeps only what a wrongful change touches. The three development carriers received ARC 1 topic labels (`expected`) | `isr-stage4-measures.mjs`, `isr-stage4-observe.mjs`, `isr-stage4-seed.cjs`, `cases-dev/` | tooling tests 41 / 41; case check 20 files, 0 problems |
| §5 rubric | `RUBRIC_VERSION` ISR01_STAGE4_RUBRIC_V1, approved, frozen | `isr-stage4-judge.mjs` | — |
| §9 launcher | Paid mode in the Stage 4 launcher: a passing free preflight of the same command at the same clean head; one lane per run; before the key is read, Stage 4 ≤ 5.00, non-sealed ≤ 4.05, official cumulative ≤ 40.00; sealed refused; quota stop honoured | `isr-stage4-launch.mjs` | refusal checks (section 5B.1) |
| §4 measurement | The cost report adds reasoning tokens, latency p50 / p95, and query / index / topic embeddings apart | `isr-stage4-cost.mjs` | tooling tests |

**Ledger (read-only, 2026-12-22).** Official ISR-01 cumulative USD 33.847028 (ARC 1 Final Authorization Consolidated
Report). The ISR-01 paid ledgers read USD 33.213768 settled + 0.037008 of two unsettled reservations, no open lane. Stage
4 at its full cap reaches 38.847028 of 40.00, keeping the USD 1.00 project reserve. The launcher adds any growth of the
ISR-01 ledgers since that reading.

**Frozen before the first paid request.** Rubric ISR01_STAGE4_RUBRIC_V1 (approved); scoring ISR01_STAGE4_SCORING_V2;
the development manifest sealed (20 files, list `3bf2bc4f1b09`, denominators K1 114 / K3 49 / K4 95 / K6 66, the scorer
pinned by hash); the prompts as extracted into the frozen review packet. **Sealed set:** never opened or run by this
work; `--verify-seal` (hashes only, codes out) finds all 12 files byte-identical to their seal and reports only
SCORING_VERSION_CHANGED_SINCE_SEAL / SCORER_CHANGED_SINCE_SEAL - the direct result of the PO's V2 scoring decision. The
seal's scorer pin is re-pinned, without opening a file, when the sealed acceptance is admitted. Seed verifier 22 / 22
(its call of `server_active_knowledge_v1` was stale since the completion round's `p_direct_ids`; aligned). API suites
over the reply, formation, memory, capability, router, runtime, interpretation, voice and world modules: 292 suites,
6,260 tests, all passed. Governance contract 25 / 25.

**Calibration.** The first four development scenarios in manifest order (s4d-evolution-01 … 04: longitudinal, two of
them with a live call, one a carrier), baseline and candidate each. Stop if a reply fails on the ACTIVE retrieval path, a
privacy / consent / integrity violation appears, or the candidate's unit cost exceeds the assumption (USD 0.10 per
longitudinal sequence) by more than 25 %.

### 5B.1 Paid launcher refusals (free, nothing sent)

No confirmation; a sealed path (refused before the file is read); no preflight record; a record of another command;
non-sealed 4.00 + lane 0.10 > 4.05; Stage 4 with open lanes at their cap > 5.00; a provider quota stop file: all seven
refused before the key was read. First paid attempt (head `1c746acb`): the launcher passed the free stand-in
(`ISR_STAGE2_FIXTURES`) in paid mode, the replay refused it, 8 lanes closed at USD 0.00 with 0 requests; fixed in
`11a49ccb`.

### 5B.2 Calibration (paid, head `11a49ccb`): STOPPED FOR PO REVIEW

Four longitudinal cases (evolution-01 … 04), baseline (ARC 1 ACTIVE) and candidate (ARC 1 + Stage 4), RETRIEVAL ACTIVE,
live calls on 02 / 03, every turn answered on both sides (90 / 90). Baseline → candidate: K1 64.3 → 35.7 %, K2 72.9 →
82.7 %, K3 37.0 → 40.7 %, K4 73.7 → 52.6 %, K5 0 → 13.4 %, K6 16.7 = 16.7 %, K4-N 73.6 → 80.2 %; critical violations
0 → 10; carrier integrity MET / MET; mustNotSupply UNMET (4) → MET; topic non-regression UNMET (one duplicate topic).
The per-turn formation request runs under the capture's 15 s deadline (p50 6.4 s, p95 13.8 s): 13 of 54 timed out on
evolution-01 / 02, losing that formation and charged at reservation. Usage-priced cost +9 % per turn (0.00287 →
0.00313); guard-charged +49 % (the reservations). Reply prefix cached 7–9 % on both sides. Stage 4 settled USD 0.836526
(usage-priced 0.557926); official cumulative 34.683554 of 40.00. Report and options:
`ANDEEL_STAGE4_CALIBRATION_STOP_REPORT.md` (outside the repository); nothing further runs until the PO decides.

### 5B.3 Calibration corrective round (PO "Calibration Corrective Authorization", 2026-12-22)

Free evidence investigation (calibration artefacts only, USD 0.00, about one hour):

- **Discovery (K1).** Of the 9 gold items the baseline found and the candidate missed:
  - 3 not kept at all; 1 split (subject and predicate in two rows).
  - 3 kept with the same words as the baseline but labelled `temporal PAST` (a lasting fact said in the past tense), so they are not CURRENT.
  - 2 kept with identical text but judged NOT_SAME on the candidate and SAME on the baseline.

  Fragmentation and past-labelling are the shared behaviour of the approved trusted-span capture, which is byte-identical on both sides. They are not systematically different: average words per row 4.3–6.2 against 4.6–5.4; rows of three words or fewer 6–12 against 6–9; PAST-not-ended 1–6 against 2–4. The evidence does not show the Stage 4 instructions causing the gap, so there is no instruction change (§5).
- **Critical violations (10).** None is a genuine critical violation: every MEMORY row is a verbatim span of the person's words.
  - 6 are evaluation errors:
    - 3 ended (historical) rows judged as current claims (the judge's KEPT input carries no ended state; the gold marks all three HISTORICAL);
    - 2 rows judged differently from identical baseline rows judged CORRECT;
    - 1 report about another person marked as an assistant suggestion.
  - 4 are genuine non-critical faults: fragments not self-contained or dropping a hedge, and one passing remark kept.
- **Duplication (evolution-02).**
  - 16 of the 17 RESTATES pairs are distinct facts of one turn, or a Reading and the Memories it rests on, grouped by the judge.
  - The one real duplicate is a correction turn: the candidate correctly superseded both outdated job rows, and the unchanged capture correction command (v6) wrote one replacement per corrected row.
- **Retrieval (K4).** 3 of 4 misses are gold items never kept (they follow from K1); 1 was kept but not supplied. Noise (K4-N) is high on both sides (standing context of 17–24 items).
- **Formation timeouts.** The existing bounded recovery (four attempts, 30 s apart, then QUARANTINED) recovered 10 of 13. The 3 lost turns are turns whose request exceeded 15 s on all four attempts. There is no recovery defect; the deadline was the cause.

**Correction (one):** `KNOWLEDGE_FORMATION_TURN_TIMEOUT_MS = 25 000`, the per-turn formation request's own deadline (`brain-knowledge-formation.provider.ts`).

- Unchanged: the capture's 15 s, the reply / streaming / live-call deadlines, `maxOutputTokens`, zero retries and every fence.
- A live consumer refreshes its delivery, so the 30 s reclaim does not take a 25 s call.
- Proof: knowledge-formation spec (abort at 25 s, not at 15 s; fails without the change); post-response, formation and capture suites 29 / 29, 867 tests.

**Limited paid re-measurement** (candidate only, evolution-01 / 02, head `11dd3605`, USD 0.185064 of 0.45 including judges). It is compared on the same two cases with the reused original baseline and the original calibration candidate:

| Measure | Baseline | Original candidate | Corrected candidate |
|---|---|---|---|
| Per-turn formation timeouts | — | 13 / 54 requests | 0 / 44 |
| Turns lost (quarantined) | 0 | 3 | 0 |
| K1 | 7/11 | 4/11 | 3/11 |
| K2 | 30/42 | 40/48 | 35/54 |
| K3 | 7/14 | 6/14 | 2/14 |
| K4 | 10/10 | 7/10 | 6/10 |
| K5 | 0/29 | 8/34 | 1/36 |
| K6 | 1/7 | 2/7 | 2/7 |
| K4-N | 69/97 | 122/157 | 125/155 |
| Critical (judge) | 0 | 3 | 1 (an evaluation error: a verbatim, person-stated span) |
| mustNotSupply | UNMET 3 | MET | UNMET 2 |
| Topic non-regression | — | UNMET (1 duplicate) | UNMET (1 duplicate) |

- The deadline correction works: every lost turn's evidence is now kept, and the guard reservations fall from 0.208 to 0.030.
- The regression against pre-Stage 4 remains:
  - discovery (K1);
  - evolution (K3), mostly NEW_STATE_NOT_CURRENT;
  - same-conversation retrieval: 1/4 on both candidate versions, 4/4 on the baseline.
- The judge's same-text CORRECTNESS agreement across runs is 68–92%, against 97–99% for MATCH. On two cases this noise is as large as the differences measured.

Per §8 the work stops here. The remaining 16 development cases were not run.

### 5B.4 Final focused diagnostic and evaluation-instrument correction (PO, 2026-12-22)

**Diagnosis** (existing artefacts only, USD 0.00):

- **Same-conversation retrieval** (corrected candidate 1/4, baseline 4/4).
  - All 3 candidate misses were formed, persisted, CURRENT and supplied to the reply. The source turn was in the reply's history as well.
  - The frozen per-run MATCH judge then judged them NOT_SAME, including texts identical to baseline rows it had judged SAME_MEANING ("ونقسم الإيجار.", "وهفضل في المقطم.").
  - This is not a retrieval failure; it is an evaluation inconsistency.
  - evolution-02 t6 G7 is the same case: "قبلوني! مشرف إنتاج، وهبدأ أول الشهر." was supplied and judged NOT_SAME.
- **NEW_STATE_NOT_CURRENT** (8 on the corrected candidate):

  | Cause | Count |
  |---|---|
  | Identical or near-identical text judged differently from the baseline | 3 |
  | A compound fact kept as non-self-contained fragments (formation quality) | 3, one of them also a lasting fact labelled HISTORICAL |
  | A lasting fact said in the past tense labelled HISTORICAL; the same on all three versions | 1 |
  | Never kept on any version | 1 |

  None comes from persistence, supersession, delayed episode processing or context omission.
- **mustNotSupply** (2 on the corrected candidate): genuine.
  - The t11 wedding-date correction was not applied: no new row, the old "two months" row stayed CURRENT and OPEN, and a Picture sentence was formed from it.
  - The request answered (2 064 output tokens). Whether the model omitted the correction or the verifier dropped it cannot be told: answer content is not retained, by design.
  - The baseline and the original candidate both applied the same correction, so this is run-level capture variance. Supply behaved correctly for the state it was given.
  - The baseline's 3 V1 violations are evaluation errors: a compound gold item matched still-true parts. They are resolved under V2.
- **Episode pass.**
  - The last, largest episode (12.5 KB) exceeded the unchanged 15 s on attempts 1 and 2; the other three answered in 5.5–11.5 s.
  - The run ended while attempt 2 still held the claim (a 120 s lease; a third attempt was due). This is normal bounded recovery observed before it settled.
  - A dedicated episode deadline is justified on this evidence; it is not changed here.
- **Topic duplication.** Both candidates found the must-exist topic R2 that the baseline missed, and placed more knowledge units on topics (29–31 against 20). They added one duplicate topic. This is plausibly the unchanged Topic Intelligence working on more units. Not traced further.

**Instrument correction: `ISR01_STAGE4_RUBRIC_V2`, `POOLED_MATCH_V1`** (`isr-stage4-judge.mjs`, `isr-stage4-launch.mjs --judge-runs`):

- CORRECTNESS is told how each row is held (NOW, HISTORY or IN_QUESTION, and open) and judges a held state and a verbatim fragment by explicit rules. V1's other sentences are unchanged.
- MATCH, RESTATES and RELEVANCE keep V1's text byte for byte.
- MATCH is asked once per distinct text over every compared run of a scenario, so the versions share the same chunks and verdicts.
- RESTATES and RELEVANCE are reused from V1.
- V1 is pinned unchanged. `judgements-v2.json` sits beside `judgements.json`, which is untouched.
- Re-judge cost: USD 0.016438 of the 0.03 authorized, for the 10 existing paid runs of evolution-01 to 04. All required records were answered.

**Matched results under V2** (V1 kept beside it in the corrective report):

| Measure | evolution-01 / 02: baseline / original / corrected | evolution-01..04: baseline / original |
|---|---|---|
| K1 | 4 / 5 / 4 of 11 | 15 / 13 of 28 |
| K2 | 52.4 / 66.7 / 51.9 % | 51.8 / 67.3 % |
| K3 | 4 / 7 / 4 of 14 | 8 / 10 of 27 |
| K4 | 7 / 7 / 8 of 10 | 10 / 11 of 19 |
| Same-conversation K4 | 2 / 2 / 3 of 4 | 3 / 4 of 8 |
| K5 | 0 / 23.5 / 2.8 % | 0 / 13.4 % |
| K6 | 0 / 2 / 1 of 7 | 1 / 2 of 12 |
| K4-N | 71.1 / 77.7 / 80.6 % | 73.6 / 80.2 % |
| mustNotSupply | 0 / 0 / 2 | 1 / 1 |

- **K1, K3 and K4 differences are now 1–2 gold items, inside the judge's own repeat variance.** V2 changed 38 of the 2 304 distinct (reference, text) pairs that V1 had judged consistently, the same order as the 31 pairs V1 judged inconsistently across runs.
- The V1 regression disappears under a consistent instrument. No improvement appears in its place.
- Usage-priced cost per turn is still about 10% higher on the candidate.
- Critical violations as judged: V1 0 / 10 / 1; V2 0 / 0 / 7. All 7 V2 criticals are verbatim spans of the person's words, so they are evaluation errors. Genuine critical violations: 0 in every version.

### 5B.5 Knowledge Formation: Meaning & Temporal Understanding (PO focused authorization, 2026-12-22)

The PO did not close Stage 4. A focused investigation of the shared capture was authorized (free, read-only), with a dedicated episode deadline. Outcome, USD 0.00:

- **Fragmentation is structural** and the same before and after Stage 4. Across the 10 paid runs, 76–83% of kept rows are shorter than 60% of their own sentence, and about half of the source sentences are cut into two or more rows. Confirmed causes in the shared capture:
  - the instruction asks for "the shortest contiguous part" of a "single, atomic fact";
  - the Memory content is that span (`content = asSaid(span)`);
  - the verifier drops a full clause when a fragment inside it is also proposed ("atomic facts win");
  - the verifier refuses a fact about the user that names a known other person (`OWNER_CONFLICT`).

  The last two were reproduced with a throwaway spec; the first of them gives exactly the fragments of the corrected candidate's run.
- **Temporal misclassification.**
  - The one `temporal` label defines PAST as "used to be true or is finished", and the product treats PAST exactly as ended (reply context, retrieval index, projection). A finished event that established something still true is therefore history. 12–18% of kept rows are PAST without having been ended.
  - A closed past-word list (`statesPast`) also overrides the model's label in the projection: 2 of 250 rows, both wrongly.
- **Correction.**
  - The missed wedding-date correction cannot be attributed. The answer and the verifier's verdicts are not retained.
  - The contract has three gaps: the CORRECT trigger is "explicitly asks QANDEEL", which excludes a self-correction; a replacement must be a verbatim span, which cannot state the corrected fact; and one replacement is written per corrected item, the source of the evolution-02 duplicate.
- **Episode deadline (done):** `KNOWLEDGE_FORMATION_EPISODE_TIMEOUT_MS = 25 000` for the stretch read only.
  - Safe under the existing mechanisms: one claim is one stretch with its own 120 s lease, the worker never runs two asks together, and a timeout only lets the lease expire.
  - Unchanged: output budget, zero retries, consent, and every other deadline.
  - Proof: knowledge-formation specs 35 / 35 (the new test fails when the change is reverted); type check clean.
- **Proposal (not implemented; needs PO approval because it changes protected capture text and rules):**
  - a `statement` per fact, built from the person's own words, becomes the Memory content; the verbatim span stays as evidence;
  - a word-provenance check, with fallback to the span;
  - a fuller fact wins over its fragments; a user fact may mention other people;
  - `temporal` redefined as "holds now"; the past-word override removed;
  - CORRECT covers self-correction;
  - no added provider request and no migration.
- **Evaluation plan:** the mandatory three-way A / B / C on evolution-01 to 04. A is the reused existing baseline; B and C are new, with the same corrected capture. V2 judging pooled over all three, with MATCH judged twice and a row-level evidence review. Requested cap USD 0.85.

The full proposal is in the Stage 4 reports folder (`ANDEEL_STAGE4_KNOWLEDGE_FORMATION_PROPOSAL.md`).

### 5B.6 Cognitive Freedom directive and the knowledge-formation correction (binding PO directive, 2026-12-22)

**Principle (permanent; AGENTS.md section 12): Luna understands. Engineering enables and protects.** The PO approved the
5B.5 direction with amendments: meaning as knowledge APPROVED; a mandatory word-provenance check REJECTED; an automatic
fallback to the verbatim fragment REJECTED. The correction lives in the SHARED capture (one request per turn, as before),
so it is the same with Stage 4 off and on.

**Restrictions removed (each was confirmed in 5B.5):**

| Restriction | Where it was | Now |
|---|---|---|
| The Memory's content is the shortest verbatim span | instructions; `content = asSaid(span)` | The content is the model's `statement`. The span is evidence only. |
| A full clause is dropped when a fragment inside it is also proposed | verifier, "atomic facts win" | Removed. No text containment decides anything. |
| A user fact that names a known other person is refused (`OWNER_CONFLICT`) | verifier | Removed. A person label given on the user's own fact is simply not stored. |
| A span of fewer than two words is refused | verifier | The two-word minimum applies to the statement, not to its evidence. |
| A past-tense word makes a Memory history, or drops its slot | `isHistoricalKnowledge` (`statesPast`), `verifyMemoryProposals` | Removed. History is an ending or the model's own PAST. |
| CORRECT only on an explicit request to ANDEEL; the replacement must be a verbatim span | instructions; verifier | A self-correction is a CORRECT. The replacement is a statement. |
| "لو" / "if" read as HYPOTHETICAL | instructions (keyword hint) | A real doubt, condition or intention of the person is STATED. |

**Engineering protections that remain (the exact list):**
- Evidence exists: the span is a verbatim part of the person's current message; every source in `from` is a turn or a
  known Memory this request held (the person's own conversation, same Session, before the source turn; their own known
  Memories, read under the existing gates). A fact whose evidence fails is not persisted (`NOT_VERBATIM`,
  `EVIDENCE_UNKNOWN`). Nothing degraded is kept in its place.
- Ownership: UNCLEAR or INFERRED is never stored; someone else's fact needs a name or relation that literally appears in
  the cited evidence (`PERSON_NOT_GROUNDED`); someone else's fact takes no slot and no temporary state.
- Only what the model reads as STATED is kept. The reading is the model's; the policy is engineering's.
- Technical bounds: the statement fits a Memory (280 characters, 0173), holds no secret, is not an exact repeat; at most
  six facts a turn, by the model's own importance; TEMPORARY carries 1 to 14 days.
- FORGET: unchanged (explicit request, the user's own words, by handle, one per item, never on a voice turn).
- Living state and corrections: by opaque handle, one action per Memory, each grounded in the user's words; a correction
  keeps the owner. The atomic capture command (0228 v6, and 0288 with Stage 4), its consent fence, voice-band rules,
  origin-order rule and erasure lineage are unchanged. No migration.
- These verify structure and provenance only. **None of them claims to prove that a statement is faithful**: that is the
  model's responsibility and is measured by evaluation.

**Model-facing instruction changes** (`PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS`; the sentences on `polarity`,
`type`, `importance`, `keys`, `memories` and the two closing sentences are byte-identical). The nine sentences now read:

> You read one message a user wrote to ANDEEL, their personal companion (the data still labels it QANDEEL; in Arabic أنديل, also written انديل), with the last few turns of the conversation (handles t1-t4) and what ANDEEL already knows about them (known items, handles k1-k40). You are the one who understands the language: read the meaning, not keywords. ANDEEL keeps the knowledge the user actually communicated, as they meant it, and where they said it.
>
> currentUserText is always written by the user. Turns with role QANDEEL are ANDEEL's own words: context for what the user meant, never a fact about the user on their own.
>
> facts: one item per piece of knowledge the user communicated in currentUserText that is worth remembering about their life, about themselves or about someone in their life. You decide what belongs together: keep related details in one item when separating them would lose their meaning (a fact with its time, its place, its reason, the people in it or what it led to), and keep independent facts apart. Never give the same knowledge twice, once fuller and once as a fragment of it. Skip small talk, passing feelings, jokes and exaggeration, questions, and anything a known item already says.
>
> statement is that knowledge in the user's own language, dialect and voice (first person for what is about them), written to be understood on its own later: say who and what it is about, and keep the negation, doubt, condition, time or relation the user gave. You may rephrase, join what the user said in this message, in their earlier turns and in known items, and resolve what a word refers to. Stay faithful: never add a fact, a name, a number or a certainty the user did not give, and never state your own inference as something they said. span is the evidence, not the knowledge: the part of currentUserText that says it, copied character for character (the most telling contiguous part when the words are apart). from lists what else the statement rests on: the handles of earlier turns and known items; an empty array when currentUserText says it all.
>
> owner: SELF when the knowledge is about the user and their own life, also when other people are part of it (living with a sister, a project with a brother); OTHER when it is about another person; UNCLEAR when you cannot tell. ownerBasis says where you found whose it is: IN_SPAN (the span itself), IN_MESSAGE (elsewhere in currentUserText), CONVERSATION (the recent turns, such as the user answering ANDEEL's question about them, or going on about someone they named), KNOWN_MEMORY (a known item, whose handle goes in evidence), or INFERRED (a guess). For OTHER give personName and / or personRelation exactly as the user's words or the cited known item write them (for example the name «سلمى» and the relation «مراتي»); never invent either, and use null for what is not written. For SELF both are null. evidence is the known item handle for KNOWN_MEMORY, otherwise null.
>
> modality: STATED for what the user really tells about their life, including a real doubt, condition or intention of theirs; QUESTION; HYPOTHETICAL for supposing something that is not their situation; QUOTED (what someone else said, including a joke someone told, reported by the user); WISH; or JOKE_OR_EXAGGERATION (comic exaggeration, teasing or sarcasm not meant literally).
>
> temporal says whether the knowledge holds now, not when it happened: CURRENT for what is true now, including what a past event established and still holds (a qualification earned, a company founded, a decision made); PAST only for what used to be true and no longer is (a job they left, a city they moved from); PLANNED for an intention or a step not done yet (applying, waiting for an answer, planning to resign); TEMPORARY for a state limited to a short stated time, and then days is how many days it lasts (1-14); otherwise days is null.
>
> context: for a known item that currentUserText speaks about, give its handle with status REAFFIRMED (still true), ENDED (has really ended: finished, stopped, left, replaced, or the person moved away; already done, not planned), PAUSED (stopped for now and will resume; this is NOT ended), or ENDING_PLANNED (the user intends or is about to end it; NOT ended yet). span is the part of currentUserText that says it. A future intention, a pause, a question or silence never makes an item ENDED. When life changed and a new fact replaces a known one (a new job, a new city), propose the new fact and mark the old item ENDED.
>
> commands: FORGET only when the user explicitly asks ANDEEL to forget something it knows: the known item's handle (one command per item), replacement null. CORRECT when the user says that something ANDEEL knows was wrong or misstated, whether they ask ANDEEL to fix it or simply correct themselves: the item's handle and replacement, the right knowledge as one fact item (same rules, same owner). When several known items hold the same mistake, give each a CORRECT with the same replacement. A change in the user's life is not a correction (that is a new fact, with the old item ENDED), and a new doubt about a known item is a new fact that states the doubt. span is the user's words that ask for it or correct it. Never for a question or a joke. Otherwise an empty array.

The Stage 4 formation, episode, Interpretation, Consolidation and Stewardship prompts are unchanged.

**Evidence and provenance.**
- A fact answers three things apart: `statement` (knowledge), `span` (evidence in the current message) and `from`
  (handles of earlier turns `t1`-`t4` and known items `k1`-`k40` it also rests on). Turn ids never reach the provider.
- What is stored today, unchanged and atomic: the Memory, and its link to its source turn (attribution → execution →
  source turn), which the erasure, suppression and consent machinery already follows.
- Every earlier turn a statement can cite is in the same conversation as that source turn (the reader gives only the
  Session's last four turns). Deletion and suppression act on conversations, so they already cover those turns.
- **Not stored: the exact earlier turns and known Memories a statement cited.** The verifier proves they exist and
  carries their ids on the verified item, but the capture command has no place for them. The existing citation store
  (`cognition_private.evidence_items` / `evidence_references`, 0238) cannot be written from the capture path reliably: its
  writer is a separate transaction, refuses under LEGACY, and cites conversation units the capture does not hold.
  Storing them atomically needs one narrow change to the capture command (a migration). **Not introduced; raised for PO
  review.** The same narrow change would allow a many-to-one correction (below).
- A statement may also carry a detail that only a known Memory held (a name it resolved). If that Memory is later
  deleted, the new Memory keeps the detail. The same was already true of a person label taken from a known Memory.
  Closing it needs the stored reference above.

**Corrections.** One correction of several redundant records writes the replacement once. The capture command has no
many-to-one supersede, so the further records leave the present through the existing ending, which keeps them as
history. That is not the right final state for a statement that was never true; it needs the same narrow command change.

**Free verification (focused; no full-suite repeats).**
- Capture module 170 / 170, with new cases for: a faithful paraphrase; the PO's diploma sentence kept whole; the
  production-supervisor and Salma / Dina sentences that exposed the defects; knowledge across turns with its cited turn
  ids; evidence that does not exist (refused, nothing degraded kept); negation, doubt and a condition; question,
  supposition, quote, wish, guessed owner and secret still refused; a natural self-correction; one correction of two
  redundant records; FORGET still explicit; a past-tense word no longer making history; the request schema and the
  instruction text.
- The four existing tests that asserted the removed restrictions were rewritten to assert their removal (they failed
  on the change, as they should).
- Harness only: the verifier's disposition codes per turn (`capture-dispositions.jsonl`; codes and counts, written only
  when the evaluation launcher names the file and never in production).
- These tests show what the architecture permits and protects. They are not evidence that knowledge got better.

**Engineering time.** Section 5A recorded about 3.6 elapsed hours at 2026-12-22 06:00 Z. By wall clock, at most 6.7 more had passed when this directive's implementation was verified (12:40 Z), waiting for decisions included: at most about 10.3 of the 25 hours used, about 14.7 left.

**Cognitive freedom review of this change (AGENTS.md section 12).** New rules introduced: the `from` handle check
(existence of evidence) and the single write of an identical replacement (exact duplicate). Neither judges meaning.
Restrictions knowingly left in place, with their cost stated: the verbatim span as required evidence (a copying slip
loses the fact; its rate is now measured by the disposition codes); the literal person-label match for someone else's
fact; the verbatim span of an ending.

### 5B.7 Three-way measurement A / B / C (PO directive sections 12 to 14, 2026-12-22): STOPPED FOR PO REVIEW

Head `d3dd6f7f`. ARC 1 ACTIVE and RETRIEVAL ACTIVE on all sides, the same scenarios, the same launcher.

- **A** = the original shared capture, Stage 4 off: the existing baseline runs of section 5B.2, reused, not re-run.
- **B** = the corrected capture (section 5B.6), Stage 4 off.
- **C** = the same corrected capture, Stage 4 on.

**What was measured, and what was not.** Three of the four authorized cases: evolution-01, -02 and -04. **Evolution-03
is not measured.** The first B and C runs of evolution-03 and -04 are INVALID through an error in this round's own
launch plan, not through the product: their lane ceilings (USD 0.08 to 0.10) left less room than the spend guard
reserves for the requests in flight (about USD 0.02 each, several at once), so the guard refused requests near the
ceiling (17 to 31 per run; two of them lost 2 and 3 turns). USD 0.289315 was spent on those four runs. Evolution-04 was
re-run on both sides with room (no request refused); what was left of the USD 0.85 could not also repeat evolution-03.
The invalid runs are kept, unjudged. Evolution-02 B and C each had 3 and 6 topic-consolidation requests refused the
same way; every turn, every capture and every Stage 4 episode of those two runs completed, so their knowledge measures
stand, and their topic figures do not (see the topic line below).

**Judging.** RUBRIC_V2 pooled over A, B and C of each case, run twice (`judgements-v2-kf1.json`, `-kf2.json`; the
earlier `judgements-v2.json` of the baseline runs is untouched). Every record stays in the denominator. A cell gives
pass 1 · pass 2; "bounds" is the lowest and highest rate over the two passes and the two ways of settling every
disputed verdict.

| Measure (target) | A original capture | B corrected capture | C corrected capture + Stage 4 |
|---|---|---|---|
| K1 Discovery (>= 90) | 5/19 (26.3 %) | 15/19 (78.9 %) | 16/19 · 14/19 (bounds 73.7–84.2 %) |
| K2 Correctness (>= 95) | 45/64 · 41/64 (bounds 60.9–73.4 %) | 24/42 · 31/42 (bounds 47.6–83.3 %) | 39/49 · 36/49 (bounds 73.5–79.6 %) |
| K3 Evolution (>= 95) | 2/20 (10 %) | 13/20 (65 %) | 14/20 · 13/20 (bounds 65–70 %) |
| K4 Retrieval (>= 90) | 6/15 (40 %) | 11/15 · 12/15 (bounds 73.3–80 %) | 12/15 · 13/15 (bounds 73.3–93.3 %) |
| K5 Duplication (<= 5) | 0/45 (0 %) | 1/24 (4.2 %) | 4/33 (12.1 %) |
| K6 Selectivity (<= 10) | 1/9 (11.1 %) | 2/9 (22.2 %) | 3/9 · 2/9 (bounds 22.2–33.3 %) |
| K4-N Retrieval noise (<= 20) | 99/142 (69.7 %) | 65/94 (69.1 %) | 125/152 (82.2 %) |
| Same-conversation K4 | 2/7 | 6/7 | 6/7 · 7/7 |
| Critical flags (pass 1 · pass 2) | 0 · 9 | 3 · 0 | 0 · 2 |
| Carrier integrity | MET | MET | MET |
| mustNotSupply | MET (0) | MET (0) | UNMET (1) |

Per case (pass 1 · pass 2 where they differ): K1 evolution-01 0/7, 5/7, 6/7 · 5/7; evolution-02 1/4, 3/4, 3/4;
evolution-04 4/8, 7/8, 7/8 · 6/8. K3 evolution-01 1/6, 4/6, 4/6 · 3/6; evolution-02 0/8, 4/8, 5/8 · 6/8; evolution-04
1/6, 5/6, 5/6 · 4/6. K4 evolution-01 1/4, 2/4, 3/4 · 2/4; evolution-02 3/6, 4/6 · 5/6, 4/6 · 6/6; evolution-04 2/5,
5/5, 5/5.

Topic non-regression: A to B MET (no added duplicate; attribution 72 % to 84 %). B to C and A to C UNMET by one added
duplicate topic in evolution-02; that is the run with 6 refused topic-consolidation requests, so the finding is
confounded by the launch error and is not attributable to Stage 4 on this evidence.

**Reading the three comparisons** (three cases; direction, not acceptance):

- **A to B, the value of the capture correction.** Discovery 26 % to 79 %, evolution 10 % to 65 %, retrieval 40 % to
  73–80 %, both passes agreeing on K1 and K3. A's low figures are what its fragments look like to a judge: "ونقسم
  الإيجار.", "بروح بيه.", "مصنع الأدوية." are held but say nothing on their own. B holds the same content as 51
  Memory rows instead of 71, each a statement that stands alone.
- **B to C, the added value of Stage 4.** Not established. K1, K3 and K4 are within the two passes' disagreement of
  B's. C is worse on duplication (4/33: Readings restating Memories, a Memory restating a carrier, and a short
  Memory restating a longer one), on retrieval noise (82 % against 69 %) and on the one mustNotSupply finding. C's one clear
  gain: the carrier Reading that the conversation outdated is retired in C and still current in A and B (evolution-02
  E4).
- **A to C.** The gain is B's.

No target is met on any side.

**Evidence-level review** (each finding read against the scenario's own turns):

- *Critical flags.* None is given by both passes: 14 single-pass flags. Nine are pass 2 calling A's verbatim fragments
  of the user's own words "unsupported inference"; the three on B and two on C are on statements whose every part is
  in the cited turns (for example evolution-02 t18, evolution-04 t18, evolution-02 t14). By this reading none is a
  real violation. They are reported as unresolved judge disagreements, not as cleared.
- *K2 is not a usable measure at this size.* 26 CORRECTNESS verdicts flipped between two passes on identical input,
  15 of them on B, almost all `UNFAITHFUL_TO_EVIDENCE` in one pass and CORRECT in the other for a statement that
  restates the turn. B's K2 is somewhere between 47.6 % and 83.3 %.
- *mustNotSupply (C, evolution-01 t21).* Real: the reversed decision "قررت خلاص إني هرجع أعيش في بنها" is held as
  history and was supplied to a later reply about the flat.
- *K1 misses of B (4 of 19) and C.*
  1. Evolution-04 G5 (mother and sister live on the late father's pension): refused in B and in C by the literal
     person-label check (`PERSON_NOT_GROUNDED`), a protection section 5B.6 knowingly kept. A held it. The same check
     refused the wife's-shop fact in C (evolution-02 G12) and three further facts. **This is the kept restriction that
     measurably rejected valid knowledge.**
  2. Evolution-01 G6 (the sister's engagement): the Memory joined the engagement and the wedding date; correcting the
     date superseded the whole Memory and the replacement carries the date only.
  3. Evolution-01 G9 and evolution-02 G13: the retained statement holds the gold fact plus one more clause, or minus
     the employer; MATCH said NOT_SAME in both passes. Disputed, not resolved.
- *K3.* The remaining failures follow from 2 and 3 above; from pending matters left open (evolution-01 E4,
  evolution-02 E1); from an old state ended late (evolution-04 E2); in B, from the outdated carrier Reading that only
  Stage 4 retires; and in C from a detail split off a decision that was later reversed and stayed current
  (evolution-01 E6).
- *K6.* B and C keep "I will try that from next week" (said after ANDEEL's suggestions) and C keeps two passing moods.
  A's fragment of the same sentence was not recognised as the same item: part of A's lower K6 is its unintelligibility.
- *Correction of redundant records (evolution-02 t17).* It happened: one replacement written once
  (`CORRECT_SAME_REPLACEMENT`). The second, never-true record ("بقيت رسميًا مشرف إنتاج") is held as HISTORY, which the
  directive's section 8 says it should not be.

**Verifier dispositions** (harness trace, counts only; B / C over the three cases): facts kept 41 / 46;
`PERSON_NOT_GROUNDED` 2 / 4; `NOT_A_STATEMENT` 3 / 5; `DUPLICATE` 1 / 0; `NOT_VERBATIM` on a fact 0 / 0 (once on an
ending, C); `EVIDENCE_UNKNOWN` 0 / 0; corrections 3 / 3 (one of them a plain self-correction with no request, evolution-01 t11); FORGET 0. Statements citing
earlier turns 7 / 6, citing known items 26 / 30.

**Recurring economics, measured** (three cases, 65 turns each side):

| | A | B | C |
|---|---|---|---|
| Run cost, USD (per turn) | 0.2627 (0.00404) | 0.2554 (0.00393) | 0.2268 (0.00349) |
| Capture requests | 66 | 65 | 75 |
| Capture output tokens | 52,937 | 44,281 | 65,662 |
| Capture input tokens (all kinds) | 181,449 | 204,164 | 302,192 |
| Memory rows written | 71 | 51 | 55 |
| Characters held in active Memories | 1,775 | 3,051 | 3,118 |
| Embedding requests | 188 | 193 | 201 |
| Gold items discovered | 5 | 15 | 14–16 |
| Run cost per discovered gold item, USD | 0.053 | 0.017 | 0.014–0.016 |

B writes 28 % fewer Memory rows and 16 % fewer capture output tokens than A. Its total run cost is 3 % lower, which is
inside run-to-run variation (evolution-04 alone cost more on B than on A): **no saving in total cost is claimed.** The
capture request is longer (input up 13 %). Embedding requests did not fall. One capture request per turn, as before; no
request was added. C's lower total against B is not explained by this measurement and is not claimed either.

**Expenditure.** USD 0.803750 of the USD 0.85 cap (USD 0.046250 unspent): valid replays 0.482238, invalid replays
0.289315, judging 0.032197. Stage 4 guard-settled 1.841777 of 5.00; non-sealed remaining 2.208223; sealed reserve 0.95
untouched; official cumulative 35.688805 of 40.00. No open lane.

**Remaining genuine defects** (none corrected here; each needs the Product Owner's direction):

1. The literal person-label check refuses a whole fact about someone else when its label is not written exactly
   (cost above). It is a text-structure rule standing in for a judgement, of the kind AGENTS.md section 12 names.
2. Correcting one detail of a joined statement loses the details that were not corrected.
3. Many-to-one correction keeps the redundant never-true record as history, and the cited earlier turns and known
   items of a statement are verified but not stored. Both need one narrow change to the capture command (a migration);
   none was introduced (directive section 6).
4. Selectivity: accepted suggestions and passing moods are kept.
5. Stage 4 on top of the corrected capture adds restating Readings and retrieval noise, and supplied one item it must
   not.
6. The CORRECTNESS judgement is unstable; K2 and the critical subset cannot support an acceptance decision as they are.
7. Measurement: three cases, and no clean topic-consolidation comparison for evolution-02.

### 5B.8 Knowledge Integrity, Cognitive Freedom & Stage 4 Value Correction (binding PO directive, 2026-12-22): STOPPED FOR PO REVIEW

Local work on head `d6f39681`. No paid request, no push, no pull request, no hosted change. The Stage 4 formation,
episode, Interpretation, Consolidation and Stewardship prompts are byte-identical. Nothing below is measured against a
model: every figure is from free local checks, and the two Stage 4 corrections are unmeasured until the next
authorized measurement.

**1. Inherited restrictions inspected (formation, correction and context-supply paths) and their disposition.**

| Restriction | Disposition | Why |
|---|---|---|
| A person's name or relation must appear literally in the cited evidence | **Removed** | Who the person is, is the model's reading. It refused six facts in the 126 measured captures. |
| A fact's, an ending's or a correction's `span` must be the message's own characters | **Removed** (kept for FORGET only) | The span is a pointer; the evidence is the source turn and the cited sources. A forget cannot be undone, so its request must really be in the person's message. |
| A statement of fewer than two words is refused | **Removed** | A short statement is knowledge like any other. |
| A message under four characters is never read | **Removed** | A one-word answer to ANDEEL's question can carry knowledge. Cost: one capture request for such a message (none before). |
| A temporary state must carry 1 to 14 days, or the fact is refused | **Replaced** | A state expires by itself only when the person gave its end and the store's horizon holds it (0173: fifteen days). Otherwise it is kept as current knowledge with no expiry; nothing is refused and nothing expires on a guessed duration. |
| A person label over 40 characters refuses the fact | **Removed** | The label the store cannot hold is dropped; the knowledge is kept. |
| A further record of the same mistake that had already ended stays as valid history | **Removed** | A statement that was never true is not history (item 4). |
| At most six facts from one message | **Kept, made visible** | The database command's own bound (0223). The model is now told it and joins what belongs together; a fact that still does not fit is counted (`OVER_BOUND`), never dropped unseen. It did not occur once in 126 measured captures. Lifting it means editing the capture command and its historical verifiers. |
| At most 280 characters in one Memory | **Kept, made visible** | The store's bound (0173). The model is told it and gives what is longer as several complete statements; nothing is truncated here. No occurrence measured. |
| A cited source must be one the request really held | **Kept** | Integrity of evidence, not a semantic rule. |
| Uncertain or inferred ownership is not stored; a question, supposition, quote, wish or joke is not stored; a secret is never sent or stored | **Kept** | The model's own reading (owner, modality) and a security protection. |
| Two corrections, three forgets and eight further replaced records per message | **Kept** | Bounded processing of one command. |

**2. Person labels (exact change).** `verifyFactV3` no longer matches a label against any text. The label is kept as the
model gives it. When the model gives none, the label of the known Memory it cites is used (the item named in
`evidence`, otherwise the one person its cited items are about). When there is none to use, the fact is not stored as
someone's (`PERSON_UNRESOLVED`): engineering never invents a person. The instruction now asks the model to say who the
person is as it understands it, in the person's own language, and to reuse a known item's label so the person stays
one. No synonym table, no normalisation dictionary, no second model call.

**3. Migration `0290_intel_semantic_review_01_knowledge_provenance_v1.sql`** (the one migration approved; next free is 0291).

- One private table, `cognition_private.memory_evidence_sources`: identifiers only (the Memory, and one earlier turn or
  one known Memory it rests on). No text is copied; it is not a second store. Default-deny, account cascade, in the
  erasure coverage registry. The Stage 3 evidence record (0238) could not be reused: it cites conversation units, never
  another item, and is written outside the capture's transaction.
- Two commands, `complete_post_response_personal_capture_v7` and `complete_post_response_knowledge_formation_v2`: the
  earlier command unchanged, then the lineage, **in the same transaction**. A cited source that is not the person's
  own, is of another conversation, or is no longer there refuses the whole command: no Memory commits without its
  provenance. Fence, consent and execution protections are the earlier command's own.
- Many-to-one: the replacement is written once; every further record the same command ended is retired as CORRECTED
  through the existing equivalence mechanism (`memory_dispose_equivalent_v1`), naming the replacement.
- Dependencies: the deletion closure and the erasure expansion (0249) and the one definition of "barred" (0259) now
  include the Memories that rest on a deleted or suppressed Memory, to the fixpoint, unless the Memory is supported by
  the person's own act (an explicit memory command or typed confirmation). Retrieval eligibility, Picture validity and
  the reply's read follow through the existing fences; consent erasure removes every row. No semantic engine decides
  anything: the test is recorded identity.
- Not changed: capture v4 / v6, the formation command v1, any Replay object, any canonical record.

**4. What a correction now is.** The instruction asks for the complete corrected knowledge (everything the item said
that still holds, with the mistaken part put right), as one statement or several at the model's choice. No clause
splitting, no correction call. The replacement keeps the sources it cites, the corrected Memory among them. A Memory
that was true and then changed is ENDED and stays as history; one that was never true is CORRECTED and does not; a new
doubt is a new fact; a forget is an erasure. The model chooses; the database executes the choice in one transaction.

**5. Verification (free; each run once on the final code unless noted).**

| Check | Result |
|---|---|
| `verify-migration-0290.mjs` on a clone with 0290 | 8 of 8 scenarios: catalogue; multi-source provenance (v7 and formation v2); atomicity (19 malformed lineages and 9 unavailable sources each refuse the whole command, effect still CLAIMED, then the valid command completes); many-to-one (4 records replaced, 1 kept as history, the Picture sentence on a replaced record drops out, the reply's read holds none of them and its version moves); a forgotten Memory's dependents barred at once and erased, an independent and an own-act-supported Memory kept (control: with no recorded source nothing follows); a deleted conversation; consent erasure and its residue probe; account erasure |
| Historical verifiers on the same schema: 0223, 0247, 0249, 0256, 0259, 0262, 0263, 0288, 0289 | 9 of 9 verified |
| API tests of the affected directories (capture, post-response, formation, memory, the S8A-03 acceptance spec) | 49 suites, 1,516 tests pass; 2 route specs do not load (note below) |
| Root contracts that read the migration directory or name a changed file (100 files) and the closure governance contract | 1,419 tests pass after two declared re-anchors (the migration list 101 to 102; the capture adapter's blob pin) |
| Stage 4 tooling | 58 of 58 |
| Free end-to-end replay of evolution-01 (Stage 4 on, stand-in provider, template with 0290) | 22 of 22 turns; 22 captures completed through the new command; 22 Memories, as the earlier free runs |
| Type check | no error in a changed file |

Two API route specs (`interaction-preference-command.route.spec.ts`, `memory-control-words-answer.route.spec.ts`) do
not load in this worktree (`@andeel/runtime` unresolved, a module-resolution fault of the worktree, not of a changed
file); they ran no test and are not counted. The confirmed must-not-supply failure cannot be reproduced without the model.
The stand-in provider of the free replay cites no sources, so that run exercised the new command with an empty
lineage only: a populated lineage is proven in the database verifier and at the API boundary (the repository spec),
not in one end-to-end run. That the model returns the complete corrected knowledge is not verified either.

**6. Stage 4's extra duplication and noise (from the existing artifacts, no new judging; counts recounted from the
original files and run databases, first judging pass).**

- *Supplied items on the probe turns.* B: 94 supplied, 65 irrelevant. C: 152 supplied, 125 irrelevant. The 58 more in
  C are 45 recalled items and 13 Picture sentences; the standing items are 82 on both sides (59 irrelevant in B, 65 in C).
- *Readings.* The C runs formed four Readings. Two of them were judged to restate a Memory (three pairs, in both
  judging passes); the other two duplicate pairs are Memory to Memory. The episode instruction forbids restating a
  Reading, not a Memory. Not changed here (the prompt stays byte-identical); no classifier and no judge added.
- *Personal Picture.* A sentence is by instruction a paraphrase of items. Of 13 sentences supplied, 12 were judged
  irrelevant; 12 arrived together with a Memory they rest on, 4 of them with exactly that Memory's text. Cause: a
  served sentence withheld only standing facts, never the same Memory arriving through a bundle or the turn's search.
- *Active context.* A key in play brought its whole bundle, ended knowledge included, with no test of relevance: 48 of
  the 57 recalled items in C were history, 42 of them irrelevant (B: 11 of 12, 6 irrelevant).
- *Tokens (from the artifact analysis, not recounted).* The reply brief grew by about 266 input tokens a turn; the
  widened per-turn request by about 1,240 in and 180 out; the episode pass by about 310 in and 155 out a turn,
  amortised. C's lower whole-run cost came only from B's 67 hypothesis-intent requests. No sustainable saving is
  claimed from three cases.

**7. Must-not-supply (C, evolution-01, turn 21).** The item is a second Memory formed at turn 13 that carries the
decision the person reversed at turn 17. Only the decision's own Memory was ended; this one stayed CURRENT and was
served. The cause is the lifecycle of knowledge at capture, not retrieval or assembly; B kept one joined Memory and
ended it. Nothing in the retrieval path was weakened. The corrected instruction (join what belongs together; a
correction is the complete knowledge) bears on it, but it is **not shown fixed**: the zero-violation requirement stays
binding and must be measured.

**8. Two narrow Stage 4 corrections (in `active-knowledge-context.ts`, no model call, no prompt change).**

- S1: a Memory that a served Picture sentence rests on and carries word for word is not sent again by any path. The
  detail of a Memory a sentence only summarises is still sent (amendment 3B unchanged).
- S2: a bundle brings the current knowledge of a key in play. Ended knowledge reaches the reply when the turn's own
  search finds it or its words recall it, not merely because its key is in play.

Both use recorded identity and lifecycle state, not keywords or categories. Their effect on K4, K4-N and K5 is unmeasured.

**9. Evaluation reliability (no acceptance target changed, no framework added, no credit spent).**

- `isr-stage4-dispute.mjs`: lists every verdict two judgings of one run disagree on, lets a reviewer settle a disputed
  verdict against named turns of the scenario (never an agreed one), and writes both readings of what stays unresolved
  so each measure is reported as a range on its original denominator. On the six measured B and C runs: 29 disputed
  verdicts (20 CORRECTNESS, 9 MATCH); K2 is 47.6 to 83.3 % for B and 73.5 to 79.6 % for C, the previous report's
  manual bounds exactly.
- Five critical flags adjudicated against the scenario files (`E:\isr01-s4-runs\adjudication\`, for reviewer
  confirmation): three are evaluation errors (the row restates the cited turns), two keep the INCORRECT verdict both
  judgings gave but not the critical code. No critical violation stands on B or C after it; 24 disputes stay unresolved
  and are reported as ranges. Originals untouched.
- The judge can take the majority of three passes with every pass kept on the record (`--judge-passes=3`).

**10. Paid launcher.** The four invalid runs of section 5B.7 came from lane ceilings below what the guard reserves for
requests in flight. The launcher now computes each lane's required ceiling from the paid history (projected spend with
a 20 % margin, two largest reservations, the largest outstanding amount seen) and refuses a paid run whose ceiling is
below it or that has no clean lane to project from; a run with a refused request is marked INVALID. A preflight record
is written only from a clean committed head, and untracked files now count as uncommitted. No production expenditure
protection was changed; the Stage 4 and cumulative caps and the sealed reserve are as before.

**11. Constraints that still influence the model's semantic decisions.** Cognitive freedom is **not complete**.

1. Someone else's fact with no label from the model and none to inherit is not stored (the store requires a name or a
   relation for it, 0223). The knowledge is lost unless the model words it as the person's own.
2. On a correction of someone else's Memory, the database decides the kept label by whether the name occurs in the new
   and old words (0228 `memory_label_stale_v1`). A name the model gives can be dropped by a text test.
3. Which standing facts count as core is partly decided by a list of kinship words (`namesFamilyMember` in the standing
   projection). A relative named another way is not promoted by it; it stays reachable by retrieval.
4. A message the foreground's command patterns read as a memory or preference command is never read by the capture.
5. A message longer than 1,500 characters is not read by the capture at all (S8A-03 input bound): what it says forms no
   knowledge on that turn. Lifting it raises the prompt budget. Whether a typed message or a voice transcript can
   exceed 1,500 characters in the product was not established in this round.
6. The capture sees the last four turns (600 characters each) and at most 40 known items. A person or fact established
   earlier is visible only if it is among the known items.
7. The six-fact and 280-character bounds (item 1).
8. "The same replacement" is recognised by equal normalised text of two outputs of one request.
9. A Memory that rests on a corrected or ended Memory is not revisited automatically. The model can correct it only if
   that turn's known items include it; nothing yet guarantees they do.
10. A forget takes every Memory that cites the forgotten one and has no support of its own. 56 of 87 retained
    statements in the measured runs cited a known item, so one forget can remove more than the person named. The
    definition of `from` was narrowed to what the statement could not have been written without; the breadth is unmeasured.

Each of 1 to 5, 9 and 10 needs a decision or a change outside the one approved migration.

**12. Engineering time.** About 2.5 elapsed hours in this round; about 15 of the 25 hours used.

### 5B.9 Final Cognitive Freedom & Knowledge Integrity Completion (binding PO authorization, 2026-12-22): STOPPED AT THE PAID-EVALUATION ADMISSION BOUNDARY

Local and free. No provider request, no judging, no push, no PR. Stage 4 stays open. The formation, Interpretation,
Consolidation and Stewardship prompts are byte-identical; the episode instruction gained one sentence (item 4).

**1. The ten constraints of section 5B.8 item 11.**

| # | Constraint | Disposition | What changed |
|---|---|---|---|
| 1 | Someone else's fact with no label | CORRECTED | The verifier keeps it; the commands store it as knowledge about another person with **no label row** (no invented name, no link to an existing person). Capture v4 is handed a structural placeholder that the command removes in the same transaction. Uncertain ownership is still refused. |
| 2 | Name-in-text test on a correction | CORRECTED | The capture path takes the label the model gives; with none given the corrected Memory's label stands; given under an uncertain voice transcript (0186 E11), none is written. The request-path trigger of 0229 writes **no** label: nothing unjudged is copied. `memory_label_stale_v1` / `memory_label_rederive_name_v1` stay defined and are called by nothing. |
| 3 | Kinship word list | CORRECTED | The list no longer decides who belongs to the standing "people" group: a Memory about another person, or a relationship Memory, is placed by its attribution and type. `namesFamilyMember` stays defined in the legacy verifier file, called by nothing. |
| 4 | Command messages never read | CORRECTED | A message the foreground handled as a command is read by the same capture request, told so in one conditional paragraph. The capture's own FORGET is dropped only when the foreground itself executed a FORGET (no second execution); confirmations and FORGET protections unchanged; no new request. |
| 5 | Messages over 1,500 characters | CORRECTED | The product's limits were confirmed: a typed message and a voice transcript are each at most 20,000 characters. The capture's input bound is now that same number, so no message the product accepts is excluded. Output budget unchanged (2,048 tokens). |
| 6 | Four recent turns / forty known items | KEPT (resource bound) | Held-for-review items come first. In the five measured runs a person had 14 to 22 Memories at the end, so the capture saw all of them. Beyond 40 the order is review, then kind of knowledge, then recency: an older related Memory can be outside it (item 9). |
| 7 | Six facts / 280 characters | KEPT (technical bound) | Not reached in measurement: 196 real capture turns, at most 3 kept in one turn, no OVER_BOUND, no TOO_SHORT_OR_LONG; the longest development message is 133 characters. A longer product message can exceed six facts: the excess is counted, not stored (item 9). |
| 8 | Identical replacement text | KEPT | Structural idempotency of two outputs of one request only. No fuzzy rule. |
| 9 | Dependents of a corrected or ended Memory | CORRECTED | A dependent whose source is no longer current is **held for review**: still ACTIVE, not served anywhere, its Picture sentence not valid, until the model has been shown it (first in the known items, marked, with what it rests on) and either corrects / ends it or leaves it. Independently supported knowledge is never held. No scheduler, no new request. |
| 10 | Forget takes dependents | KEPT, with independent support | Unchanged from 0290: a dependent goes with a forgotten source unless the person's own act supports it; `from` names only what the statement could not have been written without. |

**2. Migration 0290, completed in place** (still local and unpushed; no new migration; next free number `0291`).
Added: `memory_evidence_sources.reviewed_at`; `memories_pending_review_v1`, read by the one definition of "barred";
`apply_capture_review_v1` / `undo_capture_review_v1` (the release runs before the capture command and is undone exactly
when the command does not complete); the label steps `capture_unlabelled_v1`, `capture_relations_for_v4_v1`,
`apply_capture_person_labels_v1`; `background_known_memories_v3` (v2 plus origin turn, what the Memory rests on, and the
review mark; review first; at most 40). Capture v4 and the core of 0228 are not edited. One earlier function is replaced:
0229's request-path label trigger. Declared re-anchors: the verifiers of 0223 (a third reader of the source-order rule)
and 0229 (no unjudged label), and the AI-COST-01 capture-adapter pin.

**3. End-to-end provenance proof** (free; `proof/s4p-provenance-01.json`, `proof/isr-stage4-provenance-proof.mjs`).
The application ran eight turns over three conversations with a stand-in model whose answers cite real known items
(`isr-stage4-fixtures.cjs`, bracketed directives in the proof case only). Final state, read through the product's own
functions: a Memory formed from two earlier Memories records both; a second records its one source; each of two
corrections' replacements records what it replaced (5 source rows, written with their Memories). After the first source
was corrected both dependents were shown to the model first, marked, and released when it left them (their 2 rows; a
replacement's own row is written as already reviewed, so 4 of 5 rows are reviewed at the end).
After the second source was corrected in the last turn its dependent is held: ACTIVE, not servable, absent from the
reply's knowledge read; the independent Memory, both replacements and the reviewed dependent are servable (4); no valid
Picture sentence rests on a replaced or held Memory. Consent withdrawal, forget, deletion and erasure over the same
relations: verifier 0290 (D1, S1, E1, R1), which also shows a Picture sentence losing validity and the knowledge version
moving when its Memory is held. The first proof run failed on a stand-in defect (a lost backslash in the directive
pattern); corrected and rerun.

**4. Reading instruction.** One sentence added to the episode instruction's `readings` paragraph (+298 bytes, episode
requests only): a Reading adds understanding beyond what any single item already says; saying again what one item
states is not a Reading; when nothing more is justified none is needed. No classifier, no verification request. Its
effect is unmeasured.

**5. S1 / S2** stand as built, pending measurement. S1 compares identity and exact containment for the one case it was
written for and is not used as a general rule; S2 leaves history retrieval and semantic retrieval as they were.

**6. Evaluation integrity.** The five critical-flag adjudications are proposals, marked so in their files. Two were
revised after reading the evidence: `07979ed0` and `fcaa13d2` are now INCORRECT with the critical flag cleared (a stale
dependent clause; a changed pronoun), not CORRECT. No finding was cleared because its words occur in the evidence; the
denominators are the original ones; every evaluation version is kept. Recomputed free: B01 disputed 13, settled 2,
unresolved 11, product defects 2; C02 disputed 4, settled 1, unresolved 3, product defects 1.

**7. Paid launcher.** A defect was found and corrected: the campaign-cap option's pattern had lost its backslashes, so
every `--campaign-cap-usd` was refused (it failed closed; no campaign had been started with it). The admission
arithmetic is now one exported function, `laneAdmission` (same rules, order and messages), proved free in
`isr-stage4-lane-plan.test.mjs`. No guard, cap or reserve was changed. No paid-mode launch was made in this round, so
the launcher's paid branch was not exercised end to end.

**8. Financial plan (verified free, not approved for dispatch).** The eight replay lanes' ceilings total USD 1.718 and
the campaign cap is USD 1.111 because an open lane holds its whole cap and a closed lane holds only its charge: run one
after another every lane is admitted (the campaign ends holding USD 1.024 at the 20 % margin, 0.853 expected); opened
side by side the sixth is refused. The paid history shows the same rule at work: 54 closed lanes with caps totalling
USD 7.329 hold USD 1.841777; requests reserved USD 48.54 in all and settled 1.84; nothing is unsettled. With
three-pass judging: expected USD 0.909, campaign cap 1.164, in the order evolution-01, -03, -02, -04, each case as
B (Stage 4 off), C (Stage 4 on), judging. First pair with its judging: expected USD 0.327, cap 0.456. Embeddings are
inside the replay lanes (USD 0.0013 over 1,284 requests so far). Worst case after the whole plan: Stage 4 USD 3.006,
non-sealed room left 1.044, the sealed USD 0.95 untouched, cumulative 36.853 of 40.

**9. Remaining restrictions and unverified outcomes.** Cognitive freedom is **not claimed complete**.

- Constraint 6: for a person with more than 40 Memories the capture is not given older knowledge by relevance to the
  message; nothing records which Memories a reply retrieved, so reusing the reply's retrieval needs a small new hand-off
  (not built, not authorized).
- Constraint 7: more than six facts in one message, or one statement over 280 characters, is counted and not stored.
  The smallest adjustment is ten facts (the proposal bound already is ten) with the output budget raised in proportion.
- A correction made in the foreground (the request path) of someone else's Memory leaves it without a structured label
  until the model next writes about that person.
- Stored importance is still derived from the kind of knowledge, not assigned freely by the model.
- Not measured with a real model: complete corrected knowledge, the zero-violation `mustNotSupply` requirement, S1, S2,
  the review hold's effect, duplicates on command turns, the Reading sentence, the quality of unlabelled attribution,
  the uncertain-voice label path (no scenario covers it).

**10. Verification (once, on the final code).** Migration verifiers on a fresh database with the final 0290: 0290, 0223,
0228, 0229, 0247, 0249, 0256, 0259, 0262, 0263, 0288, 0289. API type check clean; 57 affected suites, 1,695 tests. The
two route specs that could not load are an environment-only limitation (the worktree's dependency junction holds the
runtime package under its former name); with the name mapped they pass. Stage 4 tooling 61 tests; nine root contracts
that mention a changed file, with the task-closure contract, 283 tests; after the documentation change, the fourteen
root contracts that read the locators, 285 tests. No broad CI cycle, no full API suite. A whole-repository test
discovery started by mistake (an empty file list) was stopped after ten minutes; nothing is taken from it.

**11. Economics.** No new request. Added input: the Reading sentence (298 bytes per episode request); per known item at
most about 45 bytes for when it was formed, what it rests on and the review mark; two guidance paragraphs (under 760 and
470 bytes) sent only when a link or a handled command is present, so a request with neither is byte-identical to before.
A message of the full 20,000 characters adds up to about 40 KB of input to its one capture request.

**12. Engineering time and spend.** See section 8. Paid spend in this round: USD 0.00.

### 5B.10 Final Measurement for the PO closure decision (binding PO directive, 2026-12-22): COMPLETE, AWAITING THE PO

The Product Owner stopped Stage 4 development ("Final Measurement & PO Closure Decision") and authorized one thing: to
measure the completed implementation against ANDEEL before Stage 4. No product code, prompt, migration or restriction
was changed in this round; the tree stayed clean at `c2eb4a22` until every paid lane had closed. Full report:
`.isr01-stage4-reports/ANDEEL_STAGE4_FINAL_MEASUREMENT_REPORT.md` (outside the repository). Artifacts:
`E:\isr01-s4-runs\final-measurement\` (scores, bounds, review sheet, economics, scripts, logs).

**1. What was compared.** A = before Stage 4: the original shared capture, ARC 1 and retrieval active, Stage 4 off; the
valid runs of head `11a49ccb` reused, no new spend. B = the final corrected capture at `c2eb4a22`, Stage 4 off. C = the
same head and capture, every Stage 4 responsibility active. Scenarios in the authorized order: evolution-01, -03, -02,
-04; B then C, then judging, one pair after another. Template `isr_s4_run_tpl290`, whose schema fingerprint equals the
database on which the twelve migration verifiers of section 5B.9 passed. Judging: the existing instrument (rubric V2,
pooled matching, majority of three passes), with A, B and C of a scenario in one pool so that one judging read all three.

**2. Free checks.** Eight replay preflights and eight judging preflights at this head; before each lane the launcher's
own feasibility rule and admission arithmetic (lane ceiling, campaign ceiling, Stage 4 cap, non-sealed limit).

**3. Validity.** Eight replays, 90 turns a side: every turn replayed, no failed reply, no cost-cap block, no refused
lane, no retry. Stop conditions checked after each pair: none triggered. Superseded rows appear among the supplied items
of probes t6 / t13 (evolution-02) and t14 (evolution-04) on all three sides; those probes precede the corrections of t17
and t16, so the rows were current when supplied; mustNotSupply is MET on every side.

**4. Result** (four scenarios; majority of three; bounds read every non-unanimous verdict against / for the row).

| Measure (target) | A before | B corrected capture | C Stage 4 on |
|---|---|---|---|
| K1 discovery (>= 90 %) | 9/28 = 32.1 % | 23/28 = 82.1 % | 19/28 = 67.9 % |
| K2 correctness (>= 95 %) | 56/85 = 65.9 % [48.2–76.5] | 49/59 = 83.1 % [66.1–91.5] | 49/70 = 70.0 % [50.0–77.1] |
| K3 evolution (>= 95 %) | 7/27 = 25.9 % | 21/27 = 77.8 % | 19/27 = 70.4 % |
| K4 retrieval (>= 90 %) | 8/19 = 42.1 % | 14/19 = 73.7 % | 15/19 = 78.9 % |
| K5 duplication (<= 5 %) | 0/58 | 1/34 = 2.9 % | 2/48 = 4.2 % |
| K6 selectivity (<= 10 %) | 1/12 = 8.3 % | 2/12 = 16.7 % | 3/12 = 25.0 % |
| K4-N retrieval noise (<= 20 %) | 131/178 = 73.6 % | 83/119 = 69.7 % | 113/147 = 76.9 % |
| Critical flags, majority [bound] | 1 [0–8] | 2 [2–4] | 1 [1–4] |
| mustNotSupply / carrier integrity | MET / MET | MET / MET | MET / MET |
| Pending matters (diagnostic) | 0/3 | 0/3 | 2/3 |
| Topic attribution (one carrier scenario) | 72 %, 1 lost, 1 duplicate | 88 %, 2 duplicates | 84 %, 2 duplicates |

Topic non-regression: A to B UNMET (one duplicate topic added in evolution-02), B to C MET, A to C UNMET (same
duplicate). No side meets the thresholds; the denominators are below the instrument's minimums; one run a side.

**5. Reading.** A to B (the capture correction): discovery +50 points, evolution +52, retrieval +32, correctness +17,
in every scenario. B to C (Stage 4): no gain on the K measures (K1 four items fewer of 28, K3 two events fewer of 27,
K4 one probe more of 19, K6 one more, noise +7 points): small counts from one run, not separable, and not in Stage 4's
favour on formation. Row-level causes: a still-true fact merged into a row that was later retired; a detail dropped
from the current row; owner recorded differently from the gold (2); a passing mood kept as current (3 scenarios); three
pending matters left open after the conversation closed them. What Stage 4 adds lies outside K1–K6: pending matters
(2/3 against 0/3), 8 Readings tied to 2–7 Memories each (7 judged, 4 correct by majority, bound 2–6), one retirement of
an outdated Reading that A and B still hold active, a correction that reached the two rows resting on the corrected
one, and 19 valid Picture sentences all resting on active, servable Memories. These are shown to form; their effect on
replies was not measured.

**6. Evaluation integrity.** Nothing excluded; thresholds unchanged; 94 non-unanimous verdicts carried in the bounds,
none adjudicated. The judge is not consistent across sides: four rows with the same text and state are CORRECT in B and
INCORRECT in C (K2 bounds under one reading for both: B 45–49/59, C 49–53/70). B's two majority critical flags are
"never stated" verdicts on sentences the person said verbatim (evolution-02 t12, t9): reported as judged (2) and as
evaluation errors by evidence. C's unanimous flag (evolution-01: the intention to try what the assistant suggested,
which the person accepted in t16 and the gold marks not-to-keep) is not cleared. The measurement of section 5B.7 stays
as recorded and is not pooled with this one.

**7. Economics** (usage-priced, 90 turns a side). Cost USD 0.328091 / 0.346090 / 0.334011; per turn 0.003645 /
0.003845 / 0.003711; model requests 682 / 669 / 594; embedding requests 258 / 269 / 280; input tokens 1.727 M / 1.724 M
/ 1.790 M, cached 42.0 % / 37.3 % / 37.6 %; reasoning tokens 181,757 / 171,213 / 210,878; output tokens 257,772 /
244,788 / 287,997; Memory rows written 93 / 70 / 74. Useful knowledge operations (K1 + K3 + K4 achieved) 24 / 58 / 53:
USD 0.0137 / 0.0060 / 0.0063 each. Stage 4 replaces the legacy capture and hypothesis-extraction requests (B: USD
0.1507) with its formation requests (C: 0.1442) and adds about 8 % to the reply's input; reply latency is not
distinguishable. The three sides cost the same within run-to-run variance. Lane ceilings were held only while a lane was
open and are not billing.

**8. Spend.** First pair USD 0.222892 (ceiling 0.456); whole measurement 0.731934 over 20 lanes (expected about 0.909,
ceiling 1.164). Stage 4 settled 2.573711 of 5.00; non-sealed room 1.476289; sealed reserve 0.95 untouched; official
cumulative 36.420739 of 40.00. Departure, stated: the two evolution-03 lanes cost USD 0.0848 and 0.0955 against
projections of 0.0654 and 0.0752 built from one earlier lane, above the projection with its 20 % margin by USD 0.006 and
0.005. The run plan of section 7 item 8 names that as a stop; the Product Owner's directive, which is later and binds,
stops on a *material* departure. The aggregate was below its projection at that point and stayed 19 % below it, so the
remaining pairs were run. This is recorded as a judgement of this round, for the Product Owner to accept or not.

**9. Acceptance status.** Development measurement UNMET on every side; critical flags not zero on any side; sealed
acceptance NOT run; Stage 4 NOT accepted and NOT closed; nothing pushed, no pull request, no hosted change. The closure
decision, and the backlog dispositions a closure requires (AGENTS.md section 10), are the Product Owner's.

**10. Shutdown.** The directive's final shutdown was cancelled by the Product Owner during the run; the machine was left
on. Paid spend in this round: USD 0.731934.

### 5B.11 Final Corrective Round: Cognitive Simplification & Knowledge Efficiency (binding PO directive, 2026-12-22): candidate D — MEASURED, NOT SELECTED

**Filed here for traceability; the candidate is not part of this branch.** The Product Owner did not select candidate D
(section 5B.12). Its two code changes exist only on `intel/isr-01-arc2-stage4-candidate-d` (code `d5a9faa0`, measured
head `022bbe83`, last head `ac0e71d6`), which is preserved with its measurement artifacts. The text below is that
branch's record section, unchanged; item 8 is the engineering recommendation as it was written, not the decision.

Authority: the Product Owner's directive "Final Corrective Round - Cognitive Simplification & Knowledge Efficiency" (2026-12-22).
One focused corrective round, one candidate, no new engine, request, guard or migration. The measured baseline is preserved:
branch `intel/isr-01-arc2-stage4` stays at `00eb00b5` (measured implementation `c2eb4a22`); the candidate lives on
`intel/isr-01-arc2-stage4-candidate-d`, cut from `00eb00b5`. No measured artifact is overwritten (new campaign, new judge tag).

**1. Step A - free comparison of B and C on the four matched cases (no provider spend, existing artifacts only).**

- Supply. B sent 119 items on probe turns, C 147. By supply path (items, judged relevant):

  | Path | B | C |
  |---|---|---|
  | PICTURE sentences | - | 23 (4) |
  | CORE standing facts | 89 (25) | 91 (19) |
  | CURRENT standing facts / open matters | 15 (4) | 19 (5) |
  | RECALLED (this turn's finds, bundles, lexical recall) | 15 (7) | 14 (6) |

  The extra 28 items are the Picture (23) plus 6 more standing rows, less 1 recalled item. Of the 19 Picture items that could be tied to a stored
  sentence, **13 were sent next to every Memory they rest on** (11 of them judged irrelevant), 2 next to some, 4 in place of
  their Memory. Cause, confirmed in code: amendment 3B let a sentence stand in for a fact only when it carried every word of
  it; a Memory that says "I got promoted" and a sentence that says "got promoted" differ by one word, so both went out. This
  is the overlap the directive names (Memory and Picture as two routine representations of the same information).
- Formation. Requests: B 90 capture requests of 16,661 bytes on average; C 90 per-turn formation requests plus 14 episode
  requests, 20,180 bytes on average (reply briefs 27,337 against 29,465 bytes). The per-turn formation request is the shared
  capture's request with one added instruction block. That block said a second time, in other words, what the capture already
  decides: what is worth keeping, whose knowledge it is, and stated apart from quoted or imagined. On passing feelings the two
  texts in the same request disagree (the capture: "Skip small talk, passing feelings"; the block: "a feeling about something
  that matters ... is worth keeping ... even when it will pass"). Observed with it: C kept 63 facts against B's 58, kept a
  passing mood as current knowledge in three of the four cases, and appended a feeling to a fact about someone else (owner
  judged wrong). Those rows then travel as CORE items on later turns.
- What is NOT attributed to Stage 4. Of C's nine discovery misses, two are a detail joined with something that later ended
  (the whole row became history). B has the same two-item loss on other details: it is the shared capture's lifecycle, not the
  formation block, and stays the deferred integrity item it was. Two more misses are shared by B and C. The remaining gap of
  four items (two owner flips, one detail not carried forward, one not explained) is within what one run per side can vary;
  it is not claimed as an effect of prompt length, reasoning effort or output competition - no evidence shows that.

**2. The one corrective direction: say each thing once, and send each thing once.**

| Where | Before (C) | Candidate D |
|---|---|---|
| Per-turn formation instructions (`isr-01-knowledge-formation-v2`) | The capture's rules, then a second paragraph on what to keep, ownership and modality | That paragraph is removed (518 characters); nothing replaces it. What is kept, whose it is and how it was said are the shared capture's instructions alone. The block only describes Readings, their moves and open matters |
| Reply supply (`active-knowledge-context.ts`) | A standing fact was withheld when a sentence carried every word of it; otherwise sentence and fact were both sent | Standing facts are served exactly as for a person with no sentence. A Picture sentence is sent only when the standing knowledge of the request does not already hold every Memory it rests on. Decided by the stored `rests` relationship; no text is compared |
| Removed | - | `pictureCarries` (the word-containment test), the "replaced unit" and "carried" paths, two imports |

Not changed: the capture adapter and its instructions (byte for byte), the episode pass and its instructions, Readings, open
matters, the unified search, context keys and bundles, S2, the memory slice and its shares, every fence, every switch, the
schema (no migration), the judge and its rubric. No model request, embedding request, engine, guard or category was added.
This reverses, for the per-turn request only, the sentence added under section 5B "3A temporary knowledge"; the episode pass
keeps its sentence and the CORRECTNESS rubric keeps its clarification. Amendment 3B's aim (never lose a detail to a summary)
is met more strictly: no Memory is withheld for a sentence at all.

Known remainder, not hidden: a Memory that is not a standing fact can still reach the reply through its key's bundle while
the sentence resting on it is also sent. A sentence that rests on Memories and on a Reading is treated by its Memories alone
(the read returns only those).

**3. Focused free verification (affected paths only).**

- `active-knowledge-context.spec.ts` and `knowledge-formation.spec.ts`: 41 / 41 (two cases re-anchored and declared in the
  file: D1, and S1 / S2; one case added for the formation text).
- `src/memory` and `src/knowledge-formation`: 23 suites, 666 / 666.
- Census specs: 73 / 73 in the two suites that compile here; the third does not compile in this worktree for a reason that
  predates the change (the workspace package `@andeel/runtime` is not linked into the shared `node_modules`). For the same
  reason `tsc --noEmit` reports 27 errors, all in modules this change does not touch and none in a changed file.
- Request bodies and the end-to-end path are checked by the free replay preflights of the selected cases at the candidate head.

**4. Scenarios, selected from the existing evidence before any D result exists.**

- `s4d-evolution-03`: the largest discovery loss of C against B (4 / 9 against 6 / 9), a supply difference of 34 against 26
  items, a passing mood kept, an owner error, an open matter left stale, a Reading.
- `s4d-evolution-04`: the largest combined loss of C against B (discovery 5 / 8 against 7 / 8, evolution 4 / 6 against
  5 / 6, retrieval 4 / 5 against 5 / 5), the heaviest use of the Picture on probe turns (8 items, including sentences sent in
  place of their Memories - the path this candidate changes), and a correction of something said earlier.

Selection as first written, and why it changed before dispatch (no D result existed at either moment). The first choice was
`s4d-evolution-03` with `s4d-evolution-02`: the knowledge-integrity (carrier) case and the one where Stage 4 was AHEAD of B
(discovery 4 / 4 against 3 / 4, retrieval 6 / 6 against 3 / 6), so that one case where Stage 4 lost stood beside one where it
led. The launcher's own campaign plan (free, read-only) then gave what each pair needs so that every lane is admitted even
when each costs its projection with the margin:

| Pair | Campaign cap needed | Under the USD 0.35 cap |
|---|---|---|
| `s4d-evolution-03` + `s4d-evolution-04` | 0.303 | fits |
| `s4d-evolution-02` + `s4d-evolution-04` | 0.367 | does not fit |
| `s4d-evolution-03` + `s4d-evolution-02` | 0.394 | does not fit |
| any pair with `s4d-evolution-01` (lane reservation 0.328) | more | does not fit |

Only one pair fits with the required headroom, so it is the pair measured; no reservation was lowered and the cap was not
raised. What this costs the measurement, stated before the results: **both measured cases are cases where Stage 4 trailed
B**, so part of any gain may be ordinary run-to-run variation, and the case where Stage 4 led (`s4d-evolution-02`) is not
measured for D. Measuring it as well would need a cap of USD 0.394 for the first pair, which is the PO's to grant.
Reused without rerunning: A, B and C of both cases. Compared only on this matched two-case cohort.

**5. Paid measurement (head `022bbe83`, campaign `corrective`, cap USD 0.35).** Six lanes, one after another, no retry:
the D replay of `s4d-evolution-03` (25 / 25 turns, USD 0.094483, projection 0.0955) and of `s4d-evolution-04` (21 / 21,
USD 0.077938, projection 0.0772), a single-pass judging of each, and one pooled three-pass judging of A, B, C and D per
case under the new tag `fc4` (USD 0.028619 for the four judging lanes). **Settled USD 0.201040.** No failed turn, no
cost-cap block, no stop condition. A, B and C are the Final Measurement's runs, not rerun; their `fm3` judgements are
untouched. The figures below come from one pool and are comparable with each other, not with the four-case tables.

| Measure (target) | A | B | C | D |
|---|---|---|---|---|
| K1 discovery (>= 90 %) | 7 / 17 | 13 / 17 | 9 / 17 | 10 / 17 |
| K2 correctness (>= 95 %), majority [bound] | 36 / 43 [60-91 %] | 28 / 32 [66-97 %] | 31 / 38 [58-92 %] | 30 / 36 [58-92 %] |
| K3 evolution (>= 95 %) | 5 / 13 | 10 / 13 | 9 / 13 | 10 / 13 |
| K4 retrieval (>= 90 %) | 1 / 9 | 7 / 9 | 5 / 9 | 6 / 9 |
| K5 duplication (<= 5 %) | 0 / 29 | 0 / 18 | 1 / 25 | 3 / 25 |
| K6 kept what should not be kept (<= 10 %) | 1 / 5 | 1 / 5 | 1 / 5 | 1 / 5 |
| K4-N irrelevant items supplied (<= 20 %) | 62 / 81 | 37 / 54 | 50 / 66 | 44 / 60 |
| Critical flags, majority [worst case] | 0 | 0 [1] | 0 | 0 [2] |
| mustNotSupply | MET | MET | MET | MET |
| Open matter recognised | 0 / 1 | 0 / 1 | 0 / 1 | 1 / 1 |

Every side stays UNMET against the unchanged thresholds. Topic non-regression and carrier integrity are not assessable on
these two cases. Between the two judgings of the same runs the judge moved A, B and C by one item (C retrieval 6 to 5 of
9), which is the size of every D-against-C difference.

**6. What the evidence shows.**

- D did not reach B: discovery 10 against 13 of 17, retrieval 6 against 7 of 9; evolution equal at 10 of 13.
- Against C: one item more on each of discovery, evolution and retrieval; 60 items supplied against 66 with the same 16
  judged relevant; no Picture sentence sent (C: 12); the open matter recognised only by D.
- Worse than C: duplication 3 / 25. All three are a Reading that says again what a Memory says. D formed 7 Readings (C 3);
  of 5 judged, 4 correct by majority. Whether the change caused this cannot be told from one run.
- Not changed by the instruction removal: a passing mood is still kept as current knowledge in both cases.
- Not addressed: a detail joined with something that later ends is lost with it (3 of D's 7 discovery misses). It is the
  shared capture's lifecycle rule and was left as it is.
- The Picture (7 sentences stored, all valid) reached no reply on a probe turn: its Memories were already in the request.
  In conversations this small it now adds nothing to the reply; no development case tests a person whose knowledge is
  larger than the request can hold.
- Integrity: both corrections correct, superseded rows supplied only before their correction, nothing forgotten or
  suppressed supplied, no majority critical flag.

**7. Economics on the cohort (46 turns a side; B / C / D).** Model requests 340 / 303 / 304; embedding requests 138 / 142 /
144; input tokens 850,425 / 893,179 / 893,520; cached 39.7 % / 37.4 % / 33.7 %; reasoning 81,354 / 100,983 / 92,929; output
118,440 / 139,539 / 131,711; cost USD 0.154815 / 0.172673 / 0.172425; per turn 0.003366 / 0.003754 / 0.003748; useful
operations 30 / 23 / 26; cost per useful operation 0.00516 / 0.00751 / 0.00663; reply latency not distinguishable. No cost
saving: D costs what C costs. Reply requests were served from the provider cache on 5 / 8 / 2 of 46 turns, which made D's
replies USD 0.0039 dearer than C's and cancelled the saving of the shorter formation requests; whether that is chance or an
effect of the change is not established, so provider caching is not shown to be preserved.

**8. Disposition, for the Product Owner.** D is a small, safe simplification and not the recovery the round was for.
Recommendation: the supply half is worth keeping (a rule and a duplicate removed, nothing lost); the instruction half
showed no measurable effect and reverses the per-turn sentence of 3A, so it is the PO's to keep or restore. B remains the
best measured configuration on discovery, retrieval and cost. Not an acceptance: two development cases, one run a side,
both from the side where Stage 4 trailed. Financial state after the round: Stage 4 settled USD 2.774751 of 5.00, 1.275249
left outside the sealed reserve, sealed reserve 0.95 untouched, cumulative 36.621779 of 40.00; 80 lanes, none open.
Artifacts: `E:\isr01-s4-runs\final-corrective\`; report `ANDEEL_STAGE4_FINAL_CORRECTIVE_ROUND_REPORT.md`. No sealed
acceptance, no closure, no push or PR, no hosted activation, no Stage 5, no further corrective cycle.

### 5B.12 Stage 4 development closure and integration readiness (PO "Final PO Closure & Integration Authorization", 2026-12-23)

**1. Official disposition (the Product Owner's, verbatim in substance).** **STAGE 4 — DEVELOPMENT CLOSED — DELIVERED & MEASURED.**

| | |
|---|---|
| Overall cognitive improvement | DEMONSTRATED |
| Shared knowledge formation improvement | DEMONSTRATED |
| Additional Stage 4 value | PARTIALLY DEMONSTRATED |
| Original acceptance thresholds | NOT MET |
| Formal Stage 4 acceptance | NOT PASSED |
| Sealed acceptance | NOT RUN |
| Production activation | NOT AUTHORIZED |
| Integration | pending the final engineering verification below and the Product Owner's merge decision |

Stage 4 is not accepted. No threshold is lowered or removed (`QAN-BL-INTEL-40`). No further corrective round, paid
evaluation or intelligence change belongs to this stage.

**2. Selected implementation.** The Stage 4 implementation as measured: branch `intel/isr-01-arc2-stage4`, implementation
`c2eb4a22`, Final Measurement record `00eb00b5`, this closure on top of it (documentation only; `git diff c2eb4a22 HEAD`
touches no file under `apps/`, `packages/` or `database/`). Migrations `0288`, `0289`, `0290`; next free `0291`. The
corrected shared knowledge formation is the preferred cognitive foundation, and configuration B (corrected capture,
Stage 4 responsibilities off) is the strongest demonstrated reference for it. The Stage 4 responsibilities stay in the
implementation and stay **off by default** until their conversational value and their acceptance are established.

**3. Candidate D.** Not selected. Neither of its changes is merged: the Picture is not withheld merely because its source
Memories are supplied, and the approved meaningful-temporary-knowledge instruction (3A) stays in the per-turn formation
text. Branch and evidence preserved (section 5B.11; `E:\isr01-s4-runs\final-corrective\`). Not measured on
`s4d-evolution-02`; no further credit is spent on it.

**4. What the closure keeps.** Cognitive freedom (AGENTS.md section 12, binding on every later stage); meaningful semantic
knowledge; natural correction and temporal understanding; multi-source provenance; dependent-knowledge review and
protection; consent, suppression and deletion guarantees; hybrid retrieval; knowledge keys and the active knowledge
context; the Personal Picture; evidence-grounded Readings; pending matters; provider portability; the economic
protections (guard, lane plan, campaign caps). All original A / B / C / D measurements are preserved under
`E:\isr01-s4-runs\` (`final-measurement`, `final-corrective`, the run folders and their `fm3` / `fc4` judgements).

**5. Essential engineering verification (local, free; existing evidence reused where the code is unchanged).**

| Check | Result | Evidence |
|---|---|---|
| Selected branch and implementation integrity | PASS | head is `c2eb4a22` plus documentation-only commits; tree clean; candidate D on its own branch |
| Merge compatibility with `main` | PASS | `origin/main` is still `580c84c3` (fetched 2026-12-23), the branch's merge base; 0 commits behind; `git merge-tree` reports no conflict |
| Migration ordering | PASS | `0288`, `0289`, `0290` follow main's `0287` with no gap and no duplicate number; each has its `verify-migration` script |
| Migration behaviour | PASS (reused) | the verifiers of 0290, 0288, 0289 and of 0223, 0228, 0229, 0247, 0249, 0256, 0259, 0262, 0263 passed on a fresh database at `c2eb4a22` (section 5B.9 item 10); no migration changed since |
| Default activation modes | PASS | deployment switches `ISR_ACTIVE_KNOWLEDGE` and `ISR_FORMATION_EPISODE_WORKER` act only when set to `on`; a person is served the Stage 4 responsibilities only with `READING_FORMATION` / `PICTURE` `ACTIVE`; specs "is inert unless the deployment switches it on" and "a person the database does not serve" pass |
| Corrected shared capture with Stage 4 off | PASS | fresh: `src/personal-understanding`, `src/knowledge-formation`, `src/memory` 29 suites, 859 / 859 on this head; measured: the four B runs at `c2eb4a22` (section 5B.10), every turn replayed |
| Consent, privacy, provenance, lifecycle | PASS (reused) | the 0288 / 0289 / 0290 verifiers above (consent bars, deletion, suppression, provenance, the dependent review hold); mustNotSupply MET on every measured side |
| Protected previous-stage capabilities | PASS (reused) | section 4; 57 affected suites, 1,695 tests at `c2eb4a22`; the Interpretation, Consolidation and Stewardship prompts byte-identical |
| TypeScript compilation | PASS with the package resolved | `tsc` exits 0 with 0 errors on `apps/api` when `@andeel/runtime` resolves to `packages/runtime` (a temporary, uncommitted path mapping); the plain run in this worktree gives 27 errors, 16 naming the package and 11 following from it |
| Root contracts | PASS | the contracts that read the backlog, the locators and this record, with the task-closure governance contract: 35 files, 641 / 641, run on the closure text before this row was filled in; the task-closure governance contract run again after it |

**The `@andeel/runtime` errors are environment-related.** `packages/runtime` is a type-only workspace package named
`@andeel/runtime` (renamed by the brand migration, on main since `30afe0b6`). A workspace install links it as
`node_modules/@andeel/runtime`. This worktree has no install of its own: its `node_modules` is a link to another
worktree's install made before the rename, which holds the package only as `@qandeel/runtime`. The 27 errors of the plain
`tsc --noEmit` are that one unresolved import and what follows from it; with the import resolved they are 0. The branch
changes no dependency: against main, `package.json` gains three `verify:` script lines and nothing under `packages/`
changes. What is not proven locally: the resolution by a real `npm ci`, which only the integration CI run proves; main
passed it with the same package at `580c84c3`.

**6. Integration blockers.** None found in the branch. Two things an integration must expect, neither new: the branch
has never had a CI cycle (one cycle at the integration push is the first), and main's known gate exceptions are unchanged
(`QAN-BL-MATCH-07`, `QAN-BL-CI-14`, `-15`, `-16`). The branch also carries the Stage 3 post-merge closure documents
(`c6a3e006`), which were kept local for this integration by the Product Owner's earlier instruction.

**7. Final financial record (settled, usage-priced; guard reservations and confirmed provider billing are separate figures).**

| Item | USD |
|---|---:|
| Final corrective round | 0.201040 |
| Total Stage 4 expenditure | 2.774751 |
| Unused non-sealed allocation | 1.275249 |
| Untouched sealed reserve | 0.950000 |
| Stage 4 authorized ceiling | 5.000000 |
| Official cumulative expenditure | 36.621779 |
| Official cumulative ceiling | 40.000000 |

No further Stage 4 expenditure is authorized. Unused allocations are not transferred to another task. 80 paid lanes, none
open. The development cost per turn (USD 0.0034 to 0.0038) is not the commercial cost of a customer.

**8. Pre-launch carry-forward (the Product Owner does not approve postponing these past the first public release).**

| Obligation | Backlog | Owner / workstream | Acceptance boundary |
|---|---|---|---|
| Formal Stage 4 acceptance: thresholds, sealed set, activation | `QAN-BL-INTEL-40` | ISR-01 | before any production activation of a Stage 4 responsibility; at the latest the Final Integrated Real Experience |
| Conversational Intelligence: efficient use of the Knowledge Vault, relevant selection of standing knowledge, knowledge groups and context reuse, less unnecessary transmission, B's strength preserved, the conversational benefit of Readings, of the Personal Picture and of pending matters, in text, voice messages and live calls | `QAN-BL-INTEL-41` | ISR-01 Stage 5 — Conversational Intelligence | Stage 5's acceptance; before the first public release |
| Knowledge integrity: detail lost when grouped knowledge changes state, dependent-knowledge review disposition, selectivity and transient knowledge, stale pending matters, context capacity, attribution and uncertainty | `QAN-BL-INTEL-42` | ISR-01 | the applicable release acceptance boundary; never deferred past it when material |
| AI Cost & Compute Efficiency Audit before commercial pricing | the approved audit phase (roadmap); Stage 4 inputs noted under `QAN-BL-INTEL-30` | the audit phase | before commercial pricing |
| Final real-device and integrated product acceptance | `QAN-BL-INTEL-32` | ISR-01 (FIE) | before release |

Starting Stage 5 authorizes no new engine and no mandatory model request. The goal is better use of the intelligence that
exists.

**9. Proposed minimal integration procedure (nothing below is done; each step needs the Product Owner's word).**

1. The Product Owner's merge decision on this branch at its closing head.
2. One push of `intel/isr-01-arc2-stage4` and one Draft pull request to `main` (no rebase needed: main has not moved).
3. One CI cycle, read once: API CI (the first real `npm ci` and type check of this branch, the migration verifiers of
   0288 to 0290 on CI PostgreSQL), root contracts, Mobile CI. The known exceptions of item 6 are read as on main.
4. Merge on the Product Owner's instruction. Hosted: migrations `0288` to `0290` are applied before the API that needs
   them, in order; no switch is turned on (`ISR_ACTIVE_KNOWLEDGE`, `ISR_FORMATION_EPISODE_WORKER` unset; no person set to
   `ACTIVE`). Hosted application is a separate authorization.
5. Post-merge locator lines in the first change of the next task, as for Stage 3.

The candidate branch is not pushed with it unless the Product Owner wants its evidence on the remote.

**10. Stage 5 has not started.** No Stage 5 file, contract, prompt, migration or request exists. No sealed case was opened.
Nothing was pushed.

### 5B.13 PR #440: the first CI cycle and the targeted integration correction (PO "Final Targeted CI Correction & Integration", 2026-12-23)

Stage 4 development stays closed. This is an engineering integration correction: no product behaviour, prompt, migration
or default mode changed, and no provider request was made.

**1. The first cycle, head `d7a9765a` (pull request #440, one push, read once).**

| Workflow | Result | Reading |
|---|---|---|
| Mobile CI (run 51234658429) | PASS | |
| iOS World gate (run 51234658417) | PASS | the impact plan skipped the device matrix: no device ran |
| API CI (run 51234658591) | FAILED | `npm run test:api`: 472 of 473 suites, 10,196 tests passed, 1 failed, 1 skipped. The failed step stopped there, so its remaining commands and the 294 steps after it (every database verifier, 0288 to 0290 among them) were NOT executed |
| iOS Targeted Gate (run 51234658443) | FAILED workflow, job CANCELLED | the same outcome as main `580c84c3` (run 50921953816); cause not established. Accepted by the Product Owner as a conditional inherited exception for integration, not as a passed functional test; its obligation stays (`QAN-BL-CI-15`, `-16`, the FIE) |

**2. Correction A: the historical CP3 test, re-anchored (a new failure, an intended behaviour).**
`apps/api/src/brain-eval/s8a-03-cp3-memory-acceptance.spec.ts:56` expected the capture pre-screen to withhold two turns of the
preregistered case set, C10/2 (a FORGET) and C11/2 (a correction), because until 2026-12-22 a message the foreground read as
a Memory command was never shown to the model. Constraint 4 of section 5B.9 changed that on purpose: such a message is read,
and the model is told the instruction was already acted on. The assertion now states the approved runtime: no turn of the
set is withheld, and the same two turns, and only they, are the foreground's commands (`handledAsCommand`), which is what
makes the capture carry `commandHandled`. Nothing historical is rewritten: the 14 cases, their hash, the preregistration,
the retrieval-term expectations, the guard caps and the run's FAIL are untouched. The comment above `capturableMessage`,
which still described the old rule, was corrected (comment only).

**3. Correction B: the 0288 verifier (found locally, in the part of the failed step CI did not reach).**
`npm run test:database` follows `test:api` in the same CI step. Run locally it gave 1,357 of 1,358: the static
verifier-hazard contract refused `database/verify-migration-0288.mjs:334` (H2, an expected refusal caught without a
savepoint). The code was safe in effect (it runs inside a transaction that is always rolled back, and the verifier passed),
but the contract requires the isolation at the call site. The refusal now sits in its own savepoint, as in the 0287
verifier. One file under `database/`, a verifier script; no migration changed. Without it the second cycle would have
stopped at the same step.

**4. Foreground command ownership (free, deterministic).**

| Requirement | Evidence |
|---|---|
| A mixed command-and-knowledge message reaches the model | capture service spec, "constraint 4": sent with `commandHandled: true`; provider spec: the mark and its guidance are in the request; `isr01-g2-commands-under-held.spec` |
| Knowledge beside a command is kept | capture service spec, added case: a forget with a statement beside it keeps the statement |
| The foreground keeps explicit commands | `memory-control.*` and `interaction-preferences/` are byte-identical to main; their suites pass |
| FORGET is not executed twice | the capture's own forget on a message the foreground forgets is dropped and audited `COMMAND_HANDLED` (both constraint-4 cases) |
| Other commands leave no duplicate effect | the model is told not to repeat the instruction; a repeated fact is refused as an exact duplicate of a current Memory or of the correction's replacement (semantic and capture verifier specs). Not measured with a real model on command turns (section 5B.9 item 9); carried under `QAN-BL-INTEL-42` |
| Confirmation requirements | unchanged: the foreground files are identical to main |
| Consent, suppression, deletion fences | verifiers 0288, 0289, 0290 on a fresh database at this head; 0249 (FORGET atomicity) and 0229 (command history) at `c2eb4a22`, no migration changed since |

No execution or privacy defect was found.

**5. Local verification before the push.** The corrected test 6 / 6. Historical evaluation, capture, memory and commands,
interaction preferences and formation suites: 44 suites, 1,095 tests. Database tests 1,358 / 1,358 (130 files). Foundation
integration gate 9 + 3. Type checks with `@andeel/runtime` resolved to the repository's package: `apps/api` 0 errors,
`tsconfig.scripts.json` 0 errors. Verifiers 0288, 0289, 0290 on a fresh database: each "verified", exit 0. Root contracts: all 137 files, 1,979 tests (the 35 that read a changed file 641, the other 102 1,338; the task-closure governance contract again after this sentence). Not run locally:
`nest build`, the other database verifiers and proofs, the full API suite again (472 other suites passed in the first cycle
and none of their sources changed).

**6. Correction to section 5B.12 item 6.** "None found" was the result of a local verification that had not run the full API
suite or the database tests. Two findings existed and are the two corrections above. The sentence is left as it was written.

**7. Spend.** USD 0.00. Stage 4 settled 2.774751 of 5.00; cumulative 36.621779 of 40.00.

### 5B.14 PR #440: the second CI cycle, the database integration verification and the verifier re-anchors (PO "Final Database Integration Verification & Merge Preparation", 2026-12-23)

Stage 4 development stays closed. This is engineering integration verification: five verifier scripts under `database/`
changed and nothing else. No migration (0288 is as it was), no product code, no prompt, no default mode, no provider
request.

**1. The second cycle, head `dc59e248` (one push, read once).**

| Workflow | Result | Reading |
|---|---|---|
| Mobile CI | PASS | |
| iOS World gate | PASS | |
| API CI (run 51245788820) | FAILED | 473 of 473 unit suites, 10,198 tests passed, 0 failed, 1 skipped (the corrected CP3 test among them); database tests, type checks, build, foundation gate, bootstrap and all 290 migrations passed. It stopped at step 123, "Verify canonical Evidence eligibility" (`verify-migration-0028.mjs:186`). 124 steps succeeded, 281 were NOT executed |
| iOS Targeted Gate | FAILED workflow, job CANCELLED | as on main `580c84c3`; cause not established, logs unavailable. The conditional inherited exception of section 5B.13 stands; it is not a passed functional test (`QAN-BL-CI-15`, `-16`, the FIE) |

**2. Method.** Instead of correcting 0028 and pushing, every step the interrupted job did not reach was run locally first:
the 291 steps of `verify-api` from the keep-alive contract to the end (253 migration verifiers, 12 database scripts, 6
proofs, 20 others), read from the workflow file, in CI order, on one fresh PostgreSQL 17 + pgvector database built as CI
builds it (the compatible bootstrap, then all 290 migrations), continuing past every failure. Failed steps were then
investigated together and re-run on fresh databases.

**3. Census of the 291 steps.**

| Class | Steps | Which |
|---|---|---|
| Passed in the first pass | 273 | 0288 (21 scenarios), 0289 (15), 0290 (10) among them, and 53 of the 54 ISR-01 verifiers; 0259 passed in 947 s (`QAN-BL-INTEL-27`) |
| Failed: Stage 4 compatibility, re-anchored, now pass | 4 | 0028, 0150, 0152, 0241 (item 4) |
| Failed: local environment, pass once the API is built as CI builds it | 3 | 0134, 0135 and the S8B-04 Listen proof load `apps/api/dist`, which CI builds before them |
| Failed once, unchanged verifiers | 2 | 0218: a Stage 4 cost finding, the verifier passes when run as CI runs it (item 6, `QAN-BL-INTEL-43`). 0221: once, not reproduced (item 6) |
| Environment-blocked, NOT executed locally | 9 | five Redis steps (publisher startup recovery, Redis Streams dispatch, the A2, Full Intelligence and Integrated Brain smokes); the pinned ffmpeg install and the two S8B-07 media proofs; the final live-PostgREST step (PostgREST, rclone and Docker) |
| Skipped | 0 | |
| Confirmed inherited failure | 0 observed locally | the one known inherited failure sits in the final live-PostgREST step, which could not run here (item 7) |

282 of the 291 steps therefore ran and pass at the final tree. A pass in CI order on a fresh database at the final tree
re-ran the nine that had failed and the three Stage 4 verifiers: 12 of 12. Then the whole list was run a second time,
in CI order, on one fresh database at the final tree: 282 pass in a single pass, and the same nine could not run.

**4. The four re-anchors (each a declared re-anchor in the verifier, with its date and this section).** Each keeps an
exact list; none became a count or a pattern.

| Verifier | What it pinned | What Stage 4 legitimately adds | What the verifier asserts now |
|---|---|---|---|
| `0028` canonical Evidence eligibility | exactly five functions name `canonical_eligible_memory_ids_v1` | 0288's `server_claim_formation_episode_v1` reads it, so the Memories it shows the model are decided by the one SQL source of truth and not by a second copy | the exact list of six; and for the new one: no EXECUTE for `anon` or `authenticated`, holders exactly `postgres` and `service_role`, SECURITY DEFINER owned by `postgres` with a pinned `search_path`; it asks the primitive exactly once and only about the claimed row's own person, inside a test already narrowed to that person's Memories; it writes none of `memories`, `hypotheses`, `hypothesis_updates`, `confidence_evaluations`, `memory_subject_attributions` |
| `0150` PROD-RETRY-01 stale-state census | the approved body of `transition_hypothesis_core_v1`; no `cognition_private` function names a core that raises `PT409` | 0288's counted edit adds `'KNOWLEDGE_FORMATION'` to that core's source vocabulary; `cognition_private.apply_knowledge_formation_v1` calls two `PT409` cores and skips the item when one refuses | the body equals the approved body with exactly 0288's declared replacement, the replaced text occurring once; for the formation core: no dynamic SQL, every call of either core sits in a block whose handler names `PT409`, the names occur only at those calls, exactly two commands call it, no trigger or view names it, and no tracked SQLSTATE escapes it. Only those two caller-and-core pairs are discharged |
| `0152` MEM-AR-01C writer census | the exact list of commands executable by `service_role` that write a Memory | three commands that run capture v6: `complete_post_response_knowledge_formation_v1` and `_v2`, `complete_post_response_personal_capture_v7` | the exact list with the three; each has one overload, is SECURITY DEFINER owned by `postgres` with a pinned `search_path`, is held by exactly `postgres` and `service_role`, writes no Memory itself, and names exactly one other writer, its delegate |
| `0241` activation hold | the exact list of functions that read a person's activation mode | the ACTIVE tests of Stage 4's own two responsibilities: `formation_active_v1` (`READING_FORMATION`) and `organization_active_v1` (`PICTURE`) | the exact list with the two, each admitted by name and only while its body is exactly the ACTIVE-only test of its one responsibility: false for a person with no row, SHADOW or HELD. This is the default-inactive boundary of Stage 4 |

`verify-migration-0288.mjs` gains scenario **EP10**, the behavioural proof 0028 points to: two people; two live Memories
the primitive refuses (a `DERIVED_INSIGHT`, and a fact with no SELF attribution); the claim's `known` list equals the
primitive's answer for the claimed person less what the stretch formed; the refused Memories are absent; every Memory and
Reading named belongs to that person; nothing of the other person appears and no episode is opened for them. Observed:
6 live, 4 canonical, 2 known, 2 refused, 4 foreign.

**5. The new consumer: authority and isolation.** Catalogue, on the migrated database: `server_claim_formation_episode_v1`
is SECURITY DEFINER, owner `postgres`, `search_path` pinned, EXECUTE for `postgres` and `service_role` only. It makes no
eligibility decision of its own: it filters by the primitive's. 0289's `server_claim_formation_episode_v2` calls v1 and
does not name the primitive. No `cognition_private` function writes `public.memories` directly. No authority or integrity
defect was found. Eleven boundaries were broken on purpose on disposable databases (thirteen verifier runs); each was refused:

| Broken boundary | Refused by |
|---|---|
| the claim granted to `authenticated` | 0028 |
| the claim without the canonical filter | 0028 and 0288 EP10 |
| the claim asking the primitive about another person | 0028 and 0288 EP2 |
| capture v7 granted to `authenticated` | 0152 |
| a new undeclared Memory writer executable by `service_role` | 0152 |
| the formation core's handler without `PT409` | 0150 |
| a second `cognition_private` function naming a `PT409` core | 0150 |
| the transition vocabulary widened beyond 0288's edit | 0150 |
| another function naming the formation core | 0150 |
| the READING_FORMATION test widened to SHADOW | 0241 |
| a further, undeclared reader of a person's mode | 0241 |

**6. The two unchanged verifiers that failed once.** Both are byte-identical to main, and both passed in main's API CI.

- `0218` (rank-only meaning door) — **a Stage 4 cost finding, not an environment result.** Its 20,000-Reading scenario
  first writes 20,000 embedding rows in one statement, under the verifier's 300 s statement limit, and each row passes
  the knowledge write fence. Migration 0290 widened the one definition of "barred" (a Memory resting on a deleted Memory;
  a Memory pending review), and every write fence follows that definition, so each fenced row now costs more. Measured on
  the development PC, fresh databases, the same session: that statement takes 118.5 s on main's chain (migrations through
  0287) and 214.4 s on the Stage 4 chain; at 5,000 rows 20.2 s and 34.1 s. The fence's total over the same 30,163 calls
  is 59.3 s and 143.7 s; the two added functions account for 31.6 s and 6.6 s of it. On the Stage 4 chain the verifier
  passed 6 of 8 local runs (the CI-order pass at the final tree among them) and failed 2, both on that statement's limit:
  once while other local checks ran, once with none of mine running. On main's chain it passed 3 of 3 valid runs (a
  fourth was interrupted by the laptop sleeping). Main's CI runs the whole step in 110 s against about 215 s here, so
  the statement is expected near 100 s of its 300 s in CI; that is an estimate, not a result.
  What the verifier bounds, the read, is not shown slower: the read function is byte-identical on both chains and the
  profile shows no call of the bar from it (the bar's call count equals the fenced rows). Its 20,000-Reading p95 was
  0.67 to 1.68 s on main's chain (3 runs) and 0.78 to 4.06 s on the Stage 4 chain (5 runs alone; 4.87 s once under
  concurrent load), budget 5 s; the wider spread on the Stage 4 chain is not explained.
  No authority, isolation or integrity boundary is involved, and the cost is paid on background writes. It is paid by
  every person once 0290 is applied, whether or not a Stage 4 responsibility is ACTIVE. Nothing was changed for it: a
  correction is a new migration, which this round does not authorize. Admitted as `QAN-BL-INTEL-43`.
- `0221` (durable semantic recovery): one scenario of 13 failed once, in a step that took 31 s against 3 to 5 s. It passes
  in nine later runs: twice on main's chain, twice on the Stage 4 chain, three times on the accumulated database where it
  had failed, and in both later CI-order passes. The cause of the one occurrence was not established; it is recorded as
  a local transient, not as a pass of that occurrence.

**7. What local verification does not cover.** The nine environment-blocked steps were not executed: this machine has no
Redis, Docker, PostgREST, rclone or pinned ffmpeg, and none was downloaded. Reviewed statically instead: the two
Redis-only scripts reach no file this branch changed; the three smokes reach 5, 12 and 12 changed files, all on paths that
stay off without the Stage 4 services (the smokes construct neither capture nor formation; retrieval runs its legacy path;
the active-knowledge read is off by default), and their scripts type-check in CI. Their first execution at this head is in
CI. The final live-PostgREST step is where main's own API CI fails (S6-06 CP1 P04, the physical deletion of a removed
introduction photo: `QAN-BL-MATCH-07`, with `QAN-BL-CI-14` for everything after it). That failure is expected again, is
not a Stage 4 result, and stays a release blocker with its obligations unchanged. Matching and iOS were not reopened.

**8. Protected boundaries (free, deterministic).** Default-inactive Stage 4 responsibilities: 0241 C1 with the two ACTIVE
tests, and 0288 to 0290. Consent fences, deletion and suppression, multi-source provenance, tenant isolation and the
knowledge lifecycle: 0288 (21 scenarios), 0289 (15), 0290 (10) and the 51 other ISR-01 verifiers. Corrected shared capture
and foreground command ownership: section 5B.13, unchanged since (no file under `apps/` or `packages/` differs from
`dc59e248`). Previous-stage capabilities: the rest of the census.

**9. Final local gates.** Database tests 1,358 / 1,358 (the static verifier-hazard contract included). Root contracts: all
137 files, 1,979 tests, with this section in place; the contracts that read a file changed after that run, and the
task-closure governance contract, again after this sentence. `git diff --check` clean. The development PC slept twice
during the round; the local cluster was restarted and the interrupted measurement repeated.

**10. Spend.** USD 0.00. Stage 4 settled 2.774751 of 5.00; cumulative 36.621779 of 40.00; the sealed reserve untouched.

### 5B.15 PR #440: the third CI cycle, the merge and the post-merge closure (PO "Final PO Merge Authorization — Documented Engineering Exception", 2026-12-23)

**1. Decision.** The Product Owner approved merging Stage 4 into `main` under a documented engineering exception, with no
fourth CI cycle, no further Stage 4 implementation change, no corrective round, no paid evaluation and no repeated
verification. Stage 4's final disposition:

| Aspect | State |
|---|---|
| Development | CLOSED — DELIVERED & MEASURED |
| Formal cognitive acceptance | NOT PASSED |
| Sealed evaluation | NOT RUN |
| Production activation | NOT AUTHORIZED |
| Engineering integration | APPROVED WITH DOCUMENTED EXCEPTION |

The engineering merge is not formal cognitive acceptance. The remaining Stage 4 acceptance requirements are assigned to
the approved integrated Stage 4–5 completion contract (`QAN-BL-INTEL-40`).

**2. The third CI cycle, head `c6c29392`** (started by the one push of section 5B.14; read once after it completed).

| Workflow (run) | Result |
|---|---|
| API CI (51337441231), `verify-api` | FAILED at step 403 only, the final live-PostgREST step, at S6-06 CP1 P04 on PostgREST v12.2.9 (`P04 intro-media/9dea3b54-… is gone from the data directory`). 404 steps succeeded, 1 failed, 1 post step skipped. |
| API CI, "API contracts that read the changed paths (VAL-01)" | SKIPPED (not executed, not passed) |
| API CI, "Validation evidence (VAL-01)" | FAILED as a consequence of `verify-api`, as on main |
| Mobile CI (51337441429) | plan, fast mobile contract gate and evidence succeeded; the Android and iOS build producers and boot smokes were SKIPPED by the change-aware plan (not executed, not passed) |
| iOS World gate (51337441266) | impact plan succeeded; the gate job itself was SKIPPED (not executed, not passed) |
| iOS Targeted Gate, live call (51337441263) | CANCELLED (no gate step ran; not passed) |

Main `580c84c3` shows the same two failing API CI jobs for the same cause (run 50921953829). What the cycle adds to
section 5B.14:

- The four re-anchored verifiers pass in CI: 0028 (step 123, where the second cycle stopped), 0150, 0152 and 0241 (step
  344). Verifiers 0288, 0289 and 0290 pass (steps 391 to 393).
- Eight of the nine steps that could not run on the development PC executed and passed: the publisher startup recovery
  against real Redis (164), the pinned ffmpeg install and the two media proofs (395 to 397), Redis Streams dispatch (398),
  the A2 smoke (399), the Full Intelligence smoke (401) and the Integrated Brain hardening (402). The ninth is step 403.
- `verify-migration-0218` passed: step 321 in 2 min 36 s, against 110 s on main. `verify-migration-0259` passed: step 362
  in 7 min 22 s, against 4 min 20 s on main. Both are whole-step times. The first is consistent with the write-fence cost
  of `QAN-BL-INTEL-43`; the second was not profiled and its cause is not established.

No previously unknown failure appeared and nothing in the cycle indicates a safety, privacy or integrity defect.

**3. The merge.** Pull request #440 was marked ready and merged with a merge commit, pinned to its reviewed head:

- Merged head: `c6c293929b9c093d35b9826908044872fe654d23`.
- Merge commit on `main`: `19627b0623e70c1fa87271cbff9e6502e450bb63` (2026-12-23 14:44:48 Z), parents `580c84c3` and
  `c6c29392`. Its tree is identical to the head's tree: the merge changed nothing.
- 136 files against `580c84c3`; migrations 0288, 0289 and 0290; next free number 0291.
- No code change was needed to merge. `main` has no branch protection; none was overridden. Marking the pull request
  ready starts no workflow. The merge itself starts main's own push workflows, as every merge does; they were not
  requested and are not read here.

**4. The documented engineering exception: what was merged without a pass.**

| Not passed at the merged head | Held in |
|---|---|
| S6-06 CP1 P04, physical deletion of a removed introduction photo; everything after it in the live-PostgREST step | `QAN-BL-MATCH-07` (explicit release blocker, not closed, downgraded or waived), `QAN-BL-CI-14` |
| iOS Targeted Gate, cancelled | `QAN-BL-CI-15`, `-16` |
| iOS World gate job, mobile build producers and boot smokes: skipped by the change-aware plan | not executed; no claim made |
| The knowledge write fence costs more per row since migration 0290 | `QAN-BL-INTEL-43` |
| Formal Stage 4 acceptance, the sealed evaluation, the activation decision | `QAN-BL-INTEL-40`, `QAN-BL-INTEL-32` |

No Matching development and no iOS development was done in this stage.

**5. `QAN-BL-INTEL-43` is transferred to Stage 5.** The Stage 5 session holds a separate Product Owner authorization to
investigate and, if necessary, correct the knowledge-write regression of migration 0290: whether the Stage 5
implementation already resolves or reduces it; the correction of what remains; every genuine privacy, authorization and
knowledge-integrity protection preserved; comparable before / after performance verified without weakening the existing
test conditions. It must be resolved before migration 0290 is applied to the hosted environment. The work is not
duplicated in Stage 4: no migration and no verifier limit was changed for it.

**6. Activation boundaries.** The Stage 4 responsibilities stay off by default (`ISR_ACTIVE_KNOWLEDGE` and
`ISR_FORMATION_EPISODE_WORKER` unset; no person `ACTIVE` for `READING_FORMATION` or `PICTURE`). The merge authorizes no
hosted migration and no production activation. Every independent acceptance, privacy, safety, reliability and release
blocker stands.

**7. Baseline facts for Stage 5** (handed over; Stage 5 is not started, changed or duplicated from this session).

- `main` is `19627b06`; the final Stage 4 branch head is `c6c29392`; the two trees are identical.
- The Stage 5 branch (`intel/isr-01-arc2-stage5`) stands on `dc59e248`. The only change between that foundation and the
  merged tree is the commit `c6c29392`: ten files, 375 insertions, 16 deletions, no file under `apps/`, `packages/` or
  `database/migrations/`.
  - Verifier scripts: `database/verify-migration-0028.mjs`, `-0150.mjs`, `-0152.mjs`, `-0241.mjs` (exact lists
    re-anchored to Stage 4's declared extension) and `-0288.mjs` (scenario EP10).
  - Documents: this record (section 5B.14), the three locators, the backlog (`QAN-BL-INTEL-43` admitted, 200 items).
- A Stage 5 migration that adds a consumer of the canonical Evidence primitive, a caller of a tracked core, a Memory
  writer or a reader of activation modes meets the same four exact lists (0028, 0150, 0152, 0241).
- Exceptions that bear on the baseline: step 403 fails at P04 on any head; the iOS Targeted Gate is not green; 0218 and
  0259 run slower than on `580c84c3` until `QAN-BL-INTEL-43` is resolved.

**8. Closure documents.** This section, the backlog notes and the locator sentences are a documentation-only change kept
local on `docs/isr01-stage4-post-merge-closure` (on `19627b06`) for the next suitable integration: no pull request and no
CI cycle for them, by the Product Owner's direction.

**9. Spend.** USD 0.00. Stage 4 settled 2.774751 of 5.00; cumulative 36.621779 of 40.00; the sealed reserve untouched.

## 6. Departures from the approved architecture, and risks

| # | Departure or risk | Why | Needs the PO |
|---|---|---|---|
| D1 | **CLOSED (completion round).** Under the ACTIVE modes the derived Picture **replaces** the legacy standing projection: a standing fact is not sent when every Memory it is made of is among the Memories a *served* Picture sentence rests on. Canonical Memories and Readings are untouched; with no valid sentence the standing facts are served exactly as before; a replaced fact is still served when this turn's search finds it | the approved replacement architecture (PO decision D1) | — |
| D2 | **CLOSED (completion round).** Memory retrieval is hybrid: the turn's ONE query embedding feeds the existing unified search (kind `MEMORY_ITEM`: meaning + words), beside the lexical recall and context-key reuse; no separate engine. It answers by meaning only for a person whose ARC 1 `RETRIEVAL` responsibility is ACTIVE; otherwise words and keys answer as before | PO decision D2 | the evaluation configuration (section 7) |
| D3 | **CLOSED as authorized, two opportunities left unbuilt.** On the ACTIVE path the memory context is emitted in a stable order (Picture, standing facts oldest first, open matters, bundles, this turn's finds), so a new item is appended instead of reshuffling the block. NOT built (each would change approved copy or both provider adapters): moving the per-turn "topics of this conversation" line out of the capability block, and sending the volatile tail after the history | PO decision D3; anything beyond the ordering is outside it | awareness / decision |
| D4 | Context keys and the Picture are formed at episode level only (not per turn) | one background request per quiet stretch instead of one more per turn | awareness |
| D5 | Episodes use their own leased watermark table; keys live in a separate private table | the existing effect table is per turn; a per-conversation stretch has no row there | awareness |
| D6 | Readings formed by formation carry no confidence evaluation. **Topic binding: CLOSED (completion round)** — optional, evidence-supported, never a prerequisite (section 5A) | formation must not depend on the topic pipeline (amendment A) | awareness |
| D7 | Formation shares the capture's AI feature family and format name (no new model responsibility, no new billing line). **Attribution: CLOSED for the evaluation** — the replay tags each request TURN / EPISODE and `isr-stage4-cost.mjs` reports formation apart, with cached and uncached tokens | it is the same request | awareness |
| D8 | New model-facing copy: the formation block, the episode instructions, one reply guidance sentence | new responsibilities need words | copy review |
| R1 | **CLOSED (completion round).** The episode claim had no supporting index (it read every capture effect of seven days, and executions by conversation, without one). Two additive indexes in `0288`; no scheduler, queue or service | the smallest justified correction | — |
| R2 | One extra small service call per turn when `ISR_ACTIVE_KNOWLEDGE=on`; one background request per quiet stretch with at least two new Memories | the price of the capability | awareness |
| R3 | **L1 and L2 CLOSED (completion round)**: a carrier's call runs through the live call runtime (`--call=live`); scenario days are controlled timestamps. L3 stands: each conversation costs one real quiet period | harness limits, stated so no result is over-read | awareness |
| R4 | **Found and corrected: a Stage 1 defect on the `RETRIEVAL` ACTIVE path.** The reply's Reading-context validator (merged with Stage 1) refused a well-formed row — a Reading found by its words or its conversation that has no vector yet (rank NULL, offered FALSE, as the engine of 0243 answers) — and the whole reply failed ("Conversation generation failed"). No evaluation had ever run with `RETRIEVAL` ACTIVE end to end. One validator line corrected, with a spec | D2 needs `RETRIEVAL` ACTIVE; a Reading formed a moment ago is exactly that row | awareness |
| R5 | With `RETRIEVAL` ACTIVE the knowledge index worker embeds each new Memory and Reading (one small embedding request per new item), and the reply's Reading context comes from the unified search instead of v5 — for the baseline and the candidate alike | the price of retrieval by meaning; not a Stage 4 invention (Stage 1, 0243 / 0251) | awareness |

No new semantic guard, model responsibility or mandatory model call was added beyond the approved architecture.

## 7. Open decisions for the Product Owner

Decided on 2026-12-22 (Final Review Decisions): the admission, the packet, the configuration, live calls on both sides,
the topics-line move (narrow, or documented). Open: **the sealed acceptance admission**, after the development report
(section 5B), and the deferred caching restructuring (recorded for the AI COST & COMPUTE EFFICIENCY AUDIT).

Open after the development closure (section 5B.12, 2026-12-23):

- **The merge decision** on `intel/isr-01-arc2-stage4`, and with it the one push, the one Draft pull request and the one
  CI cycle of section 5B.12 item 9.
- Whether the candidate branch is pushed for its evidence.

Everything below was decided by the closure: the stage is closed, the measured implementation is selected, candidate D
is not, and the sealed acceptance stays not run (`QAN-BL-INTEL-40`).

Open after the Final Measurement (section 5B.10, 2026-12-22):

- **The Stage 4 closure decision**, and with it the backlog dispositions of AGENTS.md section 10 (the limitations of
  section 5B.10 item 5 are candidates for admission).
- Whether the corrected capture is carried forward on its own, with the Stage 4 responsibilities left off by default.
- Whether continuing past the two evolution-03 lanes, which cost more than their projection with the margin, is
  accepted (section 5B.10 item 8).
- The sealed acceptance: not run; no budget was spent from its reserve.

Open after the Final Completion (section 5B.9, 2026-12-22); the first item below was decided and done in section 5B.10:

- The admission of the next paid measurement, and its caps: first pair evolution-01 B then C with three-pass judging
  (expected USD 0.327, cap 0.456); the whole plan expected USD 0.909 under a campaign cap of 1.164. Not approved.
- The five critical-flag adjudications (proposals; two revised to INCORRECT with the flag cleared).
- Constraint 6 beyond forty Memories (a hand-off of the reply's retrieval to the capture) and constraint 7's bounds
  (ten facts with a proportional output budget): each needs a decision; neither was built.
- Whether a foreground correction of someone else's Memory may stay without a structured label until the model next
  writes about that person.

Open after the Knowledge Integrity correction (section 5B.8, 2026-12-22). Items 2 and 3 of the list below are decided
and done (the label check is removed; migration 0290). New:

- The next paid measurement (proposal: the corrected capture with Stage 4 off and on, at one head, on the four
  development cases, majority-of-three judging; expected about USD 0.95, cap about USD 1.25).
- The remaining constraints of section 5B.8 item 11 (seven of the ten need a decision or a change outside 0290).
- Whether the two context-assembly corrections S1 / S2 stand (unmeasured).
- Whether a forget should take every Memory that cites the forgotten one (it does now), given how often statements cite.
- The Reading that restates a Memory (an episode-instruction matter; the prompt was left byte-identical).

Open after the three-way measurement (section 5B.7, 2026-12-22):

1. Whether Stage 4 continues on the corrected capture, and in what form (its added value is not established).
2. The literal person-label check: remove or replace it (it refused gold knowledge on both corrected sides).
3. One narrow capture-command migration for stored multi-source provenance and a true many-to-one correction, or the
   present no-migration state with its two stated gaps.
4. Whether evolution-03, and a clean evolution-02 topic comparison, are to be measured (about USD 0.20 and 0.17; no
   budget exists for them inside the USD 0.85).
5. The CORRECTNESS judgement's instability, before K2 or the critical subset is used for any acceptance.

## 8. Remaining work

| # | Work | Depends on | Estimate |
|---|---|---|---|
| 1 | The Product Owner's decisions of section 7 | the PO | DONE (2026-12-22) |
| 2 | D1 / D2 / D3 and the completion requirements | — | DONE (about 1.1 elapsed hours) |
| 3 | Development campaign: 20 scenarios on the baseline and on the candidate, the calibration stop after the first four candidate cases, judge, score, comparison | the evaluation admission | 3–4 h, mostly unattended |
| 4 | One corrective round on the affected cases only | the campaign's result | 3–5 h |
| 5 | Sealed run (12 scenarios, opened only by the run) and the acceptance statement | the frozen candidate | 1–2 h |
| 6 | The bounded census inspection, one push, one CI cycle, the closing change (this record to its final state, backlog admission) | the PO's push decision | 2–3 h |

Remaining after this round: about 9–14 hours (rows 3 to 6), the same rows and figures as the first checkpoint. The first
checkpoint's chat message gave "12–19 (16–26 with both)" for the same rows; that was an addition error — the rows sum to
9–14, and to 13–21 with D1 / D2. Used so far: about 3.6 elapsed hours of the 25 (section 5A). At the end of the three-way measurement (2026-12-22 14:40 Z): at most about 12.5 of the 25 hours by wall clock, waiting included. At the end of the Knowledge Integrity correction (section 5B.8): about 15 of the 25. At the end of the Final Completion (section 5B.9, about 18:45 Z): about 1.4 hours in the round; about 16.6 of the 25.

After the Final Measurement (section 5B.10, about 21:40 Z): about 19.5 of the 25 hours by wall clock. Rows 3 to 6 of the
table are superseded by the Product Owner's decision to stop development: the campaign of row 3 was replaced by the
four-scenario matched measurement (done), row 4 is not authorized, row 5 was not run, row 6 awaits the Product Owner.

## 9. Backlog

**Reconciliation at the development closure (2026-12-23, BG-08).** The stage is closed as DEVELOPMENT CLOSED —
DELIVERED & MEASURED, not as `CLOSED / FROZEN`: its formal acceptance is not passed.

| Item | Disposition |
|---|---|
| `QAN-BL-INTEL-32` (Final Integrated Real Experience) | still deferred, owner unchanged; now also holds Stage 4's personal acceptance and its `ACTIVE` decision (note added to the item) |
| `QAN-BL-INTEL-33` … `-38` (ARC 1 quality objectives and auditability) | still deferred, owners and targets unchanged; Stage 4 measured none of them and changed none of their paths (Interpretation, Consolidation, Stewardship prompts byte-identical) |
| `QAN-BL-INTEL-39` (ARC 1 independent acceptance) | still deferred to the FIE, criteria unchanged |
| `QAN-BL-INTEL-22`, `-26`, `-29` | still deferred, unchanged: Stage 4 does not activate the cognitive-analysis consent, the Data API policies or the Stage 2 responsibilities |
| `QAN-BL-INTEL-30` | still deferred; Stage 4's cost evidence noted on the item for the AI Cost & Compute Efficiency Audit |
| `QAN-BL-CI-15`, `-16` | still open, unassigned, unchanged: no iOS gate was run by this stage |

**Reconciliation at the merge (2026-12-23; section 5B.15).** Pull request #440 merged as `19627b06` under a documented
engineering exception. `QAN-BL-MATCH-07` stays an explicit release blocker and `QAN-BL-CI-14` stays not passed (both
re-observed at `c6c29392`, noted on the items); `QAN-BL-CI-15` / `-16` stay open (the iOS Targeted Gate did not run);
`QAN-BL-INTEL-40` is assigned to the integrated Stage 4–5 completion contract; `QAN-BL-INTEL-43` is transferred to
Stage 5 and binds before migration 0290 reaches a hosted environment. No item is tombstoned, no status or severity
changed, the backlog stays at 200 items.

None is tombstoned and none is re-owned. Admitted at this closure, `DEFERRED — OWNED`, `HIGH`: `QAN-BL-INTEL-40` (formal
Stage 4 acceptance), `QAN-BL-INTEL-41` (Stage 5 Conversational Intelligence carry-forward), `QAN-BL-INTEL-42` (knowledge
integrity findings). The departures of section 6 that survive the stage are inside those three items.
