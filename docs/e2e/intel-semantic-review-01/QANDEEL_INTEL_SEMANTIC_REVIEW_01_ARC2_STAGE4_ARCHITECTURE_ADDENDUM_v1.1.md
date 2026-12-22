# ANDEEL — STAGE 4 — BINDING ARCHITECTURE ADDENDUM v1.1

**Amends:** `ANDEEL_STAGE4_ARCHITECTURE_SCOPE_EXECUTION_PROPOSAL_v1.md` (2026-12-21). Where the two differ, this addendum binds. Everything in v1 not mentioned here stands.
**Date:** 2026-12-21 · **Status:** FOR FINAL PO AUTHORIZATION — STOPPED AT THE EXECUTION GATE.
**This round:** read-only greps in `E:\isr01-s4ref` (`d3776035`, unmodified). USD 0.00. No code, prompt, schema, migration, push, PR, CI or paid call.

---

## 1. Read-only questions settled

| # | Question (v1 "not verified") | Answer at `d3776035` | Consequence |
|---|---|---|---|
| Q1 | Does anything read `OPEN_MATTER`? | Yes — and it means something else. In the existing pipeline an `OPEN_MATTER` is *a matter in a strand that has no topic yet*; consolidation writes it and interpretation reads it back as "earlier" context (`interpretation/interpretation-runtime.ts:230`, `consolidation-validator.ts:203-221`). | **v1 erratum.** It is not a seed for "Open Matters and Future Continuity". Stage 4 does not reuse, rename or write that item kind. The capability-D facet lives on Memory only and is called a **pending matter** in code to avoid the collision |
| Q2 | Does the consolidation settled-hook cover ITEM scope? | No. `withEpisodeSettledHook` fires only for an EPISODE row settled DONE (`stewardship.worker.ts:410`, `consolidation-worker.host.ts:75`). | Irrelevant after amendment A: formation no longer hangs off consolidation (§2.A) |
| Q3 | Can existing activation responsibilities carry Stage 4? | Yes. `READING_FORMATION`, `PICTURE` and `RETRIEVAL` already exist (`cognition/cognition.types.ts`). | **No new responsibility.** Formation (Memory + Readings) runs under `READING_FORMATION`; the Picture under `PICTURE`; Memory retrieval and the active context under `RETRIEVAL` |
| Q4 | Provider prefix caching | Not looked up. | No longer needed before implementation: per amendment C it is an optimization that is measured, never relied on |
| Q5 | Next migration number, baseline drift | Only answerable after PR #439 merges. | Stays a Step 2 precondition |

**New finding from Q1.** Interpretation already receives the person's **Memories** as "earlier" context (same reader, kind `MEMORY`). So better Memory formation changes one input of the protected topic pipeline even though its prompts stay byte-identical. This is the reason amendment E is necessary, and it is listed as the one architectural point for PO awareness in §5.

---

## 2. The five mandatory amendments, incorporated

### A. Formation is independent of the topic pipeline
- Formation is **not** triggered by interpretation signals or by consolidation settling. v1's change C-2 ("a second hook on consolidation settle") is **withdrawn**.
- **ITEM level** runs in the slot the per-turn understanding capture occupies today in the post-response dispatcher: after the turn is final, behind the same consent `begin`, inside the same provider budget. It needs nothing from the topic pipeline.
- **EPISODE level** is triggered by the episode's end (the existing silence-based episode derivation), not by a successful consolidation.
- Topic context (which topic the units were attributed to, interpretation's `STATED_FACT` / `BEARS_ON_READING` signals) is passed **when it exists** and is never a condition. If interpretation or consolidation fails, times out or establishes nothing, formation still runs on the person's own words.
- Nothing in Topic Intelligence is changed or reopened.

### B. Incremental formation, each piece of evidence analysed once
- **Watermark.** Each session keeps a formation watermark. An ITEM call receives only the person-owned units after it, plus the existing knowledge retrieved for those units. One call in flight per session; units that arrive meanwhile wait for the next call (natural batching in long calls).
- **EPISODE call does not re-read the episode.** Its input is: what the ITEM calls already formed in this episode, what they left pending or doubtful, the prior knowledge those items touch, and topic context if available. Raw units are included only where an ITEM call failed and left a gap behind the watermark. Its job is reconciliation, Reading movement, pending-matter state and Picture edits.
- **v1 erratum.** v1 said provider requests "go down". That is withdrawn as a claim. The two Reading calls (intent, candidate) are removed, but removing the deterministic pre-screen may raise the number of capture-slot calls. **It will be measured**: calls and USD per responsibility, per turn and per episode, for baseline and candidate, reported side by side. No saving is assumed in the budget.

### C. Retained context is not transmitted context
| | Retained in the session | Transmitted to Luna this turn |
|---|---|---|
| What | Every bundle loaded so far, in process | Only bundles whose key is in play now |
| Purpose | Avoid repeating database retrieval; instant return to an earlier context | Give the reply what is useful, nothing else |
| Rule | Loaded once per key; refreshed on change (D) | In play = matched by this turn's existing retrieval (words + meaning) or within a short recency window, inside the existing memory byte budget |
| Growth | Bounded by a session cap | Does **not** grow with the conversation |

- v1's "append-only bundles" is replaced by this. A bundle that falls out of play stops being sent and stays retained.
- Selection uses the retrieval that already runs each turn; no model call is added, and no semantic rule decides relevance.
- Transmitted bundles keep a stable order so a provider cache can help when it happens to. **No behaviour, correctness or budget figure depends on a cache hit.** Cached-token counts are recorded and reported, nothing more.

### D. Validity and freshness
- **Every turn**, before anything retained is transmitted, one fenced database read confirms the items are still usable (consent, suppression, bar, deletion, supersession) and returns the person's knowledge version. The database is the authority; the in-process purge hook is only an accelerator.
- **If validity cannot be established** (error or deadline): the affected retained knowledge is **not sent**, the reply proceeds without it, and the session copy is discarded. v1's "fail-soft to today's behaviour" is replaced by this fail-closed rule. Stale personal knowledge is never a fallback.
- **Freshness.** A formation commit advances the knowledge version. The next turn's validity read sees it and refreshes only the affected keys, so knowledge formed or corrected mid-conversation or mid-call is available in the same session.

### E. Protecting delivered intelligence beyond hash pins
Hash pins stay, but are not treated as proof. Within the existing allocation (no extra scenarios), **5 carrier scenarios** are designated — 3 development, 2 sealed — and additionally scored on:

| Protected capability | Check | Cost |
|---|---|---|
| Topic discovery and attribution | Paired against the baseline run of the same scenario, same ARC 1 scorer rows. Pass = no gold topic lost, no duplicate topic gained, attribution not below baseline by more than 5 points across carriers | In the runs already planned |
| Live Map continuity during calls | One carrier contains a short call (≈ 5 min) through the existing call harness: topics clear in the call are visible during it | In the runs already planned |
| Existing knowledge integrity | Carriers start from seeded Memories, Readings and revisions; after the run, every seeded row not targeted by the scenario is unchanged | Free (database comparison) |
| Historical projections and Replay | As-of reads for instants before the run are identical before and after | Free (database comparison) |

Known limit, stated now: Stage 3 showed run-to-run variance in topic duplicates on identical inputs. A carrier difference therefore triggers one repeat of that case inside the corrective round before it is called a regression. No broad ARC 1 campaign is created.

---

## 3. Decision record after the review

| # | Disposition | Effect of the amendments |
|---|---|---|
| D4-1 | Approve | Unchanged |
| D4-2 | Approve with A and B | Formation is its own prompt, triggered from the capture slot (ITEM) and episode end (EPISODE); never dependent on topics |
| D4-3 | Approve with protections | C-1 prompt order (ACTIVE only, LEGACY byte-identical) and C-3 legacy-writer stops remain; **C-2 withdrawn**; rule D added |
| D4-4 | Approve, ACTIVE only | Unchanged |
| D4-5 | Approve | Unchanged; implemented as the Memory pending-matter facet (Q1) |
| D4-6 | Approve with clarification | Only the ANDEEL–person relationship picture moves to Stage 5. The person's family, social and other relationships are Stage 4 knowledge: formed, evolved, keyed and retrievable like everything else |
| D4-7 | Approve with scoring clarifications | §4 |
| D4-8 | Approve with integrated coverage | §2.E and §4 |
| D4-9 | Separate PO budget authorization | §4 |
| D4-10 | Confirm | Unchanged |

K6 and K4-N are measures only. No deterministic semantic guard is added to meet them.

---

## 4. Evaluation, denominators and limits

**Denominators must hold in the sealed set itself.** Minimums in the 12 sealed scenarios: K1 ≥ 60 gold items · K2 and K5 = every retained item · K3 ≥ 40 change events · K4 ≥ 40 probe-item pairs · K6 ≥ 30 must-not-retain items · K4-N = every supplied item. At these sizes K3 ≥ 95 % tolerates two misses, not zero.

Reaching 40 change events in 12 scenarios needs more longitudinal material than v1 planned: the sealed set becomes **6 single-conversation + 6 longitudinal** (v1: 8 + 4). That costs about USD 0.20 more and would leave no headroom under the cap. To stay inside USD 5.00 without weakening acceptance, the development set is trimmed from 24 to **20**:

| Allocation | Dev (v1) | Dev (v1.1) | Sealed |
|---|---:|---:|---:|
| Formation | 6 | 5 | 3 |
| Evolution | 4 | 4 | 3 |
| Selectivity and duplication | 4 | 3 | 2 |
| Fact versus inference | 3 | 3 | 1 |
| Contextual retrieval and continuity | 4 | 3 | 2 |
| Goals and unresolved matters | 3 | 2 | 1 |
| **Total** | 24 | **20** (13 single + 7 longitudinal) | **12** (6 + 6) |

| Paid item (USD) | Expected | Cap |
|---|---:|---:|
| Baseline, development, once | 1.13 | 1.13 |
| Candidate, development, once | 1.29 | 1.29 |
| Corrective round, affected cases only, incl. carrier repeats | 0.45 | 0.55 |
| Sealed acceptance, once (reserved first) | 0.95 | 0.95 |
| Probes, embeddings | 0.06 | 0.10 |
| Transport / timeout margin | 0.58 | 0.98 |
| **Stage 4** | **4.46** | **5.00** |

Unit-cost assumption (×1.2 on Stage 3 measurements) and the calibration stop after 4 candidate cases are as in v1.

**Limits adopted as recommended:** paid hard cap USD 5.00 · cumulative cap USD 40.00 with the existing reserve kept · 25 actual engineering hours · mandatory checkpoint after 8 · one baseline, one candidate, at most one targeted corrective round, one sealed campaign · affected-case verification only · one coordinated GitHub cycle where sufficient. Any spend, timebox extension, semantic guard, protected-baseline change or scope growth needs prior PO authorization. No target is lowered silently; every unmet objective is reported as unmet.

---

## 5. What genuinely needs PO review

No architectural conflict was found between the amendments and the v1 design. Three points need a decision or explicit awareness:

1. **Development set 24 → 20, sealed set 6 + 6** (§4). Needed to make sealed denominators meaningful inside USD 5.00. *Recommendation: approve.* The alternative is to keep 24 and raise the cap to about USD 5.50.
2. **Memory feeds the topic pipeline** (§1). Interpretation already reads Memories as earlier context, so Stage 4 cannot leave the topic pipeline's *inputs* untouched — only its prompts and code. *Recommendation: accept, and rely on the carrier scenarios of §2.E to detect any effect.* Freezing that input would mean changing interpretation, which is out of scope.
3. **Call volume is unknown until measured** (§2.B). If the candidate's formation calls cost materially more per turn than today's capture, that is reported at the 8-hour checkpoint or the calibration stop with options, before the paid campaign continues.

---

## 6. Execution gate

Stopped. No runtime implementation, migration, prompt change, paid call, push, PR or hosted change. Step 2 remains blocked until: PR #439 is merged · the merged baseline is confirmed (incl. Q5) · the PO resolves the outstanding ARC 1 acceptance disposition · the PO explicitly approves the final Stage 4 contract (v1 + this addendum) and its budget.
