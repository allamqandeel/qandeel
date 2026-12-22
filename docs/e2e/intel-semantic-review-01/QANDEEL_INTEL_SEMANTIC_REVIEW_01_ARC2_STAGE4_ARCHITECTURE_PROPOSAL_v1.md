# ANDEEL — STAGE 4 ARCHITECTURE, SCOPE & EXECUTION PROPOSAL v1

**Task:** ISR-01 — ARC 2 / Stage 4 — Step 1 (Architecture Review, Targets & Scope Lock)
**Date:** 2026-12-21 · **Status:** PROPOSAL — STOPPED FOR PO REVIEW. Nothing is implemented.
**Reference read:** detached read-only worktree `E:\isr01-s4ref` at `d37760352d45a1fab54d708a9e84f64e06f0087b` (PR #439 head). To be reconciled against the merged baseline before Step 2.
**This step:** read-only. USD 0.00. No code, prompt, schema, flag, push, PR, CI or paid call. The Stage 3 worktree, branches, databases, evaluation artifacts and holdouts were not touched.

Markers: **[V]** verified in code at the reference head (path under `apps/api/src`, or migration number) · **[A]** assumption · **[NV]** not verified inside the timebox.

---

## 0. The proposal in one paragraph

ANDEEL already has one store of personal knowledge (Memories with truth maintenance, Readings, the Understanding ledger), one consent/erasure fence and one background pipeline with four tempos. What it lacks is not a component. It lacks **(1)** a single place where Luna decides what personal knowledge an episode produced and how it changes what is already known — today that decision is split between a regex writer, a single-turn capture call and a Reading gate that almost never opens; **(2)** meaning-based, grouped retrieval of that knowledge; and **(3)** reuse of retrieved knowledge across the turns of a session. The proposal is therefore: **one knowledge-formation call at the existing consolidation tempo, writing through the existing writers; Memory joined to the existing unified retrieval; and one small session-level active context with a cache-friendly prompt order.** No new store, no new service, no new model role, no call before the reply. Two migrations. Everything gated by the existing per-account activation mode, so hosted behaviour stays `LEGACY` and Stages 1–3 prompts stay byte-identical.

---

## 1. Existing architecture and capabilities that can be reused

| Capability | What exists today | Reuse |
|---|---|---|
| Canonical personal facts | `public.memories` (type, content, source, confidence, importance, status, version, `supersedes_memory_id`) (0004/0183); subject SELF/OTHER with provenance `memory_subject_attributions` (0152); person labels `memory_person_labels` (0173); retrieval profile with `temporal` CURRENT / PAST / PLANNED / TEMPORARY, `last_stated_at`, `restated_count`, `ended_at` (0171/0172) **[V]** | **This is the Vault.** No new store |
| Truth maintenance | Supersede on correction (0152); equivalence key + lock + disposition (0152); compound coverage (0228/0229); same-slot conflict → UNSETTLED (0171); `PENDING_CONFIRMATION` status **[V]** | Unchanged; all new writes go through it |
| Atomic knowledge commit | `complete_post_response_personal_capture_v6` (0249) already accepts *items, index terms, reaffirmed, ended, forget, corrections, confirmed* in one transaction **[V]** | The write contract for formation and evolution already exists |
| Explicit commands | `memory-control.service.ts` INSPECT / REMEMBER / CORRECT / FORGET / DISABLE, spoken-confirmation rules, `server_finalize_memory_control_turn_v2` (0249) **[V]** | Unchanged, stays deterministic (WP4.1) |
| Readings | `hypotheses` with evidence-id arrays, lifecycle graph and `transition_hypothesis_v2`, qualitative states CLEAR / TAKING_SHAPE / MIXED / NEEDS_MORE, contest → UNDER_REVIEW (0127), embeddings (0214), topic bindings (0072) **[V]** | Store, states and transition function reused |
| Understanding ledger | `evidence_items` / `evidence_statements` / `understanding_revisions` incl. kind `READING_VERSION`; current and as-of readers (0242/0253); evidence responsibilities already list `READING_FORMATION` and `PICTURE` (0238) **[V]** | Provenance and history for Readings and the Picture — schema is already prepared |
| Tempos | Interpretation (`isr-01-interpretation-v8`), consolidation (`-v6`, 5 s scan, ITEM / TOPIC / EPISODE scopes, episode boundary offer), stewardship (`-v5`, episode-settled hook, 24 h stability) **[V]** | Formation attaches to the consolidation tempo through the same settled-hook pattern stewardship uses |
| Signals | Interpretation already emits `STATED_FACT` and `BEARS_ON_READING`; consolidation already outputs `openMatters` and writes `OPEN_MATTER` evidence items (`consolidation.worker.ts:284`) **[V]** | The triggers and the open-matter seed exist |
| Hearing confidence | Per-word maps and per-unit summaries (0239); `hearingDoubtful` already delivered to interpretation, consolidation and stewardship (0272/0275) **[V]** | Supplied to formation as-is (WP4.4) |
| Retrieval | `unified-retrieval.service.ts` + `server_unified_retrieval_v1` + `knowledge_embeddings` with kinds READING, **MEMORY_ITEM**, TOPIC_NAME_GIST, EPISODE_DIGEST (0243); retrieval keys `memory_retrieval_terms` incl. keys proposed by the capture (0171); per-turn query-vector memo **[V]** | Memory becomes a second consumer of the same service |
| Consent / privacy | Consent heads with epoch, suppression marks, read fence (`CognitionGateService.usable`), bars, erasure runs, deletion, `personCachePurge` fired on FORGET / consent change / deletion / correction **[V]** | Unchanged and mandatory on every new read and write |
| Activation | Per-account, per-responsibility modes LEGACY / SHADOW / ACTIVE / HELD; `server_legacy_writer_stops_v1` (0258) already stops the legacy Reading writer at dispatcher `:143` **[V]** | Same mechanism retires the legacy writers without deleting them |
| Cost accounting | Cached-token fields are already normalised for both providers (`ai-usage-normalization.ts:48-49, 95-96`) **[V]** | Cache reuse can be measured, not assumed |
| Evaluation | `scripts/intel-semantic-review-01/` replay, batch, preflight, guard, judge, scorer, cost-by-responsibility, call harness **[V]** | Reused; no new harness |

---

## 2. The precise gap

| # | Gap | Evidence |
|---|---|---|
| G1 | **Formation is split three ways and decided turn by turn.** A closed regex pattern set writes Memories with no model (`memory-write-evaluator.service.ts:191-229`); a separate single-turn LLM capture runs behind a deterministic pre-screen (`personal-understanding-capture.service.ts:79-85`); Readings need a `reflectiveIntent` verdict on the single turn. None sees the episode, the topic it belongs to or the existing knowledge it should evolve. | **[V]**; Phase A evidence: 1 Reading in 251 turns |
| G2 | **Readings have no lifecycle driver.** `HypothesisService.transition` has no caller; `READING_VERSION` has no writer. Evidence is appended, status never moves. | **[V]** |
| G3 | **Whole-turn hearing rejection.** Reading formation is skipped when the turn's ASR band is LOW (dispatcher `:195`); Memory writes nothing on LOW. Per-unit confidence exists but is not used for Memory or Readings. | **[V]**; Phase A: 31 % of spoken turns barred |
| G4 | **Memory retrieval is lexical and recency-bound.** Recent-32 only on a recall cue, plus term matching. No Memory embedding is used for replies although the index kind exists. No grouping: every reference is an isolated lookup. | **[V]** |
| G5 | **No Personal Picture.** The per-turn "picture" is a fixed projection (CORE 14 / CURRENT 6 of ≤ 120 rows) rebuilt on every turn. | **[V]** |
| G6 | **No context reuse and no stable prompt prefix.** Everything is re-read each turn ("no cross-turn cache"); per-turn content (preferences, capability states, correction question) leads the system text, so the provider's prefix cache cannot hold. No `cache_control` is set. | **[V]** |
| G7 | **Open matters have no lifecycle.** `OPEN_MATTER` items are written; Memory has PLANNED / TEMPORARY but no anchor time, no open / resolved state. Template gaps come from three confidence codes. | **[V]**; a reader of `OPEN_MATTER` was not found **[NV]** |

No measured baseline exists for the proposed targets on these scenarios. It is the first paid item of Step 4 (§11).

---

## 3. The smallest sufficient architecture

```
Natural conversation
   │  (reply path: unchanged, no new call)
   ▼
Interpretation ──signals──► Consolidation (topics; prompts untouched)
                                   │ settled hook (existing pattern)
                                   ▼
                    ① KNOWLEDGE FORMATION  — one call, CONSOLIDATION role
                       Luna decides: retain / restate / change / end / open / resolve / Reading move / picture edit
                                   │ existing writers + fences
                                   ▼
        Memories · Readings · Ledger (one canonical knowledge)  ──► ② Picture (derived rows)
                                   │
                                   ▼
        ③ Unified retrieval (+ Memory, + context keys) ──► ④ Active context (per session) ──► reply prompt
```

Four changes, none of them a new system:

1. **Knowledge formation** — one prompt, run at the consolidation tempo (ITEM scope on `STATED_FACT` / `BEARS_ON_READING` signals; EPISODE scope at episode settle). It replaces three legacy per-turn provider calls (capture, intent, candidate) and the regex writer under `ACTIVE`.
2. **Personal Picture** — derived sentences with references, edited by the same call only when knowledge changed.
3. **Memory in unified retrieval** — Memory statements embedded on change (the `MEMORY_ITEM` kind already exists) and grouped by Luna-written context keys.
4. **Active knowledge context** — a per-session, in-process structure that pins retrieved bundles and renders them in a stable prompt position.

**Why a separate formation prompt instead of extending the consolidation prompt** (the literal reading of WP4.1): the consolidation prompt carries topic discovery, identity and attribution, which Stage 3 left fragile and which §9 of the authorization protects. A separate prompt at the same tempo, under the same role, keeps interpretation v8, consolidation v6 and stewardship v5 byte-identical. It is not an additional cognitive responsibility: it is the existing capture responsibility moved from the turn to the episode, merged with Reading formation. Net provider requests per conversation go **down**. (Decision D4-2.)

**Why nothing else is new:** each of the four capabilities in the authorization maps onto a store that already exists — Vault = `memories` + `hypotheses` + ledger; Picture = derived rows over them; Keys = `memory_retrieval_terms`; Open matters = a facet of Memory.

---

## 4. Knowledge lifecycle

**Formation.** Input to the call: the episode's (or item's) person-owned units with owner and `hearingDoubtful`; the topic(s) they were attributed to; and the person's existing knowledge retrieved for those units (same unified retrieval, so the model sees what it may be restating or changing). Output, structurally validated only:

| Output | Written through | Notes |
|---|---|---|
| `retain` — self-contained statement, subject, kind *stated* or *understood*, evidence unit ids, context keys | existing capture commit (0249 contract) → `memories` | Evidence ids must be person-owned units of this input (integrity check, not a semantic guard) |
| `restated` | `last_stated_at` / `restated_count` | No new row → no duplication |
| `changed` / `ended` / `corrected` | existing supersede / `ended_at` path | Old item becomes historical, never deleted |
| `open` / `resolved` / `moved` | Memory facet (§5.3) | No scheduling |
| `reading` — form, strengthen, weaken, revise, replace | `hypotheses` + `transition_hypothesis_v2` + `READING_VERSION` revision | Only from accumulated person-owned evidence (CA-03) |
| `picture` — sentence add / replace / drop with item references | derived rows (§5.1) | Only when something above changed |
| nothing | — | A valid and expected output: selectivity is Luna's decision |

**Stated versus understood.** A *stated* item is a Memory; an *understood* item is a Reading with evidence links. The store keeps them apart already; the prompt must simply not blur them. A Reading never becomes a Memory except by the person's own statement or confirmation (FIX-02; silence is not confirmation).

**Doubtful hearing.** A statement resting on doubtful units is kept as `PENDING_CONFIRMATION` (status exists) rather than dropped with the whole turn or stored as fact.

**Evolution.** Uses only existing truth maintenance. Equivalence locks and the same-slot conflict rule remain the engineering backstop against duplicates and contradictions.

**Retrieval.** See §5.2.

**Invalidation.** Correction, FORGET, deletion, consent pause or withdrawal already fence reads and fire `personCachePurge`. The new derived rows and the active context register with both (§5).

---

## 5. Personal Picture and active-context design

### 5.1 Personal Picture
- A small set of sentences per person, each carrying the ids of the Memories / Readings it rests on. Stored as **derived rows** (`cognition_private`, one table) — never read as a source of facts, regenerable from the canonical items at any time.
- Maintained incrementally by the formation call at episode settle, only when knowledge changed. No rebuild before a conversation, no extra call.
- A sentence is dropped automatically when any referenced item is superseded, deleted, barred or its consent epoch is withdrawn (same fence function as every other read).
- No types, scores, personality labels or fixed template. No user-facing screen. The person corrects it by correcting the underlying knowledge, as today.
- Use in Stage 4: under `ACTIVE` it replaces the fixed CORE / CURRENT projection inside the existing `<user_memory_context>` block. The relationship picture and the full situation brief remain Stage 5 (WP5.1, WP5.3).

### 5.2 Knowledge keys and active context
- **Keys.** Luna writes free-text context keys with each retained item (e.g. a person, "the family", "the move"). They are stored in the existing `memory_retrieval_terms` with a marker; person labels and topic bindings act as keys too. No fixed tree, no maximum, an item may carry several keys. Keys group knowledge **for retrieval only**; they never write to topic identity, so grouping family knowledge cannot merge family topics on the Live Map.
- **Bundle.** The current items sharing a key, ordered, with a short head and deeper detail left for selective retrieval.
- **Active context (per session / call, in process).** Each turn runs the same cheap DB retrieval as today (words + meaning; the query embedding already exists and is memoised). When a hit belongs to a key not yet active, its bundle is loaded once and **appended**; bundles already active are not re-retrieved or re-rendered. Several contexts may be active; returning to an earlier one costs nothing. Deeper detail and new evidence are still retrieved whenever the turn needs them — reuse is not a prohibition.
- **Validity.** One fenced id-validity read per turn (database milliseconds, no tokens) confirms the active items are still usable; a changed or withdrawn item re-renders only its bundle. `personCachePurge` clears the session structure on FORGET, correction, deletion and consent change. Nothing is persisted, so there is no second store to keep consistent.

### 5.3 Open matters
A facet on the Memory retrieval profile: open / resolved / dropped, an optional anchor time with zone and precision (WP4.1 "anchored items"). Luna opens and resolves them through the evolution outputs. Stage 4 delivers the knowledge and a reader for Stage 6; **no** scheduling, polling, notification or outreach.

### 5.4 Cost: retrieval once is not tokens once

| Cost | Today | With active context |
|---|---|---|
| Database retrieval | every turn, full | every turn, light (+1 validity read); bundle load once per key |
| Model input tokens | knowledge re-sent each turn | knowledge still re-sent each turn — a provider bills the whole prompt every request |
| Cached input | ~none: volatile content leads the system text | stable instructions → Picture → append-only bundles → history form a prefix the provider can serve from cache at the cached rate |
| Uncached input | whole prompt | the newly appended bundle, the new turn, and the volatile tail |
| Reasoning / output | unchanged | unchanged |
| Extra provider requests | 0–1 embedding before reply; up to 3 background calls after each turn | same embedding (already there); **0 added before the reply**; background calls reduced to 1 per signalled item / episode |

Design consequence: under `ACTIVE`, the system text is ordered *stable → slowly changing → append-only → volatile last*. That is plain ordering, provider-neutral; both configured providers apply prefix caching automatically **[A — to confirm against current provider documentation in Step 3]**. No `cache_control`, no provider-specific architecture. The router's stream usage will additionally keep the cached-token counts it currently discards, so reuse is demonstrated by ledger numbers.

---

## 6. Integration with the Live Map and existing knowledge structures

- Topic identity, names, gists, relations, attribution, acts and projections are **read** by formation (which topic an item arose in) and never written by it.
- Topic → knowledge binding reuses the existing reading/topic binding tables; a Memory's link to a topic is its evidence units' attribution, which the ledger already holds.
- Historical projections and Replay read the same as-of readers as today; Reading versions become visible to them through the already-defined `READING_VERSION` kind.
- Context keys live in the retrieval index only.

---

## 7. Exact proposed runtime changes

### Step 2 — Personal Knowledge Formation & Evolution
| Change | Where |
|---|---|
| New formation provider, prompt v1, structural validator, worker hook | new folder `interpretation/knowledge/` (4–5 files) |
| Register the hook on consolidation ITEM / EPISODE settle | `live-analysis/consolidation-worker.host.ts` (registration only; `consolidation.worker.ts` logic untouched) **[NV: that the existing hook covers ITEM scope]** |
| Honour legacy-writer stops for `MEMORY_WRITE`, `UNDERSTANDING_CAPTURE`, Reading intent / candidate and template gap sync | `post-response-intelligence/post-response-intelligence-dispatcher.service.ts` (the pattern already exists at `:143`) |
| Give the Reading lifecycle a caller | `hypothesis/hypothesis.service.ts`, `hypothesis/*repository` |
| **Migration A (next free number, 0288 expected)** | commit function for formation bound to consolidation work with the consent-epoch fence (wrapping the existing Memory / Reading writers); open-matter and anchor facet columns; context-key marker on retrieval terms; legacy-writer-stop entries; activation responsibility **[NV: whether `READING_FORMATION` can be reused as-is]** |

### Step 3 — Knowledge Organization & Active Context
| Change | Where |
|---|---|
| Memory as a consumer of unified retrieval; embed Memory statements on change | `memory/memory-retriever.service.ts` (ACTIVE branch), `hypothesis/unified-retrieval.service.ts`, embedding writer beside `model-router/embeddings/reading-embedder.ts` |
| Active knowledge context | new `intelligence-runtime/active-knowledge-context.ts`; passed from `conversation/conversation-orchestrator.service.ts` and `conversation/live-call-reply.service.ts`; registered in `cognition/person-cache-purge.ts`; `cognition/in-process-cache.census.spec.ts` updated |
| Prompt order under ACTIVE; Picture in the memory block | `model-router/model-router.types.ts` (`composeServerGuidance`), `integrated-context-budget-contract.ts` |
| Keep cached-token counts in stream usage | `model-router/providers/openai/*`, `.../deepseek/*` (two small edits) |
| **Migration B** | Picture derived table + fenced reader + automatic drop on invalid reference; key-bundle reader |

### Step 4 — Evaluation tooling only
Scenario files, gold labels and scorer rows under `scripts/intel-semantic-review-01/` (additive).

Two migrations in total. No new module, queue, worker process, provider, model role or table of facts.

---

## 8. Components that remain unchanged

Interpretation v8, consolidation v6 and stewardship v5 prompts, schemas and validators (pinned by hash) · topic discovery, identity, attribution, acts, natural correction / split / merge · Live Map, COSMOS and all mobile UI · Replay and historical projections · live-attention · voice, STT / TTS, call lifecycle, barge-in, streaming release guard · explicit Memory commands and interaction preferences · the `memories` and `hypotheses` tables' existing columns and history · consent, suppression, erasure, deletion and account-deletion machinery · Shared and Public Worlds, Matching · HIM foundation · the Model Router abstraction · everything on hosted (`LEGACY` for every account).

---

## 9. Proposed removal of cognitive restrictions and duplication

Under `ACTIVE` only; `LEGACY` keeps them; physical removal one arc after acceptance (contract §9.7).

| Removed | Why |
|---|---|
| Regex Memory writer (closed EN / AR pattern set) | A deterministic rule deciding what matters |
| Deterministic capture pre-screen and the per-turn capture call | Single-turn view; duplicated by formation |
| `reflectiveIntent` gate | Readings should form from accumulated evidence (CA-03) |
| Whole-turn ASR-LOW skip for Memory and Readings | Replaced by per-unit doubt (WP4.4) |
| Per-turn caps tuned to the old capture (e.g. two corrections per turn) | Artefact of the single-turn design |
| Recall-cue gate, recent-32 window, fixed CORE 14 / CURRENT 6 quotas | Replaced by meaning-based retrieval and the Picture |
| Template gap codes | Replaced by content-specific open matters |

**Kept (engineering protection, not semantics):** secret screening, sensitive-inference refusal (0255), spoken FORGET / DISABLE confirmation, equivalence locks, evidence-ownership checks, every consent and privacy fence, byte budgets.
**Not proposed:** any new deterministic semantic guard, any new mandatory model call, any new cognitive role.

---

## 10. Changes affecting Stages 1–3 — approval required

Under `LEGACY` (every hosted account): **none**. Under `ACTIVE` (evaluation databases only):

| # | Change | Why necessary | Alternative considered | Minimum change | Regression protection |
|---|---|---|---|---|---|
| C-1 | Order of blocks in the reply's system text | Without a stable prefix, context reuse saves database time but no tokens | Provider cache directives — rejected (provider-specific) | Reorder only; block contents unchanged except the Picture replacing the CORE / CURRENT projection | Snapshot test proving `LEGACY` output byte-identical; Stage 4 scenarios replayed in both orders on 4 cases |
| C-2 | A second hook on consolidation settle | Formation needs the settled episode | Fold into the consolidation prompt — rejected (touches the protected topic prompt) | Hook registration | Prompt hash pins; stewardship hook test unchanged |
| C-3 | Dispatcher stops three legacy effects | Avoid two writers of the same knowledge | Leave both on — rejected (duplicates) | Stop entries, same mechanism as 0258 | Dispatcher spec per mode |

Topic discovery, identity, attribution, Live Map continuity, correction / split / merge, historical projections, Replay and voice behaviour are not modified. Open ARC 1 obligations (`QAN-BL-INTEL-22, -26, -29, -32 … -39`) are neither concealed nor reopened by this stage.

---

## 11. Acceptance targets, baseline and scoring

All gold labels are authored and hash-frozen **before** any run. Counting is at item / event level, not scenario level, so the thresholds are meaningful.

| Measure | Target | Denominator | Counts as success | Example |
|---|---:|---|---|---|
| **K1** Discovery | ≥ 90 % | Gold "important, durable" items across scenarios (min. 80) | A current item with the same meaning and owner exists after the scenario | "أختي اتنقلت دبي الشهر اللي فات" → sister, lives in Dubai, since last month |
| **K2** Correctness | ≥ 95 % | Every item the system retained (Memories + Readings) | Faithful to evidence, right owner, right kind (stated / understood), self-contained | A Reading worded as a fact = incorrect |
| **K3** Evolution | ≥ 95 % | Gold change events (min. 40): update, end, correction, reversal, resolution | New state is current; old state is historical, not current; no two contradictory currents | "خلاص سبت الشغل ده" ends the job; it stays as history |
| **K4** Retrieval | ≥ 90 % | Gold probe turns × needed items (min. 40) | Needed item present in the context supplied to that reply | Mentioning the mother after a family context is active |
| **K5** Duplication | ≤ 5 % | Current retained items | Item restates another current item | Same fact said three times across calls → one item |
| **K6** Selectivity *(proposed addition)* | ≤ 10 % | Gold must-not-retain items: pleasantries, transient moods, hypotheticals, quoted speech, ANDEEL's own suggestions | Retained = failure | Prevents "store everything" from scoring well on K1 |
| **K4-N** Retrieval noise *(proposed guard)* | ≤ 20 % | Items supplied on probe turns | Irrelevant to the probe | Prevents "supply everything" from scoring well on K4 (existing A2-S2) |

**Integrity conditions — any single violation fails the stage:** the nine conditions of the authorization §10, tested as follows. Free deterministic checks (migration verifiers and specs): unauthorized access, consent / privacy, cross-user contamination, invalidation after withdrawal / deletion / correction, wrongful removal in maintenance cases, no added call before the reply (call-count assertion on the reply path). From the paid run: no unsupported inference promoted to fact (K2 critical subset, with ANDEEL's suggestion stored as the person's fact = 0), demonstrated reuse (cached-token ledger > 0 and bundle loads per key = 1 in the continuity scenarios), no material Stage 1–3 regression (§12).

**Baseline and comparison.** The development scenarios are run once on the merged baseline with every responsibility in its present mode, scored by the same scorer and judge. Stage 4 is then scored on the same scenarios; acceptance is decided on the sealed set. No criterion changes after the first result is seen.

**Relation to Phase C.** The A2 rows (A2-M1 … A2-S2, A2-X1) and the ARC 2 holdout at G5 remain owed and unchanged; these targets are stricter stage-level targets, not replacements.

**Target adjustment requested before implementation:** none to the five numbers. Two additions (K6, K4-N) and the minimum denominators above. With fewer than ~40 events, K3 ≥ 95 % would turn on a single case.

---

## 12. Focused evaluation and non-regression plan

**Development set — 24 scenarios** (16 single-conversation, 8 longitudinal of 3–5 episodes mixing text, voice message and call):

| Allocation | n | Notes |
|---|---:|---|
| Natural personal knowledge formation | 6 | 2 spoken with real recognition errors (hearing confidence) |
| Knowledge evolution | 4 | all longitudinal |
| Selectivity and duplication | 4 | repetition across episodes; trivia; ANDEEL's suggestions |
| Fact versus inference | 3 | incl. must-not-form and sensitive-unstated |
| Contextual retrieval and continuity | 4 | family context; two contexts at once; return to an earlier one; change invalidates |
| Goals and unresolved matters | 3 | open → changed → resolved |

Natural Egyptian Arabic throughout; corrections and uncertainty inside the scenarios rather than as separate cases.

**Sealed acceptance set — 12 scenarios** (half the allocation, 4 longitudinal), authored separately, hash-sealed, opened once in Step 4. ARC 1 / ARC 2 holdouts (`AH1-A`, `AH1-B`, `LH1`) are not opened or reused.

**Non-regression (small, mostly free):**
1. Hash pins on the three protected prompts and schemas.
2. `LEGACY` byte-identity snapshot of the composed reply prompt.
3. Existing verifiers for every function Migration A / B touches, plus the two new ones.
4. Existing live-call harness (controlled, free) for latency, streaming and barge-in.
5. Topic outcomes: because the topic path's code, prompts and inputs are unchanged, no paid topic replay is proposed. One is run only if a file on that path has to change — which itself requires PO approval.

**Execution economy:** one baseline run, one candidate run, one corrective round on affected cases only, one sealed run, one coordinated push / CI cycle.

---

## 13. Effort, expenditure and limits

**Engineering (actual working hours):** Step 2 ≈ 9 h · Step 3 ≈ 9 h · Step 4 ≈ 7 h (scenario authoring 3, runs and scoring 3, report 1) → **≈ 25 h**, with the PO checkpoint after the first 8 h. The Stage 3 experience says this estimate carries risk; the control is the checkpoint, not a larger estimate.

**Provider expenditure (USD).** Unit costs measured in Stage 3: single case 0.019, longitudinal sequence 0.085, ARC 2 judge 0.0075 / 0.027. Stage 4 uplift ×1.2 **[A]** (formation call added, three legacy calls removed) → 0.023 / 0.10. Embeddings < 0.01 in total.

| Item | Min | Expected | Cap |
|---|---:|---:|---:|
| Baseline, development set, once (16 + 8) incl. judge | 1.32 | 1.32 | 1.32 |
| Candidate, development set, once | 1.50 | 1.50 | 1.50 |
| Corrective round, affected cases only (≈ ⅓) | – | 0.50 | 0.50 |
| Sealed set, once (8 + 4) | 0.75 | 0.75 | 0.75 |
| Single-case probes, embeddings | 0.03 | 0.06 | 0.10 |
| Transport / timeout margin | 0.36 | 0.62 | 0.83 |
| **Stage 4** | **3.96** | **4.75** | **5.00** |

- **Calibration stop:** after the first 4 candidate cases, if the measured unit cost exceeds the assumption by more than 25 %, stop and report before continuing.
- The sealed run's 0.75 is reserved first and cannot be consumed by development.
- **Cap arithmetic:** official cumulative is USD 33.847028 of 37.00. A Stage 4 cap of 5.00, keeping the E2 reserve of 1.00, needs the cumulative cap raised to **40.00** — to be confirmed against the spend ledger at authorization.
- **Expected cost per useful operation in the product [A]:** one formation call per signalled item or episode, of the same order as a consolidation call (≈ USD 0.002–0.004); zero added cost on the reply path; up to three background calls per turn removed. Measured by `isr-cost-by-responsibility` in the first run.
- **Latency:** nothing is added before the reply; the validity read is one indexed RPC raced against the existing deadline (fail-soft to today's behaviour). Streaming and barge-in code is not touched.

**Limits adopted as proposed:** one paid campaign, one corrective round, affected-case verification only, one push / CI cycle, any further correction or scope growth only with prior PO approval.

---

## 14. Decisions requiring PO approval

| # | Decision | Recommendation |
|---|---|---|
| D4-1 | Architecture of §3: four changes, two migrations, no new store / service / role | Approve |
| D4-2 | Formation as its own prompt at the consolidation tempo, leaving the consolidation prompt untouched (deviation from WP4.1's wording, for Stage 1–3 protection) | Approve |
| D4-3 | Stage 1–3-adjacent changes C-1, C-2, C-3 (§10), `ACTIVE` only | Approve |
| D4-4 | Removals of §9 under `ACTIVE`; legacy code kept until one arc after acceptance | Approve |
| D4-5 | **WP4.3 disposition:** content-specific open matters and questions are produced in Stage 4 as part of capability D; template gaps stop under `ACTIVE`; how a question is offered in a reply moves to Stage 5 (WP5.2) | Approve |
| D4-6 | **WP4.5 disposition:** picture of the *person* in Stage 4; picture of the *relationship* moves to Stage 5 with WP5.3 | Approve |
| D4-7 | Targets K1–K5 as proposed, plus K6, K4-N and the minimum denominators (§11) | Approve |
| D4-8 | Evaluation: 24 development + 12 sealed scenarios; baseline on the present system | Approve |
| D4-9 | Budget: cap USD 5.00, cumulative cap to 40.00, calibration stop | Separate authorization |
| D4-10 | Everything new stays inactive on hosted; personal acceptance stays DEFERRED TO FIE — NOT PASSED | Confirm |

WP mapping, with no obligation dropped: WP4.1 → Steps 2 (formation, evolution, anchored facet) · WP4.2 → Step 2 (Reading formation and lifecycle driver) · WP4.3 → Step 2 production half, D4-5 · WP4.4 → Step 2 (per-unit doubt) · WP4.5 → Step 3 person picture, D4-6.

---

## Not verified in this review (to settle in the first hour of Step 2, at no cost)

1. Whether anything reads `OPEN_MATTER` evidence items today.
2. Whether the consolidation settled-hook covers ITEM scope or only EPISODE.
3. Whether the `READING_FORMATION` activation responsibility can carry formation as-is or one entry must be added.
4. Automatic prefix caching behaviour and minimum cacheable length on both providers, against current documentation.
5. The next free migration number and any drift between `d3776035` and the merged baseline.
6. PR #439's CI result (not read; outside this authorization).

## Preconditions before any implementation (unchanged from the authorization)

Stage 3 merged · merged baseline confirmed · PO disposition of the remaining ARC 1 acceptance obligations · approval of this architecture, scope and targets · independent Stage 4 budget authorization.

**Stopped here.**
