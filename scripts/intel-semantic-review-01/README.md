# INTEL-SEMANTIC-REVIEW-01 harness (operator-only; never a CI step)

**The standard (Product Owner, 2026-12-24): the unified Reply, Read and Reflect.** `node scripts/intel-semantic-review-01/stage4/isr-stage4-launch.mjs --case=<abs case.json>`, with no architecture named, runs it: `standard/andeel-standard.cjs` states it once, and the runner refuses the first message unless every line of it holds (`activation.json` in the run). `standard/andeel-standard-report.mjs --run=<dir>` counts what each capability did. An older architecture runs only when it is asked for by name, to compare or to diagnose.

**Stage 6A (0304, 2026-12-24): there is one path.** `isr-launch.mjs`, `isr-batch.mjs`, `isr-stage2-active-path.mjs`, `isr-w-dryrun.mjs` and the capture's scripts under `scripts/ctkl-01` and `scripts/s8a-03` start passes that no longer exist in this checkout. Their stored runs stay readable; to run one again as it was, check out the tag `andeel-recovery-unified-pre-6a1`.

Each script documents itself in its header. Stage 2 additions:

- `node scripts/intel-semantic-review-01/isr-stage2-active-path.mjs [--template=isr_tpl_s2] [--db-port=55640]` - the FREE end-to-end Stage 2 ACTIVE path through the real Nest application (simulated provider, controlled fixtures under `fixtures/`, case `cases/stage2-active-path.json`): an ACTIVE person, a LEGACY control, two provider-failure runs and a simulated call; asserts what the databases hold and writes `report.json` under `runs\simulated\stage2-active-path\<stamp>`. Zero cost, no network.
- `--stage2=active` on `isr-launch.mjs` / `isr-batch.mjs` - the same replay with the person ACTIVE for INTERPRETATION + CONSOLIDATION + RECONCILIATION and the application's consolidation worker ON (the code path of a paid Stage 2 run). `--fixtures=<abs module>` is for `--simulated` only.
- `isr-call-harness.ts --stage2=active` - one opt-in ACTIVE call scenario (`S2A`); the default `C1..C7` set is unchanged.
- `isr-call-harness.ts --stage2=reconcile` - seven opt-in calls (`RC1..RC5`, controls `RCL1`, `RCL0`) with the real provisional attention lane over a controlled evaluator: the live reading of the third line differs from the durable one, so the settlement opens a reconciliation item. The harness stops there (items OPEN, work PENDING).
- `isr-launch.mjs --simulated --stage2=active --drain=consolidation --template=<the calls' isr_* database> --case=<abs cases/stage2-drain.json> --fixtures=<abs fixtures/stage2-reconciliation.cjs>` - boots the application over a COPY of that database and lets its own consolidation worker decide every item (one verdict per scenario, a STALE refusal included). `isr-stage2-active-path.mjs` runs both and asserts the result in the databases (checks `RC-00..RC-08`).
- `--episode-close=silence [--episode-silence-ms=<60000..>]` on `isr-launch.mjs` / `isr-batch.mjs` (ACTIVE only) - after the last turn of each conversation the runner waits the REAL episode silence on the real clock and then waits for the PRODUCT's own offer (D-4: the consolidation worker's scan asks `server_consolidation_ended_conversations_v1` and takes each answer through the 0240 reader and the 0271 enqueue; the runner calls nothing of the application and writes no row), so `EPISODE` consolidation runs by the product's trigger and is counted (`summary.json` `episodeClose` with `how: REAL_SILENCE_THEN_PRODUCT_SCAN`, `offeredByProduct`, `offerMs`; `understanding.json` `stage2.consolidationWork`). Without it a replay simply does not wait long enough to cross an episode boundary. `--episode-silence-ms` sets the application's own tunable through its operator act on the disposable database; absent, the configured 300 000 ms is waited (five minutes per conversation).
- `node scripts/intel-semantic-review-01/isr-cost-by-responsibility.mjs <run dir | batch out-root> [--out=<file.json>]` - requests, tokens, USD and latency p50 / p95 per responsibility (SEGMENTATION, INTERPRETATION, CONSOLIDATION, LEGACY_JUDGES, REPLY, EMBEDDINGS) from the runs' `calls.json`; asks no provider.

## The preflight rule (Product Owner, 2026-12-18)

No paid request is sent unless a free end-to-end preflight of **that exact command** has passed.

1. Write the `isr-batch.mjs` command you intend to pay for. Run it through the preflight first, with the same options and **without** `--paid` / `--confirm-cap-usd`:
   `node scripts/intel-semantic-review-01/isr-preflight.mjs --label=<l> --cases=<dev dir> [--only=<ids>] --lanes=<n> --lane-cap-usd=<x> --case-ceiling-usd=<x> --template=<isr_tpl> --db-port=55640 --out-root=<abs> [--stage2=active] [--profile=topic-only] [--episode-close=silence [--episode-silence-ms=<n>]]`
2. The preflight runs that command through the same runner (`isr-batch.mjs` -> `isr-launch.mjs` -> `isr-replay.ts`) in simulated mode on one case of the selection, three times (as it is; under a tiny lane cap; under a tiny per-case ceiling), and asserts **from the artefacts**, not from the arguments: the architecture executed, the profile executed, the responsibility modes in the run database, the provider roles that issued requests, that the consolidation worker ran, the episode boundary (when asked), the guard armed with the stated cap and ceiling, both refusals, the cumulative USD 30.00 cap over every paid state, the paid states untouched, a development set (a holdout selection fails without being opened), the head, a clean tree, and the template (migration files at head, a probe of the newest migration's objects, a schema fingerprint - the database keeps no migration ledger).
3. It writes the content-free record `spend\lanes\<label>.preflight.json`. `isr-batch.mjs --paid` and every `isr-launch.mjs --paid` (the judge included: `isr-preflight.mjs --judge ...`, record `<label>.judge-preflight.json`) refuse - before the key is read - unless that record **passes** and its command hash, head and template fingerprint are the paid command's. Change one option, commit, or rebuild the template, and the preflight must be run again.
4. Options are read strictly everywhere (`isr-batch.mjs`, `isr-launch.mjs`, `isr-score.mjs`, `isr-preflight.mjs`): an unreadable, unknown or repeated option is refused; nothing is ever silently ignored.
5. A preflight costs nothing and proves the path, not the quality: its answers are stand-ins.

`node --test scripts/intel-semantic-review-01/isr-preflight.test.mjs` proves the rule without a provider or a network.

## Topic-only profile (`--profile=topic-only`; default `integrated`)

A low-cost option for iterating on topic interpretation and consolidation. **It never substitutes for integrated acceptance**: no threshold, baseline comparison or go / no-go rests on a topic-only run.

- **What runs:** segmentation, the unified interpretation, consolidation (item, topic, episode), reconciliation and the reply. Needs `--stage2=active`.
- **What is switched off** (about 90% of an ACTIVE run's spend in Step A - the `OTHER` row of the cost table):
  - the personal-understanding capture (`PERSONAL_UNDERSTANDING_CAPTURE`) - by the **harness composition**: the application is composed without `PersonalUnderstandingCaptureService`, which the post-response dispatcher declares optional. There is no application switch for it (its only stop is `CONSOLIDATION` in `HELD`, which also holds Stage 2's consolidation), so this is not a state the product can be configured into;
  - the Reading formation path (`HYPOTHESIS_EVIDENCE_ASSOCIATION`, `HYPOTHESIS_INTENT_EXTRACTION`, `HYPOTHESIS_CANDIDATE_GENERATION`, with updates, information gaps and confidence) - by the application's own switch: the person's `READING_FORMATION` responsibility is put in `HELD` (`operator_set_activation_mode_v1`).
  A disabled role that issues a request anyway fails the run.
- **What it measures:** topic discovery, false and duplicate topics, absorption, returns, attribution, names (A1-T1..T6, A1-A1, A1-G3, A1-N1), outcomes, and the cost / latency of segmentation, interpretation and consolidation.
- **What it cannot measure** (reported as `NOT_MEASURED_TOPIC_ONLY`, never as zero or a pass): same-conversation knowledge (A1-K1), Memories formed, Readings, and anything that depends on a Memory or a Reading. Reply latency and reply cost are those of a reply with less context; the total is not the cost of the product.
- **What disabling changes elsewhere** (read from the code; the full text is stamped in every artefact as `limitations`): the reply's foreground context loses the Memories the capture would have formed and every Reading (the Memory and Hypothesis sources of the foreground gatherer, the meaning door over the Reading index, the information gaps), so replies may differ. The interpretation and the consolidation read no Memory and no Reading directly, but they do read QANDEEL's reply units, so a topic, a strand or an attribution that rests on a reply may differ from the integrated run. `READING_FORMATION` in `HELD` leaves content-free `EVIDENCE_OWED` decision records.
- **Stamps and separation:** `started.json`, `summary.json`, the batch log, the preflight record, the score, the judge output and the cost table carry `profile`, `acceptanceGrade`, `disabled` and `limitations`. `isr-score.mjs` and `isr-cost-by-responsibility.mjs` refuse to put runs of different profiles in one table unless `--allow-mixed-profiles` is given (each profile is then reported apart and the common table is marked not comparable); `isr-batch.mjs` refuses an `--out-root` that already holds runs of another architecture or profile; `isr-judge.mjs` skips A1-K1 for topic-only cases.

## Call turns and word confidence (P-6, Product Owner 2026-12-18)

"Preserve genuine word-confidence evidence in the evaluation harness. Do not fabricate confidence values or introduce case-specific corrections."

- **What the replay does (`isr-replay.ts`, `--stage2=active` only).** A `SPOKEN_CALL` turn whose case file carries its own `asr.words` (every word with a confidence in [0, 1], the words being the turn's text) enters the product at the recognition boundary of a voice message: the words and **their** confidences become a READY note, the production builder (`buildHeardWordMap`) builds the hearing map, the production server function (`server_record_heard_word_map_v1`) records it and the production commit (`VoiceNotesService.commitTurn`) runs. Which units are doubtful is decided by the product alone (rule `UNIT_HEARING_V1`: 0239 / 0272 / 0275); the harness holds no threshold, no rule, no case id and no word list.
- **Why not "as written with confidence".** The product records a hearing map only for a turn with a voice source and summarises hearing only for heard-speech units; a written turn can carry none.
- **What it is not.** It is not the live call path (connection, realtime recogniser, the call's reply, the call analysis worker - `isr-call-harness.ts` drives that, with a stand-in reply). The units are `VOICE_NOTE` units and the reply is a voice message's. The word clock (start / end) is the harness's, since a case has no audio: it weighs only the note's band, never a unit's hearing.
- **How it is recorded.** `turns.json`: `modalityApproximation` is `CALL_TURN_AS_VOICE_MESSAGE_WITH_RECOGNISER_CONFIDENCE` (with `wordConfidences`, the count carried), `CALL_TURN_AS_VOICE_MESSAGE_HEARING_MAP_NOT_RECORDED` (the product refused the map), or `CALL_TURN_AS_WRITTEN` with `asWrittenReason` (a LEGACY replay, no words, a word without a confidence, ...): such a turn carries no confidence at all. `summary.json`: `callTurns` (per value), `callTurnsAsWritten`, `callTurnsWithRecogniserConfidence`, and `hearing` (turns that carried confidences, the product's hearing maps, units with a hearing summary, `hearingDoubtfulUnits`, and the doubtful units the product's own provider requests showed, per role). `understanding.json`: `hearingMaps`, `unitHearing` (numbers only). `isr-score.mjs` carries `callTurnsWithRecogniserConfidence` and `hearingDoubtfulUnits` (`NOT_RECORDED_BY_EVERY_RUN` for runs made before this).
- **Comparability.** Stage 2 runs made before this delivered every call turn as written (person units `TEXT`, no hearing); a run made after it is not like-for-like with them on call cases.

## Stage 3 — Knowledge Stewardship evaluation (lane C: WP3.0, WP3.4, WP3.5)

The Stage 3 contract's measures (§3.1) are ADDED next to the existing ones. Every earlier key of `isr-score.mjs` and its value
are unchanged: the shared mapping moved into `isr-stage3-measures.mjs` (`mapCase`) as it was. A Stage 3 measure that the
run did not record reads `NOT_RECORDED`, never zero.

- **`isr-stage3-dump.cjs`**: the content-free ledger read that `isr-replay.ts` writes as `understanding.json` → `stage3`
  (`ISR01_STAGE3_DUMP_V1`). It holds the revisions (ids, kinds, authors, threads, units, `committed_at`, `detached`, the act),
  the status of each topic now (`understanding_status_at_v1`), unit times, episodes and alias times. Contract amendment 1:
  a detachment is a `REATTRIBUTION` with `detached = true` (0272). Contract amendment 2: an act is NOT a ledger column. The
  dump joins `cognition_private.understanding_act_revisions` (0281) on `revision_id` and takes the act's id, kind and
  author from that membership row. Before 0281 an act is the evidence item its revisions share, else the single revision.
- **`isr-stage3-measures.mjs`** (pure) and **`isr-score-stage3.mjs`** (per case and aggregate). The keys and where they come from:

  - `A1-T3c` is A1-T3 over the topics that were CREATED. `A1-T3p` uses the topics in force now.
  - `A1-T3v` is how long a duplicate stays visible (units, minutes) and what ended it. `A1-T3l` counts the episodes to the
    ending act.
  - `A1-C1` and `A1-C2` count stewardship removals: supported ones and wrong ones (the `separate` pairs are named).
  - `A1-C3` is reinstatement exactness: the run's half here, and the drills' half through `--drills=<isr-drills report>`.
  - `A1-S1` counts acts overturned by stewardship or the person. A self-reversal with no person unit between counts as a
    DEFECT.
  - `A1-S2` is related-but-distinct topics kept distinct.
  - `A1-NC1` and `A1-NC2` cover natural corrections (below).
  - The cost line is STEWARDSHIP USD per closed episode, with the 0.005 stop line.
  - The K3 split is text vs call. `--baseline=<earlier score>` adds the +5 % deltas.

### `expected.topicCorrections` (A1-NC1 / NC2), optional

`expected.corrections` already exists in the development cases, with another meaning: knowledge corrections (RENAME,
MOVE_PLAN, …). The natural TOPIC corrections are therefore a separate block:

```json
"topicCorrections": [
  { "turn": "<case turn id>", "kind": "SAME_AS|NOT_A_TOPIC|NOT_PART_OF|BELONGS_TO|CALL_IT|SEPARATE", "intended": true,
    "topics": ["<reference topic ref>", "..."], "confirmTurn": "<turn id, when a confirmation is expected>" },
  { "turn": "<case turn id>", "kind": "SAME_AS", "intended": false }
]
```

- `intended: true` is a correction the person means. It is found when a PERSON act made inside the conversation (its
  revisions carry a source unit of that turn, or of `confirmTurn`) has the same kind and touches one of `topics` (`CALL_IT`
  also counts a person alias created during that turn).
- `intended: false` is a NEGATIVE entry: a turn that only sounds like a correction. Any applied act on it is a false
  correction (A1-NC2, critical).
- With 0281, the kind is read from the act's kind (MERGE→SAME_AS, RETIRE→NOT_A_TOPIC, DETACH→NOT_PART_OF, MOVE→BELONGS_TO,
  RENAME→CALL_IT, SPLIT→SEPARATE). Before 0281 it is inferred from the revisions.
- The synthetic fixture is `validation\dev\NC\nc-synthetic-01.json`. Related-but-distinct pairs for A1-S2 reuse the existing
  `expected.separate` pairs.

### The W dry run (`isr-w-dryrun.mjs`, A1-C4 / A1-C5)

`--source-run` names a kept run (W: `runs\B0v\W\<stamp>-w-world`). `--reference` names its case.

1. A read-only digest of the source.
2. `CREATE DATABASE <isr_wd…> TEMPLATE <source>`, a byte copy.
3. The migrations that the run's head lacked are applied to the COPY.
4. STEWARDSHIP is set ACTIVE in the copy only. INTERPRETATION is also set ACTIVE with `--interpretation-active`, which a
   SPLIT on the marked path needs.
5. A before snapshot.
6. Stewardship ONLY (`isr-stewardship-run.ts` under `isr-guard.cjs`).
7. An after snapshot, then `wRepair` (A1-C4 / C5) and C1 / C2 / S1 on the copy.
8. The source digest again (`sourceUntouched`). The copy is dropped unless `--keep-copy`.

The report (`ISR01_W_DRYRUN_V1`) holds ids, kinds, counts and digests only.

**Lane A's entry (the interface).** The module `apps/api/src/interpretation/stewardship/stewardship.evaluation-entry.ts`
(`ISR_STEWARDSHIP_ENTRY` overrides it) exports:

```
runStewardshipForEvaluation({ app, userId, trigger: 'EVALUATION_DRY_RUN' })
  -> { signals, proposals, acts: [{ kind, outcome, reasonCode }] }
```

`app` is the composed Nest application. The STEWARDSHIP role's requests go through the Model Router under the guard. Its
structured format must be named `stewardship`: the role tag is the format name.

- Without that entry, a paid run refuses (`STEWARDSHIP_ENTRY_ABSENT`).
- `--simulated --plan=none|oracle|<file>` (`ISR01_STEWARDSHIP_PLAN_V1`, acts `{kind: MERGE|RETIRE, threadId, intoThreadId,
  evidenceCuId}`) gives CONTROLLED answers. The act writer (0281) writes them when present; otherwise the grounded writer
  (0272) writes the kind revision only.
- `--paid` needs `isr-preflight.mjs --tool=w-dryrun` (profile `stewardship-only`, record `<label>.w-dryrun-preflight.json`).
  Its assertions include ARCHITECTURE_EXECUTED (adapter LANE_A_ENTRY), RESPONSIBILITY_MODES, SOURCE_UNTOUCHED and
  PROVIDER_ROLES (STEWARDSHIP only). The batch preflight's 16 assertions are unchanged.

### The live-call evaluation (`isr-call-harness.ts --stage3=live --segments=<file>`, WP3.5)

The harness drives timed recogniser segments (`ISR01_CALL_SEGMENTS_V1`, for example `cases/stage3-call-segments.json`)
through the in-process live call path.

**Segment fields.** `{id, text, startMs, endMs, ref, durable, live, answer?}`:

- `ref` is the reference topic key.
- `durable` is the controlled durable reading.
- `live` is the controlled live attention reading.
- `answer` is the RECONCILIATION verdict. The default is `REFERENCE`, the verdict that makes `ref` true.

**How it runs.** The application's ConsolidationWorker runs in process during the call. A sampler records, with
timestamps, the topics in force, the current attribution and the reconciling revisions.

**What it reports (`stage3`).**

- A1-L1: agreement with the reference where live ≠ durable.
- A1-L2: late corrections committed before END.
- A1-L3: p50 / p95 from a revision's `committed_at` to the first sample that shows it.
- A1-K2: first-half topics visible during the call.
- A1-L4 stays `INVARIANT_TEST`.

The report is stamped `composition: CONTROLLED`, `mode: provider-free`. `--paid` is refused by the harness in every
composition: a paid call is the guard's mode, launched only by `isr-call-live.mjs`.

**The real composition (`--composition=real`, Stage 3 WP3.5 live-call composition).** The same call with the call's
understanding on the real Model Router bindings, composed by the application itself (AppModule, as `isr-replay.ts` composes
it):

- the durable establishment: the application's `ConversationSemanticEstablishmentService` (segmentation, the unified
  interpretation with its retrieval), its `DatabaseBackgroundPermitGate` and claim bound, in a `CallAnalysisWorker` composed
  as `call-analysis-worker.host.ts` composes it (the application's own host is off, `LIVE_CALL_ANALYSIS_WORKER=off`);
- the live attention lane: the application's `LIVE_CALL_ATTENTION` (`LIVE_CALL_PROVISIONAL_ATTENTION=ON`) and its settlement;
- consolidation and reconciliation: a `ConsolidationWorker` composed as its host composes it (`brainConsolidationBinding`),
  drained on the sampler's tick.

Stand-ins, by design: the recogniser (each segment's timed final with the case's own word confidences), ANDEEL's reply,
the Safety of an ended call, synthesis, the socket and the object store. The application's post-response lanes (capture,
Reading formation, index embeddings) run on the call's turns as production composes them. Nothing of the product changes.

It runs only under `isr-guard.cjs` and writes, beside the report, `calls.json` (every request with its role, the structured
format's name: CU_SEGMENTATION, INTERPRETATION, LIVE_ATTENTION, CONSOLIDATION, ...) and `summary.json`. Its segments carry no
controlled reading. The measures are read from what the product recorded: a disputed unit is a person unit of a USER-track
reconciliation item, its reference the label of its segment, a topic's reference key the one most of its evidence carries.
What a run cannot determine reads `NOT_RECORDED`, never zero. The report is stamped `composition: REAL_MODELS` and the
guard's mode.

- `isr-call-segments.mjs --case=<abs> --out=<abs outside the repo>` converts the SPOKEN_CALL turns of an ISR01_CASE_V1 case:
  `ref` from the expected labels (lower-cased; `labels` when a turn has several), `words` from `asr.words` with their
  confidences on the replay's word clock, no `durable` / `live` / `answer`, no topic name or gist. A holdout case is refused
  before it is opened unless `--holdout`; then it is written only under the holdout and only counts are printed.
- `isr-call-live.mjs --simulated|--paid --label --segments --template --out-root [--lane-cap-usd --state-dir] --ceiling-usd`
  clones the template (`${ISR_CLONE_PREFIX:-isr_cl}{s|p}<stamp>_<hex>`), runs the harness under the guard (simulated: the
  stand-in transport, the acceptance stand-ins and the harness's own `live_attention` / `interpretation` / `consolidation`
  stand-ins) and drops the clone.
- `--paid` needs `isr-preflight.mjs --tool=call-live` with the same options (profile `call-live-real`, record
  `<label>.call-live-preflight.json`): the command simulated under a tiny lane cap, a tiny ceiling and as it is. Its
  assertions (`evaluateCallLivePreflight`) include ARCHITECTURE_EXECUTED (application-composed parts), RESPONSIBILITY_MODES,
  PROVIDER_ROLES (the four call roles present; no reply, legacy judge or stewardship request), both refusals, the cumulative
  cap, the segments' content hash, the head, a clean tree and the template's fingerprint. The paid launcher refuses before
  the key without a passing record. A holdout call cannot be preflighted (it is never opened): the record fails.

`isr-launch.mjs` / `isr-batch.mjs --stewardship=active` (needs `--stage2=active`) sets STEWARDSHIP ACTIVE for the replayed
person and adds it to the command only when given, so every existing command hash is unchanged.
