# ISR-01 ARC 2 / Stage 4 — run plan (no PAID run has been made)

> **Status at the checkpoint (2026-12-22).** The gap list of section 4 was written before the tooling existed and is
> kept as its history. What exists now, all free and local:
>
> | Gap | Now |
> |---|---|
> | G1, G2 | `isr-stage4-launch.mjs` (`--arch=legacy|stage4`, `--base=legacy|arc1`, no paid mode by design) and the runner's Stage 4 mode: the product's own episode worker is waited for after each conversation; the quiet period is configuration (`ISR_FORMATION_EPISODE_QUIET_MS`, 60 s in runs) |
> | G3, G4 | `isr-stage4-dump.cjs` + `isr-stage4-observe.mjs`: the observed record; a supplied item is linked to a row by exact text (a Picture sentence links to none) |
> | G5 | checkpoints, written for exactly the turns `checkpointWindows` needs |
> | G6 | `isr-stage4-seed.cjs` (through the product's own commits; verifier 22 / 22), wired into the runner for carriers |
> | G7 | `isr-stage4-judge.mjs`: rubric **DRAFT**; a paid judge run is refused in code until the Product Owner approves the rubric |
> | G8 | `isr-stage4-score.mjs` (score, owed judgements, comparison); `isr-stage4-run-set.mjs` runs a whole set |
> | G9 | `isr-stage4-fixtures.cjs` |
> | G10 | carriers' topic outcomes are counted from the run (topics, named topics, units on a topic, relations) and paired by the comparison; no ARC 1 `expected` labels were added |
>
> **Completion round (2026-12-22, after the Checkpoint Decisions).** Closed, free and local:
>
> | Limit | Now |
> |---|---|
> | L1 | `--call=live` (`isr-stage4-call.ts`): the scenario's `CALL` conversation is ONE call through the product's own live call runtime inside the replay's application - the call service and connection, the turn engine, the call's reply service (its knowledge gathered by the one foreground gatherer), the call analysis worker and each call turn's post-response work. Stand-ins: the recogniser (the case's own words and confidences), the synthesis route, the audio store, the socket, the warm-up and the call router's transport. Baseline and candidate enter the call the same way |
> | L2 | scenario days are CONTROLLED TIMESTAMPS (`isr-stage4-clock.cjs`, on for every run of the launcher): before a conversation N days later, every instant and date on every row of the person moves N days into the past in one transaction. Real days are never waited for. `summary.json` records each shift (`scenarioDays`) |
> | cost | `isr-stage4-cost.mjs`: per run and in total - reply, per-turn formation, the episode pass, the legacy capture, ARC 1, embeddings - requests, input / cached / uncached / output tokens and USD, from `calls.json` only |
> | reads | `knowledge-reads.json` per run (content-free): what each reply's knowledge reads were asked and answered (counts, stages) |
>
> `--base=arc1` now also sets the ARC 1 `RETRIEVAL` responsibility ACTIVE, for the baseline and the candidate alike:
> Memory retrieval by meaning is the existing unified search, which answers only under it. The Stage 2 and Stage 3
> evaluations ran with `RETRIEVAL` in LEGACY; this is a stated change of the evaluation configuration (a Product
> Owner decision, see the Stage 4 record).
>
> > **Paid mode (2026-12-22, PO Final Review Decisions):** `--mode=paid --confirm-cap-usd=5.00 --ceiling-usd=<lane cap>`,
> one lane per run, a passing free preflight record of the same command at the same clean head, the Stage 4 / non-sealed /
> cumulative caps checked before the key is read, sealed cases refused in this round (launcher header).
>
> Still true: L3 (each conversation costs one real quiet period: the 17 non-carrier development
> scenarios took about 25 minutes with Stage 4 active, three side by side). **There is no paid launcher**: the paid
> campaign needs the Product Owner's evaluation admission, and its launcher (the guard in paid mode with the approved
> caps and the calibration stop) is written only then.


Facts only. Read on 2026-12-22 in worktree `E:/isr01-s4` (branch `intel/isr-01-arc2-stage4`, head `87f65e86` plus
uncommitted changes by another session to Stage 4 product files). Harness files under
`scripts/intel-semantic-review-01/` are unmodified, so their line numbers are stable. Stage 4 product files
(`apps/api/src/knowledge-formation/`, `apps/api/src/memory/`, migrations 0288 / 0289) **changed while this was being
written**; they are cited by file and function and must be re-read before implementation.

Nothing here was executed against a database, a server or a provider. Items marked **NOT VERIFIED** were not established.

## 1. Intended sequence

1. Authors write 20 dev scenarios; an independent author writes 12 sealed ones outside the repository. Each set passes
   `isr-stage4-case-check.mjs`; the sealed set is sealed (`--seal`) before any run.
2. Baseline: dev scenarios, person in `LEGACY`.
3. Candidate: the same dev scenarios, person with Stage 4 `ACTIVE`.
4. Each run → observed record → judge → `scoreRun`; then `compareRuns(baseline, candidate)`.
5. Sealed set: candidate only, once, counts only; `--verify-seal` first.

## 2. Reusable as it is

| Script | Use | Verified |
|---|---|---|
| `isr-db.mjs` (`template`, `clone`) | migrated template and one fresh database per run, 127.0.0.1 only, `isr_*` names only | header lines 1–10 |
| `isr-batch.mjs` → `isr-launch.mjs` → `isr-replay.ts` | replays a Stage 4 scenario file unchanged: the envelope is `ISR01_CASE_V1` and the `stage4` block is not read | `isr-replay.ts:105`, `isr-launch.mjs:118`, `isr-batch.mjs:74` |
| same chain, no `--stage2` | **baseline (LEGACY)** replay of text and voice-message turns | `isr-launch.mjs` header item 5; voice message injection `isr-replay.ts:369` (`injectVoiceNote`), enabled for any `SPOKEN_NOTE` turn at `:584` |
| `isr-guard.cjs` | spend guard; only `api.openai.com` `/v1/responses` and `/v1/embeddings` pass | `isr-guard.cjs:23`, `:48–51` |
| `isr-preflight.mjs` | mandatory free preflight of the exact paid command, at a clean head | header lines 1–8; `isr-batch.mjs` header item 5 |
| `isr-cost-by-responsibility.mjs` | cost per role from a run | not re-read this session — **NOT VERIFIED** for Stage 4 roles |
| Run outputs | `turns.json`, `replies.json`, `calls.json`, `ledger.json`, `summary.json`, `understanding.json` (Memories: id, type, content, status; Readings: id, statement, status — `isr-replay.ts:531–532`), `briefs.jsonl` (input + instructions of each non-format request, per turn — `isr-replay.ts:153`) | as cited |
| `stage4/isr-stage4-case-check.mjs`, `isr-stage4-measures.mjs` | format check, seal, scoring, comparison | tests in this folder |

**NOT VERIFIED:** that a Stage 4 scenario file replays end to end (no replay was run; only the schema gates were read).

## 3. Inputs a run needs

| Input | Source |
|---|---|
| Local loopback PostgreSQL cluster the operator starts (ports 55630 / 55640) | `isr-db.mjs`, `isr-call-harness.ts` headers |
| Template database migrated to head (0289 is the last file) | `isr-db.mjs template`; `database/migrations/` |
| A committed, clean head | the preflight refuses a dirty tree (`isr-batch.mjs` header item 5). The worktree is dirty today |
| `--out-root` outside the repository, one per architecture | `isr-batch.mjs` header item 2 and item 6 |
| Paid: per-user key file, `--confirm-cap-usd=37.00`, a passing preflight record, lane cap, case ceiling | `isr-launch.mjs` header items 1, 2, 8 and `CAP_USD` |
| Remaining budget under the cumulative cap | state outside the repository — **NOT VERIFIED** (not read) |
| Dev scenarios; sealed scenarios + manifest | to be written; none exist |

## 4. Gap list

Hours are engineering estimates for implementation with its smallest test, excluding review and run time.

| # | Gap | Evidence | Where it would go | Hours |
|---|---|---|---|---|
| G1 | **No way to run with Stage 4 ACTIVE.** The runner sets only INTERPRETATION / CONSOLIDATION / RECONCILIATION (/ STEWARDSHIP) and throws when the person's modes differ from the expected set; it forwards neither `ISR_FORMATION_EPISODE_WORKER` nor `ISR_ACTIVE_KNOWLEDGE`; no launcher or batch option names Stage 4 | `isr-replay.ts:113–121` (env), `:401–412` (`activateStage2`); `isr-profile.cjs:123–126` (`expectedModes`); `isr-launch.mjs:52`, `:221–223`; `isr-batch.mjs:37`. Switches: `knowledge-formation-episode.host.ts` `formationEpisodeWorkerEnabled`; `active-knowledge-context.ts` `activeKnowledgeEnabled` | those five files + `isr-preflight.mjs` assertions | 6–8 |
| G2 | **Nothing waits for the formation episode pass.** `closeEpisodes` waits for consolidation work only. The pass claims an episode after a quiet period that is a TypeScript constant (`quietMs: 300_000`), not the database tunable the harness can set | `isr-replay.ts:478–505`; `knowledge-formation-episode.ts` `KNOWLEDGE_FORMATION_EPISODE_POLICY`, `formOneEpisode` | `isr-replay.ts`, beside `closeEpisodes` | 4–6 |
| G3 | **The state dump lacks Stage 4 state.** `understanding()` reads Memories and Readings but not ended / pending state, owner, context keys, the Picture or formation episodes | `isr-replay.ts:508–539`; tables in migrations 0171, 0288, 0289 | new `stage4/isr-stage4-dump.cjs` + `stage4/isr-stage4-observe.mjs` (→ `ISR01_STAGE4_OBSERVED_V1`) | 5–7 |
| G4 | **Supplied context is not captured per probe with row ids.** A memory-context item carries no id | `model-router.types.ts:23` (`ModelRouterMemoryContext`), `:327` (`renderMemoryContextGuidance`, `<user_memory_context>`); `isr-replay.ts:153` | `stage4/isr-stage4-observe.mjs`: parse the probe turn's reply request from `briefs.jsonl`, link by exact content | 4–6 |
| G5 | **No checkpoints.** Needed only for events a later event changes again (`checkpointWindows`) | turn loop `isr-replay.ts:582–629` | `isr-replay.ts` + G3's dump | 2–3 |
| G6 | **No seeding for carriers.** A run needs a fresh database; `continuation` only replays on a copy of an earlier run | `isr-replay.ts:99–103`, `:559–566` | new `stage4/isr-stage4-seed.ts`, called before the first turn; seed digests before / after | 8–12 |
| G7 | **No judge for the four record types.** The existing judge does names and same-conversation knowledge only | `isr-judge.mjs` header lines 1–8 | new `stage4/isr-stage4-judge.mjs`, launched like `isr-launch.mjs --judge` (guard, lane cap, preflight); blind to mode | 10–14 |
| G8 | **No scoring command.** The measures are functions only | `stage4/isr-stage4-measures.mjs` | new `stage4/isr-stage4-score.mjs` (verifies the seal, writes score and comparison; sealed = counts only) | 3–4 |
| G9 | **No free stand-in for formation calls.** The preflight runs the command in simulated mode; no stand-in mentions formation | `scripts/ctkl-01/acceptance/simulated-builders.ts` (search for "formation": none; capture stand-in at `:149`) | that file, or `--fixtures` | 3–5 |
| G10 | **Topic outcomes for carriers.** `isr-score.mjs` needs the ARC 1 `expected` labels | `isr-score.mjs:66–85` | authors add `expected` to the 5 carriers, or a label-free count from `understanding.json` in G3 | 2–3 |
| | **Total G1–G10** | | | **47–68** |

Limitations that are decisions, not work, unless chosen otherwise:

| # | Limitation | Evidence | If addressed |
|---|---|---|---|
| L1 | **Call episodes are not replayed through the live call path.** LEGACY replays a call turn as written text; ACTIVE delivers its recognised words. Baseline and candidate therefore differ in how a call turn enters. The live path is a separate tool with its own input format | `isr-replay.ts:346–347` (`LEGACY_ARCHITECTURE`), `:591–592`; `isr-call-harness.ts`, `isr-call-live.mjs` headers; `README.md:182` | 12–16 h, **NOT VERIFIED** feasible for multi-episode scenarios |
| L2 | **Days do not pass.** `conversations[].day` is declared and never read; episodes replay minutes apart; seed `daysBefore` would need backdated rows | `isr-replay.ts:98` (only occurrence of `day`) | 4–6 h |
| L3 | **Episode pass costs real time.** Waiting the 300 s quiet period per episode: dev has 13 + 7×(3–5) = 34–48 episodes, sealed 6 + 6×(3–5) = 24–36, so roughly 3–4 h and 2–3 h of waiting if serial, per architecture that runs the pass. Calling the pass with a shorter policy changes product timing | G2 evidence | Product Owner decision |

## 5. Not verified

- Which activation modes READING_FORMATION and PICTURE require beside themselves (the dispatcher condition was read in a
  file that then changed).
- Whether the per-turn settle (`settleEachTurn`, `isr-replay.ts:582`) already waits for the per-turn formation commit.
- Whether the reply request recorded in `briefs.jsonl` contains the memory-context section, and whether Picture sentences
  appear in the same section under PICTURE ACTIVE.
- Which write path can seed a Reading resting on seeded Memories, and whether seeded pending state is inert under LEGACY.
- Which model the formation provider calls under the launcher's `MODEL_PROVIDER=openai`, and its cost per turn.
- How the simulated stand-in answers a request it has no builder for.
- Judge volume and cost: `MATCH` grows with (gold items + must-not-retain) × retained rows, `RESTATES` with the square of
  current rows, per scenario. No estimate was made.
- The remaining budget under the cumulative cap.

## 6. Decisions the Product Owner still owns

See `STAGE4_CASE_FORMAT.md` section 8 (the three scoring questions, with the recommended answers). For the run itself:
which carrier scenarios run with `--call=live`, `RETRIEVAL` ACTIVE for both sides, L3 (episode quiet period), and the
judge rubric text (G7) before any paid judge run.

## 7. Method for the next authorized measurement (PO Knowledge Integrity directive, 2026-12-22, sections 10, 12, 14)

Nothing here spends anything; it is what the next paid measurement must follow once it is authorized.

1. **One candidate version.** Every lane of a measurement runs at ONE clean committed head on a template that carries
   every migration of that head. Results of different heads are never merged: an earlier head's runs are reported
   beside the new ones, never pooled with them.
2. **Lane plan before any lane** (`isr-stage4-lane-plan.mjs`, free): from the paid history it gives each lane's
   required ceiling (projected spend with a 20 % margin, two largest reservations, the largest outstanding amount seen)
   and the campaign cap when lanes run one after another. The launcher refuses a paid lane whose ceiling is below its
   required one, or that has no clean lane to project from; a run with a refused request is INVALID and is not judged.
3. **Preflight.** The same command, free, at the same clean head. A preflight record is written only from a clean tree
   (untracked files count).
4. **Judging.** `--judge-passes=3`: each verdict is the majority of three passes and every pass stays on the record.
   MATCH stays pooled over the compared runs (RUBRIC_V2). The same rules for every side.
5. **Disputes** (`isr-stage4-dispute.mjs`, free): every verdict that was not unanimous, or that two judgings read
   differently, is listed. A reviewer may settle a disputed verdict against named turns of the scenario in an
   adjudication file (never a verdict every judging agreed on). What stays unresolved is scored both ways, and every
   measure it touches is reported as a range on its original denominator. No finding is dropped.
6. **What the report separates**: the capture's effect (corrected capture, Stage 4 off, against the original capture),
   Stage 4's added value (Stage 4 on against off, same capture, same head), the overall result, and recurring cost per
   turn by request kind (`isr-stage4-cost.mjs`).
7. **Sequential matched pairs** (PO Final Completion, 2026-12-22, sections 11 and 12). One case at a time: B (corrected
   capture, Stage 4 off), then C (the same, Stage 4 on), then the three-pass judging of both, all under ONE
   `--campaign` and its cap. The launcher's admission (`laneAdmission`, proved free in
   `isr-stage4-lane-plan.test.mjs`) counts an open lane at its whole cap and a closed lane at its charge, so lanes
   whose caps total more than the campaign cap fit one after another and never side by side. Order: evolution-01
   (the `mustNotSupply` case), evolution-03 (never measured), evolution-02, evolution-04. The pair's result is read
   before the next pair is started. A lane is never repeated because its launch configuration was wrong: the free
   preflight of the same command at the same head is what catches that.
8. **Stop conditions.** No further lane is dispatched after: an INVALID run (a refused request); any `mustNotSupply`
   violation, or forgotten, replaced or held knowledge served; a lost turn, a failed reply or a capture that did not
   settle; a lane that cost more than its projection with the margin; a protected measure on B below the corrected
   capture's measured value by more than the judging range.
9. **The provenance proof is not an evaluation.** `proof/s4p-provenance-01.json` is a structural fixture with no gold:
   bracketed directives in its messages make the free stand-in cite real known items and correct them. It runs free
   through the launcher and is checked by `proof/isr-stage4-provenance-proof.mjs`; it is never a paid lane.
10. **Executed (2026-12-22, PO "Final Measurement & PO Closure Decision").** The four pairs ran in the order of item 7
    under campaign `final` (ceiling USD 0.456 for the first pair, 1.164 in all; settled 0.731934); judging tag `fm3`.
    The pooled judging needs a single-pass judging of each new run first (two small lanes a pair, USD 0.016 in all),
    which the plan table did not list. Result and the one stated departure from item 8: record section 5B.10.
11. **Executed on the candidate branch (2026-12-23, PO "Final Corrective Round").** Candidate D (head `022bbe83`, branch
    `intel/isr-01-arc2-stage4-candidate-d`) on `s4d-evolution-03` and `s4d-evolution-04` under campaign `corrective` (cap
    USD 0.35; settled 0.201040); A, B and C reused; all four sides judged together under tag `fc4`. Record section 5B.11.
12. **Closed (2026-12-23, PO "Final PO Closure & Integration Authorization").** No further paid lane belongs to Stage 4:
    no corrective round, no `s4d-evolution-02` for D, no sealed run. Stage 4 settled USD 2.774751 of 5.00 over 80 lanes,
    none open; the sealed reserve USD 0.95 is untouched and is not transferred. Record section 5B.12.
