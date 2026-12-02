# QANDEEL INTEL-RECOVERY-01 — Intelligence Recovery: Implementation Record v1

**Task (2026-12-02):** `INTEL-RECOVERY-01` — **DELIVERED, WITH THE PRODUCT OWNER'S APPROVED COMPLETION ROUND (C1 – C5, §10) AND ITS FINAL CORRECTION & CI DISPOSITION (§11), AND THE PRODUCT OWNER'S FINAL DECISIONS & COMPLETION (D1 – D4, §12) — CANDIDATE FOR REVIEW — NOT MERGED — NOT CLOSED.** The second
task of the Product Owner's `RECOVERY-01` roadmap. One pull request, presented for ChatGPT's review and the Product
Owner's explicit merge decision; no automatic merge is authorized. Nothing here deploys, hosts or opens a gate, and
nothing here declares production readiness: every proof is synthetic or against a disposable PostgreSQL 17.
Migration `0210` (next free `0211`).

**Its controlled amendment:**
[`QANDEEL_INTEL_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0.md`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_INTEL_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0.md)
(CANDIDATE; it binds only when this task's pull request merges). The amendment states the rules; this record gives the
implementation and the evidence.

---

## 1. Position and authority

- **`RECOVERY-01` (Product Owner, 2026-12-01):** 1 REPLAY — `REPLAY-RECOVERY-01`, **merged** through PR #422 as
  `2dd88a2d` (reconciled in this change, §8); 2 INTEL — this task, **active**; 3 MAP, 4 VOICE, 5 IDENTITY & PREFERENCES —
  not started; 6 `QANDEEL-REAL-EXPERIENCE-02` — pending.
- **`QANDEEL-REAL-EXPERIENCE-01` stays FAILED — NOT ACCEPTED BY THE PRODUCT OWNER.** Its database (`qre1`), recordings and
  evidence are untouched. No private QRE conversation content was read, and no paid diagnostic experiment was run.
- **Authority:** the Product Owner's "INTEL-RECOVERY-01 — QANDEEL Intelligence Recovery" authorization (2026-12-02). It
  consolidates RP-1, RP-6, the intelligence parts of RP-5 and `INTEL-SEMANTIC-REVIEW-01`. It inherits the QRE-01
  investigation (`E:/QANDEEL_REPORTS/QANDEEL-REAL-EXPERIENCE-01/investigation/`, outside the repository): H-3, O-2, P1,
  P9, P10, P16 and the knowledge-formation causes of P14.
- **Out of scope, untouched:** provider migration, Replay, World visuals, audio, the identity catalog (P11), preference
  implementation (P12), Stage 9 commercial integration (`QAN-BL-INTEL-08`).
- **Baseline:** `main` `2dd88a2d`; branch `intel/intel-recovery-01`.

## 2. Restriction review (intelligence freedom)

Each restriction met on the analysis path was reviewed against one question: does it protect Safety, privacy,
authorization, isolation, data integrity or chronology, or does it decide meaning?

| Restriction | Kind | Disposition |
|---|---|---|
| One element-level slip rejects the whole focus unit | meaning (shape used as authority) | **Withdrawn** — repaired with content-free codes (R-1) |
| START needs a model-marked `RESOLVED` grounding (H-3) | meaning (marking convention) | **Withdrawn** — the exact excerpt becomes the new reference (R-1) |
| Identity-free continuation only for the current focus, every mention `RESOLVED` (`0066`) | meaning | **Withdrawn** in SQL (`0210`) (R-1) |
| Identities only from server allowlists; exact excerpts; CU-10 cardinality; no second focus for one identity | grounding / integrity | **Kept** |
| Unusable segmentation answer refuses the exchange | meaning (shape) | **Withdrawn** — whole-turn unit (R-1) |
| Unusable Thread proposal refuses the exchange | meaning (shape) | **Withdrawn** — held, asked again (R-1) |
| SQL Thread-promotion rules (`0068` / `0070`) | data integrity | **Kept** |
| Every rejection reported as `PROVIDER_UNAVAILABLE`, PARKED forever | failure handling | **Replaced** by classes and a terminal state (R-2) |
| Regex trigger classifier gates hypothesis eligibility (P9) | meaning (keywords) | **Retired**; the Intent model judges (R-5) |
| Memory command turns kept out of hypothesis work | data integrity (a command's words are not the person's material) | **Kept**, now structural (R-5) |
| LOW ASR band skips hypothesis work | transcription reliability, not meaning | **Kept**; the skip is now named |
| Earlier unanswered words merged into the current call message (O-2) | meaning (intent) | **Replaced** by labelled earlier context (R-6) |
| Per-evaluation values inside the attention / focus schemas | efficiency only | **Removed** (R-7) |
| `0191` daily attempt budget (2000) | spend safety net | **Kept unchanged**, flagged (§7, `QAN-BL-INTEL-08`) |

No new restrictive rule replaces a withdrawn one.

## 3. What changed (five implementation commits, then the re-anchor and closing commits)

1. **`4427c59c` — focus normalisation.** `validateFocusResolutionProposal` repairs element-level problems and rejects
   only a non-proposal envelope. The evaluator re-asks once structurally, then returns UNCERTAIN with its cause; it also
   has a `PROVIDER_FREE` mode. `readFocusResolutionProposal` (provider-neutral) supersedes the DeepSeek adapter's
   exact-key parser, which is retired and guarded. Focus prompt `focus-resolution-anchored-v2` covers Egyptian Arabic,
   corrections, current versus historical intent, introductions and implicit references, with a static schema and
   stable-first data.
2. **`91d3922e` — recovery, ordering, diagnostics (`0210`).** Whole-turn segmentation recovery; held Thread proposals;
   provider-neutral failure classes with the provider code carried on every rejection; the worker's three paid attempts
   then provider-free completion; written-path provider-free completion for `INTERNAL` / `STALE`; the P16 deferral;
   content-free diagnostics and the failure-class read.
3. **`b34bb0bf` — P9.** The trigger classification service is deleted, with a supersession guard test. The Intent model
   judges reflective intent (`{"reflectiveIntent": false}` → `NO_REFLECTIVE_INTENT`). Memory command turns are excluded
   structurally (`server_read_turn_is_memory_command_v1`), and skip stages are readable.
4. **`8c98266c` — P10 and O-2.** A static attention schema (prompt v6, layout only) and labelled earlier context in the
   call fold.
5. **`bc0062e6` — evidence.** Provider-interchangeability scenarios and the free before/after efficiency script.

**Migration `0210`** (`database/migrations/0210_intel_recovery_01_v1.sql`, generated from its origin statement plus
the declared edit in `database/intel-recovery-0210-substitutions.mjs`):
- the forward-replaced focus writer;
- the EXCHANGE half CHECK;
- `server_defer_text_exchange_to_analysis_order_v1`;
- `voice_private.semantic_analysis_diagnostics`, with its writer and failure-class read;
- `server_read_turn_is_memory_command_v1`;
- postgres ownership with `service_role`-only EXECUTE, and a deploy guard.

## 4. The 42 skipped eligibility evaluations and the zero hypotheses (P9, P14)

QRE-01 recorded 42 post-response executions SKIPPED at the single stage `ELIGIBILITY`. The database could not say
whether the regex gate or the LOW-band gate fired, because both wrote the same stage and no sub-reason was persisted.
Attributing each of the 42 further would need the turns' text, which is private QRE content this task may not read.
None was read.

What the code shows:
- The regex classifier refused any phrasing it did not list, Egyptian Arabic among them, before any model saw it.
- Nothing in the post-response lane read the semantic chain, so P9 was independent of P1.
- The zero hypotheses and the single-body map (P14) follow from that refusal and from the P1 stall.

The task removes the cause, not the symptom. Eligibility is structural, the model judges reflective intent and may
decline, and every skip now persists its reason. Knowledge is not forced: an ordinary message is answered "no
reflective intent", and no Hypothesis work follows.

## 5. Re-anchored tests (each reviewed; each names the withdrawn rule)

| Test | Previous pin | New pin |
|---|---|---|
| `focus-resolution-validator.spec.ts`, `deepseek-focus-resolution.provider.spec.ts` (fixture 24), `conversation-focus-establishment.service.spec.ts` case 24 | whole-unit refusal on an element slip / non-RESOLVED grounding | repaired, with repair codes |
| `conversation-unit-commitment.service.spec.ts` "fail-closed outage, whole-turn recovery" | unusable answer refuses | whole-turn unit |
| `conversation-thread-lifecycle-establishment.service.spec.ts` case 91 | unusable proposal refuses | HELD, the nomination commits once |
| `call-analysis.worker.spec.ts` "never skips…" | every failure `PROVIDER_UNAVAILABLE` | the neutral class |
| `hypothesis-generation-eligibility.service.spec.ts` (rewritten) | classifier NO_TRIGGER / AMBIGUOUS → not eligible | structural rules only; supersession guard |
| `background-intelligence-enrichment.service.spec.ts` | "uses the shared trigger classifier" | any phrasing, Egyptian Arabic included, reaches the model |
| `post-response-intelligence-dispatcher.service.spec.ts` (20 stage pins) | `ELIGIBILITY` | `ELIGIBILITY_<reason>` |
| `memory-control-words-answer.route.spec.ts` | `…/ELIGIBILITY` by the keyword gate | `…/ELIGIBILITY_COMMAND_TURN` (structural); an ordinary statement now reaches the Intent judgement |
| `deepseek-hypothesis-intent-extraction.provider.spec.ts` | three-field answer only | `reflectiveIntent` judged first |
| `verify-migration-0066.mjs` (ambiguous continuation, non-current return) | refused | accepted after `0210` |
| `verify-migration-0191.mjs` T0a | EXCHANGE CHECK text | the `0210` CHECK |
| `verify-migration-0194/0195/0196/0207.mjs` | migration tail | tail includes `0210` |

**Static contracts** (each assertion carries a `RE-ANCHORED by INTEL-RECOVERY-01` comment that names the amendment
provision and the withdrawn pin):

| Contract | Previous pin | New pin |
|---|---|---|
| `reference-attention-focus-evaluator-contract` | the adapter's exact-key `parseProposal`, a per-request schema with a per-request occurrence maximum, a validator `switch` that refused, `EXISTING_FOCUS_CONTINUITY_REQUIRED`, an evaluator that never constructs an attention value | the provider-neutral reader (fail-closed on a non-object, provider-free), one fixed `FOCUS_RESOLUTION_SCHEMA`, occurrence bounded by the code-point mapper, repair to `UNRESOLVED`, `START_CONVERTED_TO_ATTEND`, exactly one uncertain value (`NO_INDEPENDENT_FOCUS` / `UNRESOLVED_ATTENTION`), `evaluateOne(…, mode)`, the H-3 duplicate-identity guard as the only `referenceHandles.some(` |
| `effective-live-focus-final-semantic-chain-cutover-contract` | live-focus file/spec lists, RPC count, `establishExchange` signature | adds `semantic-failure-class`, the defer and diagnostics RPCs (7), the `SemanticEstablishmentOptions` signature, the diagnostics `'FAILED'` strip |
| `thread-lifecycle-cross-session-continuity-contract` | an unusable continuity proposal refused | HELD (no Thread action); only `DISTINCT_NEW` reaches the frozen B2a evaluator |
| `s8b-05-live-call-contract` | migration tail `slice(-21)` ending at `0209` | `slice(-22)` with `0210` |
| `committed-conversational-unit-activation-boundary-contract` | the live-focus runtime file list | adds `semantic-failure-class.spec.ts` (the supersession guard in the DeepSeek focus spec now uses a static import, so the no-dynamic-load rule is unchanged) |
| Blob pins: `ai-cost-01-…`, `canonical-home-placement-engine`, `durable-thread-home-same-sp-substrate`, `thread-lifecycle-cross-session-continuity`, `thread-runtime-integration-readiness` (tests/), and `conversation-focus-runtime-integration-readiness-v1`, `durable-thread-home-same-sp-substrate-v1`, `thread-runtime-integration-readiness-v1` (database/tests/) | the pre-recovery git blob of a file this task changed | the new blob, with the changed file named inline |

## 6. Verification

All of it is synthetic or local; none of it is a production-readiness claim.

**API tests.**
- `npx tsc --noEmit` is clean.
- The full API jest suite: 357 / 357 suites (§6.1).
- New INTEL-RECOVERY-01 scenarios:
  - Egyptian Arabic reaching the Intent judgement;
  - implicit references and corrections in the focus prompt and normaliser;
  - deterministic-rejection recovery (worker provider-free completion; written-path completion);
  - typed/spoken ordering (deferral);
  - provider interchangeability: four semantic ports behave identically for every neutral code, and the neutral
    modules import no provider adapter;
  - diagnostics hold codes only.

**Database (PostgreSQL 17, disposable `:55501`).**
- `verify-migration-0210` 12 / 12: catalogue, ordering, live-call refusal, foreign and uncompleted exchanges,
  diagnostics ownership and CHECKs, erasure, and the T3 command-turn read.
- The re-anchored verifiers 0066, 0191, 0194, 0195, 0196, 0207 and 0209 PASS, as do 0128, 0152 and 0173.
- Full verifier sweep: 200 PASS; 3 FAIL:
  - `0130` — the known Windows-clock grace assertion, already listed as environmental in the S8B-07 record §23.23;
  - `0133` — `psql` not installed locally;
  - `0210` — run while its file was being extended; it passes on the rerun above.

**Governance.** `npm run test:task-closure-governance-contract`: 25 / 25 (§6.1).

**iOS (BG-10).** This is a pure backend change. The impact assessment: no mobile file, route, controller or DTO changed;
only two route specs did. Every client-visible response shape is unchanged. A written exchange's reply is unaffected,
because deferral only moves its analysis. iOS-facing contract compatibility holds by construction, so no simulator
journey is affected. **iOS simulator interaction: NOT TESTED (not applicable: no mobile-facing change).**

### 6.1 Results at hand-off

All on the final tree of this pull request, run locally on 2026-12-02:

- `npx tsc --noEmit -p tsconfig.json` (apps/api): clean.
- Full API jest: **357 / 357 suites; 8 004 passed, 1 skipped** (a pre-existing conditional `describe`), 0 failed.
- The affected suites rerun after the last change (conversational-focus, live-focus, live-analysis): 19 / 19 suites, 263 / 263.
- `npm run test:database`: 1 358 / 1 358.
- Static contracts: every re-anchored contract and every repository-mirror meta-test, 16 files, **312 / 312**. Before the
  re-anchors, 15 failed on this branch, against 0 on `main`; each was reviewed (§5).
- `verify-migration-0210` 12 / 12 and the verifier sweep, as stated in §6.
- `npm run test:task-closure-governance-contract`: **25 / 25**.
- Not run: CI (it runs on the pull request), any real provider, any device. **iOS simulator interaction: NOT TESTED (not
  applicable).** No production readiness is claimed.

## 7. Efficiency — before / after (free; `apps/api/scripts/intel-recovery-01-efficiency-evidence.ts`)

Synthetic layout evidence only: no provider is called, and no database or conversation content is read. Real
cache-hit tokens need a funded proof call, which is not authorized here.

| Measure | Before | After |
|---|---|---|
| Live attention: stable request prefix (150 admissions, serialized chars) | 5 354, capped (ends inside the schema) | 6 127, grows with the call |
| Live attention: unstable tail per request | 1 242 chars | 371 chars (−70 %) |
| Live attention: stable share of the request | 0.815 | 0.943 |
| Paid attempts on one deterministically rejected call item | 288 / day, forever (PARKED, every 300 s) | 3, then provider-free completion |
| An unreachable provider | counted against the day | waited for, unpaid |
| Intent calls per eligible turn | 0 for unlisted phrasings, and no understanding | ≤ 1, under the existing post-response provider budget (a deliberate cost increase) |

**Consumption attribution** is unchanged and still in place: AI-COST-01 / CALL-ATTR-01 ledger purposes. The worker
reuses the recorded failure class instead of asking again.

**Not added:**
- No new limit.
- The per-call emergency spend guard keeps its unset default (an arbitrary per-call limit is excluded).
- The attention consumer-aware gate of RP-5 is not added. With R-2 every call item reaches a terminal state, so
  attention events have a consumer.
- An unreachable provider fails attention and analysis alike.

**Flag for the Product Owner.** The `0191` daily attempt budget (2000 per user per UTC day) stays as a safety net under
`QAN-BL-INTEL-08` (Stage 9). With R-2 a parked item can no longer consume it in a loop, but it remains a per-user daily
cap on funded use. The Product Owner's rule rejects such caps, and its replacement is Stage 9's.

## 8. Reconciliation of `REPLAY-RECOVERY-01` (PR #422)

PR #422 is **merged** as `2dd88a2d` (2026-12-01) on the Product Owner's scoped exceptions. Its controlled amendment is
therefore in force.

Every finding and release blocker it preserved stays preserved:
- `QAN-BL-INTEL-05/07/08`, `QAN-BL-AI-01`, `QAN-BL-VOICE-10` and `HONOR-CORR-01` (suspended);
- the physical-iPhone requirement;
- `QAN-BL-REPLAY-LIM-01`, `QAN-BL-REPLAY-S9-01`, `QAN-BL-REPLAY-ERASE-01`, `QAN-BL-CI-06` and `QAN-BL-VIS-02`.

Replay is not reopened.

## 9. Residuals, kept visible

*Superseded in part by the completion round (§10): smart topic naming and the main-topic / subtopic judgement are now
implemented (synthetically); the written path now recovers an unanalysed exchange in order (§10.4).*

- **Synthetic only.** Durable Thread formation and the recovery behaviour still need proof through the production path
  with real providers. That proof belongs to `QANDEEL-REAL-EXPERIENCE-02`. `QAN-BL-INTEL-05` moves to
  `VALIDATION — OPEN`; `QAN-BL-INTEL-07` stays `DEFERRED — OWNED` (re-owned here).
- **`QAN-BL-INTEL-07`, not done here:**
  - smart topic naming;
  - main-topic versus subtopic and fragmentation judgement;
  - the Product Owner's semantic definition.
- **Written path.** A provider outage or rejection is surfaced (503) and persisted as a FAILED diagnostic; it is not
  silent. There is no background retry queue for text-only sessions, which is unchanged behaviour.
- **Interaction Preference commands.** They leave no per-turn record, so with Evidence present such a turn reaches the
  Intent judgement. The model answers "no reflective intent", at the cost of one Intent call. This is accepted
  behaviour: no keyword rule is added to avoid it.
- **Still open:**
  - P11 (identity, RP-4) and P12 (call-path preferences, RP-4);
  - `QAN-BL-VOICE-10`, `QAN-BL-AI-01` (DeepSeek `SYNTHETIC_ONLY`) and `QAN-BL-INTEL-08`;
  - the physical-device requirements.

## 10. The Product Owner's Approved Completion Round (C1 – C5, 2026-12-02)

**Authority.** The Product Owner's "INTEL-RECOVERY-01 — PO Approved Completion Round" (2026-12-02). It is delivered in
the same pull request, on the same branch, with no split. Governing principle: develop QANDEEL's intelligence, and add
no new semantic guard, keyword classifier, artificial threshold, rigid topic hierarchy or mandatory knowledge rule.
The amendment's R-8 – R-11 state the rules; this section gives the implementation and the evidence. **No merge
authorization has been granted.**

### 10.1 What changed

- **C1 — smart topic naming.** The ONE Thread-establishment judgement now also answers `topicName`: what the subject
  IS, understood from the committed conversation and written in the person's language and dialect. It answers `null`
  when the subject is not yet clear. The prompt is `thread-establishment-evidence-path-deepseek-v2`.
  - `thread-understanding.ts` reads the answer: whitespace only, and the 1..60-character bound the person's own alias
    already has. An unusable name is dropped with a code, never refused.
  - The name is stored beside the Thread, never on it: `conversation_thread_semantic_names` (`0210`, append-only, the
    first record wins).
  - Five readers resolve `USER_ALIAS` > `QANDEEL_NAME` > `GROUNDING_WORDING` > `NONE`:
    - `0199` (the current Personal World);
    - `0200` (the V2 projection);
    - `0204` (the call evaluator's Threads);
    - `0208`'s Replay resolver, and through it its moment read.
  - Replay shows QANDEEL's name only from the establishing position (`ESTABLISHMENT_JUDGEMENT`).
  - The runtime vocabulary, the API mapper and the Replay service, and the mobile wire and Replay client admit
    `QANDEEL_NAME`. The Living Analysis hint has one proposed copy row (`topicNameByQandeel`; copy gate OPEN, §10.7).
- **C2 — topics relate without a forced hierarchy.** The same judgement sees the person's other topics as opaque
  request-local refs (`T1`, `T2`…) with their own committed words. These are this Session's bindings plus every dossier
  of the person. It may answer `relatedTopics` (`PART_OF`, `CONTAINS` or `RELATED`), or none.
  - Relations go to `conversation_thread_semantic_relations` (append-only, owner-only, never a parent column).
  - Continuity, merging and splitting stay the continuity judgement's, unchanged.
  - Both ledgers are written by `server_record_thread_semantic_knowledge_v1` AFTER the canonical commit. A write that
    does not land never fails the analysis; it is noted as `THREAD_UNDERSTANDING_NOT_RECORDED`.
- **C3 — durable knowledge and recovery (R-10).**
  - **Call queue.** The third paid attempt failing for a paid or internal reason completes provider-free in the SAME
    claim. Before, it parked for 300 s while the session's later items waited.
  - **Written path.** `server_read_unanalysed_written_exchanges_v1` finds a written exchange a failure left unanalysed,
    and the person's next message analyses it FIRST, in order. `server_read_semantic_failure_history_v1` gives the
    written path the same three-paid-attempt bound, from its own content-free diagnostics.
  - The focus prompt `focus-resolution-anchored-v3` lets a later unit understand an earlier unit kept as uncertain,
    without rewriting it.
- **C4 — live attention reuse (R-11).** The pure `advanceAttentionWindow` keeps the 600-word bound but steps by a
  quarter of it, instead of sliding by the overflow on every evaluation.
- **C5 — semantic evidence scenarios.** The new specs below are synthetic, with recorded providers. No real-LLM result
  exists in this round (§10.6).

### 10.2 Evidence per responsibility

| Responsibility | Evidence (synthetic or local PostgreSQL 17) |
|---|---|
| C1 name from understanding, in the person's dialect, or none | `thread-understanding.spec.ts`; the evaluator spec's C1 / C2 describe; the DeepSeek adapter spec (schema, parse, `knownTopics` ref); the service spec "a judgement that names nothing records nothing" |
| C1 rename wins, history preserved | `verify-migration-0210` T5: the alias beats QANDEEL's name in COSMOS, in the evaluator's Threads and in Replay; Replay has no name before the establishing position; a rename still wins |
| C1 no extra provider call | the name and relations are fields of the establishment answer itself (the service spec's recorded provider answers them in its one establishment request per unit); the efficiency script's `C1_C2_understandingCalls` = 0 |
| C2 relations without a hierarchy | the evaluator and service specs: relations map to the person's own Threads only, never to itself, and the model never sees a Thread id; `verify-migration-0210` T4 (owner-only, normalised, idempotent, an unusable relation refused whole) |
| C3 no silent loss, no blocked session | the worker spec "no park-and-wait after the last paid failure" (4 cases); the service spec's catch-up order, catch-up failure, deferred-never-reads, third-paid-failure and unreachable-provider cases; `verify-migration-0210` T6 / T7 |
| C3 no fabrication, no retrospective corruption | provider-free content is kept whole as uncertain; the catch-up commits before the new exchange, never after it; the understanding is written after the commit; Replay's resolver gains one branch |
| C4 reuse | `call-attention.tracker.spec.ts` (prefix stability; `advanceAttentionWindow`, 9 steps for 2 000 words); the efficiency script's `C4_longCallWindow` (§10.5) |
| Preservation | 0127 / 0134 (no exposed `SECURITY DEFINER` named "understanding"), the erasure cascade (T0e), the grants (service_role only), `0068`'s Thread shape (the home-placement and evaluator contracts) |

### 10.3 Restrictions removed, retained or introduced

| Restriction | Kind | Disposition |
|---|---|---|
| COSMOS E-2 D-3 "never an AI-crafted title" / N4 "not built" | meaning | **Removed** for QANDEEL's own name (R-8); the alias still wins |
| A 300 s park after the last paid attempt, with later items waiting | failure handling | **Removed** (R-10.2) |
| A failed written exchange stays unanalysed, with no recovery | failure handling | **Replaced** by the in-order catch-up (R-10.3) |
| The live-attention window slides on every evaluation | efficiency | **Replaced** by a stepped window, same bound (R-11) |
| The person's alias wins; `0068`'s label- and parent-free Thread | user authority / data integrity | **Retained** |
| Three paid attempts, then provider-free; an unreachable provider is waited for, unpaid | spend safety (PO-approved bound) | **Retained**, now the one bound for both paths |
| The 1..60-character name bound | presentation (the alias's own bound) | **Retained**, applied to one more source |
| The `0191` daily budget (2 000 / person / UTC day) | spend safety net | **Retained temporarily** by the Product Owner's decision, until Stage 9; `QAN-BL-INTEL-08` stays an owned blocker |
| — | — | **Introduced: none.** The relation vocabulary is a closed storage vocabulary for an optional answer, not a hierarchy: nothing requires a relation, and nothing is counted, scored or thresholded |

### 10.4 Knowledge-recovery behaviour

- **Call queue.**
  - Attempts 1 – 2 fail for a paid reason: a counted retry, as before.
  - Attempt 3 fails for a paid or internal reason: provider-free completion in the same claim, kept whole and recorded
    as uncertain; the session's later items proceed.
  - Unreachable provider, transport or integrity failure: not completed provider-free, and the unreachable case is
    never counted. It resumes within the existing retry delay (at most the 300 s park).
- **Head-of-line.** No item can hold its session indefinitely. A paid or internal failure terminates in at most three
  claims. An integrity failure is settled `INTEGRITY_FAILURE` (abandoned, as before). An unreachable provider holds the
  session only while it is unreachable, and the waiting is unpaid.
- **Written path.**
  - A failure leaves the exchange unanalysed and returns 503, as before.
  - The next message analyses every earlier unanalysed exchange of the session first, oldest first. If that still
    fails, the new exchange waits with it: nothing is analysed out of order, and nothing is lost.
  - After three paid failures of one exchange, it completes provider-free.
  - There is no timer, no background loop and no periodic paid retry.
  - A deferred exchange never reads, because the worker owns it.
- **Text-only failure path, reviewed.** A session that is never written to again keeps its unanalysed exchange,
  visible in the diagnostics. It is analysed by the next message, never by a timer. An exchange stranded BEFORE a later
  analysed turn cannot be analysed in order and is not offered (§10.8).

### 10.5 Efficiency (free, `apps/api/scripts/intel-recovery-01-efficiency-evidence.ts`)

C4 is measured on a long call: 840 evaluations, 600-word window, the production request builder and schema. Only
the window differs.

| Measure | Before (sliding) | After (stepped) |
|---|---|---|
| Mean stable prefix (chars) | 5 766 | 7 733 |
| Mean unstable tail (chars) | 2 596 | 335 |
| Stable share of the request | 0.70 | 0.958 |
| Requests whose prior text no longer begins as the previous one did | 639 | 13 |

- The 150-admission measure of §7 still holds (0.815 → 0.943).
- No evaluation is skipped, throttled, counted or limited, and no provider-specific rule is added.
- QRE-01's 243 evaluations after the stall (about 83 % of spend) waited on a half the refusal loop never finished. C3
  removes the stall itself, so those evaluations settle; nothing throttles live attention.
- C1 / C2 add zero provider calls. The prompt grows with the person's topic count, which is a limitation, not a cap
  (§10.8).
- Real cache-hit tokens need a funded call and are QRE-02's.

### 10.6 Tests and limitations

All on the final tree of this pull request, run locally on 2026-12-02:

- **Type checks: clean.** `tsc --noEmit` for apps/api, the API scripts and apps/mobile.
  - Local runs resolve `@qandeel/runtime` through a worktree junction, so temporary, uncommitted tsconfig files point
    at this branch's `packages/runtime`. This is environmental; CI resolves it natively.
- **Full API jest: 358 / 358 suites; 8 043 passed, 1 skipped** (the pre-existing conditional `describe`), 0 failed.
- **Mobile.** The affected suites (the wire, the current Personal World, the Replay client, the copy gates): 26 suites,
  364 tests, all passing.
- **`npm run test:database`: 1 358 / 1 358.**
- **Static contracts: 137 files, every test passing, except `forward-safety-contract`.** That one hit the local
  harness's 600 s per-file timeout. It is environmental, not a product failure: on `main` the same meta-test fails
  locally with 12 slow-runner failures. CI runs it.
- **`verify-migration-0210`: 18 / 18** on PostgreSQL 17 (T0–T7). It previously stood at 12 / 12.
- **Earlier in this round** (before the final edits):
  - the verifier sweep: 199 PASS. `0130` (the Windows-clock grace assertion) and `0133` (`psql` not installed) are
    environmental, as before.
  - 0127 / 0134 PASS after the rename. No guard was weakened: `server_record_thread_semantic_knowledge_v1` replaces a
    name containing "understanding".
- **`npm run test:task-closure-governance-contract`: 25 / 25.**
- **Product versus environment.**
  - Product failures found during this round, each fixed in code or by a declared re-anchor (§10.7):
    - the substrate import in `thread-understanding.ts`;
    - a dynamic `import()` type in `thread-establishment.types.ts`;
    - the banned identifier `normalize…` in the T-03B2a semantic surface, renamed to `readThreadUnderstanding` /
      `topicNameOf`.
  - Environmental: the junction type resolution, `forward-safety`'s timeout, `0130` and `0133`.
- **Not run:** CI (it runs on the pull request), any real provider, any device. **iOS simulator interaction: NOT
  TESTED.** **Android device: NOT TESTED.** No production readiness is claimed.

**Synthetic versus real.** Every result above is synthetic: recorded providers, synthetic layout, or a disposable
PostgreSQL 17. **No real-LLM result exists in this round.** No private QRE content was read, and no paid provider
experiment was run. Naming quality, relation quality and recovery behaviour under a real provider are
`QANDEEL-REAL-EXPERIENCE-02`'s, and that validation is mandatory.

### 10.7 Re-anchored tests and contracts in this round (each declared; each names the superseded rule)

| Test / contract | Previous pin | New pin |
|---|---|---|
| `call-attention.tracker.spec.ts` | the window slides by the overflow (10 steps) | stepped (8; `advanceAttentionWindow`) |
| `deepseek-thread-establishment.provider.spec.ts`, `thread-establishment-evaluator.service.spec.ts`, `conversation-thread-establishment.service.spec.ts` | four proposal keys, five request fields, prompt v1 | `topicName` / `relatedTopics`, optional `knownTopics`, v2 |
| `deepseek-focus-resolution.provider.spec.ts`, `conversation-focus-establishment.service.spec.ts` | focus prompt v2 | v3 (one instruction, R-10.4) |
| `thread-establishment-evaluator-contract` | four keys, five fields, prompt v1, no `thread-understanding` file or import, the `0210` substrate ban | the understanding keys with their exact shapes, the optional known topics, v2, the reader file (under the same no-score ban), the `0210` exemption on 0204 / 0208's terms |
| `canonical-home-placement-engine-contract`, `durable-thread-home-same-sp-substrate-contract` | T-03B2a blob pins; the directory list; `0210` and its verifier unexempted | re-pinned with the changed file named; `thread-understanding` admitted; `0210` and its fixture Home exempt on 0199 / 0208's terms |
| `effective-live-focus-final-semantic-chain-cutover-contract` | seven RPC call sites; the lifecycle blob | ten (the three `0210` commands, none a chain writer); re-pinned |
| `thread-lifecycle-cross-session-continuity-contract`, `thread-runtime-integration-readiness-contract` | `DISTINCT_NEW` reaches `establishment()`; the evaluator blob | it reaches the same evaluator through `understoodEstablishment()`, pinned to the same prior context; re-pinned |
| `committed-conversational-unit-activation-boundary-contract` | — | unchanged: the code was fixed instead (no substrate import, a static type import) |
| `intel-tm-01-…-truth-maintenance-contract` | no other migration names the L3 core | `0210` admitted on exactly `0200`'s terms (its one re-stated call) |
| `s7-03` / `s7-04` / `s7-05` Replay contracts | sha256 pins of the five name-source files | re-pinned, each with its reason (`QANDEEL_NAME`) |
| `ai-cost-01-…-ledger-contract` | the frozen adapter blobs | re-pinned (focus v3, thread v2) |
| `database/tests/cosmos-e2-thread-names-v1` | three name sources | four (`QANDEEL_NAME`) |

### 10.8 Remaining blockers and residuals

- **`QAN-BL-INTEL-07`** → `VALIDATION — OPEN` (owner `INTEL-RECOVERY-01`; CRITICAL). It stays open for the
  real-provider validation (QRE-02) and the Product Owner's semantic definition. `INTEL-SEMANTIC-REVIEW-01`'s scope is
  implemented here; it is neither deferred away nor declared closed.
- **`QAN-BL-INTEL-05`** stays `VALIDATION — OPEN`.
- **`QAN-BL-INTEL-08`** stays `DEFERRED — OWNED` (Stage 9). The budget stays temporarily, by the Product Owner's
  decision.
- **`QAN-BL-AI-01`, `QAN-BL-VOICE-10`, `QAN-BL-INTEL-06`** are unchanged.
- **Residuals.**
  - The prompt carries every topic the person has, so it grows with that count.
  - A written exchange stranded before a later analysed turn is not re-analysed (R-10.5).
  - Relations are stored, not yet drawn (`MAP-RECOVERY`).
  - The copy row `topicNameByQandeel` (AR «اسم اقترحه قنديل», EN "Named by QANDEEL") is PROPOSED, pending the Product
    Owner.
- **iOS (BG-10).** This round changes the mobile wire (one more name source) and one hint. The mobile jest suites and
  the type check pass.
  - **iOS simulator interaction: NOT TESTED** (a Windows host). The change-aware iOS gate runs on the pull request.
  - **Android device: NOT TESTED.**
  - Without that evidence, this round is not merge-ready unless the Product Owner explicitly decides otherwise.

### 10.9 Replay protection

- Replay is not reopened, and `REPLAY-RECOVERY-01`'s amendment is untouched. The one Replay change is the resolver's
  branch, re-derived byte-for-byte from `0208` plus the declared edit (`verify-migration-0210` T0d).
- QANDEEL's name never appears before the establishing position, so Replay cannot show hindsight.
- The catch-up analyses earlier exchanges BEFORE the new one, in order, so the semantic clock never runs backwards.
- Nothing rewrites a committed unit, a Thread, an alias or a recorded name: the ledgers are append-only, and the first
  record wins.
- The `s7-03` / `s7-04` / `s7-05` Replay contracts pass with declared re-pins.

## 11. Final Correction & CI Disposition (2026-12-02; reviewed head `a9b3a6a9`)

A bounded round. It does not reopen the intelligence architecture and does not expand the task.

### 11.1 Correction implemented (FIX-1, API CI)

- **Cause.** The A2 runtime smoke stopped at `stage=REDIS_READ` with
  `this.data.readTurnIsMemoryCommand is not a function`.
  - P9 (`0210`) made the background pipeline ask production's `BackgroundIntelligenceDataApiService` whether a turn is
    a Memory command.
  - The smoke's PostgreSQL adapter (`apps/api/scripts/a2-e2e-smoke/pg-background-intelligence-data.adapter.ts`) never
    gained the method.
  - The smoke casts the adapter `as unknown as BackgroundIntelligenceDataApiService`, so the type check could not see
    the gap.
- **Correction.** The adapter now implements the production contract exactly:
  - it calls the same `server_read_turn_is_memory_command_v1(user, turn)` as `service_role`;
  - it requires the same issued execution context;
  - it accepts only a strict boolean answer, and anything else fails closed
    (`A2_SMOKE_BACKGROUND_MEMORY_COMMAND_READ_INTEGRITY`).
  - No unconditional `false`, and no test is weakened.
- **One fix, three smokes.** The same adapter serves `verify-a2-end-to-end-runtime-smoke`,
  `verify-full-intelligence-end-to-end-runtime` and `verify-integrated-brain-end-to-end-hardening-v2`.
- **Other adapters checked.**
  - No other script adapter implements this service, and nothing adapts the semantic-runtime repository: its five
    `0210` methods are optional and called with `?.`.
  - Four older methods are absent from the same adapter (`listUnindexedMemories`, `listCurrentStateMemories`,
    `listKnownMemories`, `listRecentTurns`). They predate this task, and the smokes do not reach them. Recorded, not
    changed (scope).

### 11.2 CI disposition on `a9b3a6a9`

| Check | Result | Cause | Relation to this PR | Disposition |
|---|---|---|---|---|
| `verify-api` (API CI) | FAIL at "Verify A2 end-to-end runtime smoke" | §11.1 | Genuine regression of this PR (the harness adapter) | **Fixed** (§11.1). Every earlier step passed, `forward-safety-contract` included. |
| `Validation evidence (VAL-01)` (api-ci) | FAIL | It records `verify-api`'s failure ("gate failure → NOT GREEN") | Derived | Clears with `verify-api`; no exception. |
| `forward-safety-contract` | **PASS in CI: 35 / 35, 503 s** | Locally it exceeded the harness's 600 s per-file bound (§10.6) | None | No exception: CI is the evidence. The local result was the bound, not a product failure. |
| iOS Targeted Gate, ITG-02 | FAIL; ITG-01 PASS; ITG-03… NOT TESTED | No HELLO within the server's 3 s `AWAIT_HELLO` silence bound | **None proven: classified as runner/simulator** (evidence below) | **Proposed scoped exception** (below). ITG-07 stays `VOICE-RECOVERY`'s. |
| iOS World gate, iPhone 17 en | FAIL: P-TAP-RAIL, P-TAP, F1-RESOLVED, P-PAN, P-PAN-RAIL **NOT TESTED** | The first Maestro launch did not return within its 150 s bound (`exit 124`) | **None** (evidence below) | **Proposed scoped exception** (below). |
| iOS World gate, iPhone 17 ar | PASS (every case) | — | — | — |
| iOS World gate, small device | Still running when this record was written | — | — | Read from the new head's run. |

**ITG-02 evidence.**
- Server log, 7 s after the start command:
  `{"kind":"connection-lose","code":4008,"reason":"SILENCE","phase":"AWAIT_HELLO","epoch":null}`.
  - The socket was accepted, but the phone sent no HELLO within `LIVE_CALL_LIMITS.silenceTimeoutMs` (3 000 ms).
  - There was no `CALL_ACTIVATED`, so the server holds no ACTIVE call.
- The runner was overloaded:
  - 1-minute load about 295 (max 306.6) against about 150 (max 197.6) in `main` `2dd88a2d`'s passing run;
  - the Maestro driver took 123 s to become ready.
- The server was not the bottleneck: every HTTP answer around the start took 4–134 ms, and there was no 4xx or 5xx.
- This PR touches nothing on the path. Against `origin/main` it changes no file under:
  - `apps/api/src/voice`;
  - the mobile call or voice client;
  - the device proof server;
  - `scripts/ios-targeted-gate`.
- Its eight mobile files are the name wire, the current Personal World and Replay readers, one map hint and one copy
  row. The ITG app never requested those reads during the run.
- Its live-attention change (C4) runs only after a call is ACTIVE.
- Baseline: ITG-02 passed on `main` `2dd88a2d` and on `31b54026`.
  - This is the first ITG run with this PR's code. On `1cb79aff` the gate stopped at the proof server's type check,
    which `3701ad6a` fixed.
- **Exception scope.** ITG-02 and the cases it left NOT TESTED, on `a9b3a6a9` only. The run shows no product defect
  of this PR. The cases are NOT TESTED, not passed. ITG-07 stays a `VOICE-RECOVERY` obligation.

**World gate (iPhone 17 en) evidence.**
- `gate/p-launch.log` ends at `Launch app "com.qandeel.mobile"...`. The harness marked it
  `INFRASTRUCTURE: p-launch exceeded its 150s bound and was terminated; no result from it is evidence`.
  - No app frame was read, so the topic-name projection was never reached.
- Later in the same job:
  - the Personal launch (`pl-launch`) opened the Personal Analysis, and P-LAND passed;
  - all 12 XCUI gesture tests passed (0 failed), the Personal pinch, pan, double-tap and rail tests among them;
  - every Shared and Public case passed.
- The Arabic job passed every case on the same build, including P-TAP, P-PAN and F1-RESOLVED.
- Baseline: `main` `2dd88a2d`'s own World gate shows the same signature: `ue-launch` and `pl-launch` `exit 124`
  (small device) and a GATE-DEADLINE.
- **Exception scope.** The five Personal Maestro cases of the iPhone 17 en job on `a9b3a6a9`. They are NOT TESTED,
  not passed, and the Arabic job's PASS of the same cases is the equivalent evidence.
- No COSMOS design, zoom remediation or `MAP-RECOVERY` work is reopened.

### 11.3 Bounded verification (code paths and tests; synthetic only)

**A. Can uncertain content become durable knowledge once later context clarifies it?** Yes, through the existing
commit. No new engine is involved.
- A provider-free unit is kept whole, in the person's words, and marked uncertain (`FUNCTION_UNRESOLVED`; R-10.4).
- Prompt `focus-resolution-anchored-v3` (`deepseek-focus-resolution.provider.ts:106`; spec `…provider.spec.ts:268`)
  lets the CURRENT unit understand it. That understanding can take three forms:
  - a reference to what only the earlier unit mentioned is resolved with a new handle;
  - a subject it introduced may be started or attended, anchored on the current unit's words;
  - `targetCuId` may name the earlier unit. It is a durable `target_cu_id`, which `durable-focus-canonicalizer.ts:100`
    accepts for any canonical unit id.
- All of it is written by the current unit's own commit at the current Session Semantic Position, under the
  coordinator's `expectedCurrentSp` token (`conversation-focus-establishment.service.spec.ts:375`).
- The earlier unit's commit is never rewritten ("Never rewrite or re-interpret the earlier unit itself"), so Replay
  shows the understanding only from the moment it happened.
- **Residual for older written exchanges** (R-10.5, §10.8; **superseded by D2, §12.2**):
  - The catch-up (`server_read_unanalysed_written_exchanges_v1`) offers only exchanges AFTER the session's latest
    analysed user turn.
  - An exchange left unanalysed BEFORE a later analysed turn is not analysed, because the semantic clock cannot run
    backwards. This applies to exchanges stranded before `0210` and to exchanges skipped by any later success. Their
    words stay in the conversation; their knowledge does not enter the commit.
  - An exchange at the end of a session that receives no further message waits for that message.
  - Whether the model actually uses this path well is `QANDEEL-REAL-EXPERIENCE-02`'s question.

**B. Can relations evolve as the conversation develops?** Only partly. **Finding reported; nothing implemented** (implemented by D1, §12.1).
- Relations are written only by the judgement that ESTABLISHES a topic: `ESTABLISH_THREAD` with `relatedTopics`, then
  `recordUnderstandings` and `server_record_thread_semantic_knowledge_v1`. Each pair keeps its first record
  (`ON CONFLICT … DO NOTHING`).
  - The map can therefore grow: every new topic may relate itself to any topic the person already has, so an older
    topic gains relations as later topics appear.
  - A relation between two topics that ALREADY exist is never recorded when it only becomes clear later. A recorded
    relation is never revised.
- **Proposed smallest correction** (for the Product Owner; not started):
  - Let the existing per-unit judgement that continues or attends an established topic (no new provider call) return
    the same optional `relatedTopics` for that topic.
  - Record them in the same append-only ledger, stamped with the position at which they were understood. Later records
    supersede earlier ones for reading, and nothing is deleted.
  - Replay reads only the relations known at its position.
  - Scope: one migration (a position column plus one command), one prompt line and schema key, and the
    historical-reader branch.
  - It is a semantic-contract change, so it needs the Product Owner's decision (R-9) and its own real-provider
    validation.

**C. Does the stepped window still show the model the latest speech, with nothing new omitted?** Yes.
- The newest speech never travels in the window. It travels as `newEvidence`: every pending unit, oldest first, up to
  the 600-word bound and always at least one (`call-attention.tracker.ts:320`).
- A larger backlog stays pending and is sent in the next request (`subSpan`).
- Only a successful answer covers the span and moves its words into the prior-text window (`:489–491`). A timeout,
  refusal or provider failure leaves it pending (W-03, which passed in CI).
- The C4 step changes only `priorText`, the already-evaluated words. Past the bound it keeps the newest 450–600 words
  instead of exactly 600.
- From the first overflow, `carryRequired` is true, and the evaluator's `contextCarry` carries what older words still
  matter (`deepseek-attention-evaluator.ts:80`).
- Specs: `call-attention.tracker.spec.ts:396–409`. Neither the latest speech nor newly spoken material is ever
  omitted.

### 11.4 Copy (not applied; applied in §12.5)

The Product Owner's recommended copy for `topicNameByQandeel` is AR «اسم اقترحه قنديل» and EN "Suggested by QANDEEL".
It is recorded here and **NOT applied**: the copy change waits for the Product Owner's explicit approval, and it will
not start a CI cycle of its own. `INTEL_TOPIC_NAME_COPY_GATE` stays OPEN.

The rules are already implemented and tested, and are unchanged:
- the attribution appears only for `QANDEEL_NAME`, so a name the person gave themselves removes it;
- the person's name always wins;
- Replay shows the name that was true at its position (`0210`, `verify-migration-0210` T0d).

### 11.5 Local verification in this round

- **FIX-1 targeted check on PostgreSQL 17: 4 / 4 PASS.**
  - A compile-time check confirms the adapter's method is assignable to production's
    `BackgroundIntelligenceDataApiService['readTurnIsMemoryCommand']`.
  - Through contexts issued by the real `BackgroundIntelligenceAuthorityService`:
    - `true` for a Memory-command turn;
    - `false` for an ordinary turn;
    - `false` for another person's turn;
    - an unissued context is refused (`BACKGROUND_INTELLIGENCE_AUTHORITY_REQUIRED`).
  - It ran inside the smoke's own rolled-back transaction.
- **The full A2 smoke was not run locally.** It needs Redis, and this Windows host has none (no Redis, Docker or WSL).
  CI runs it.
- The API scripts type check and `npm run test:task-closure-governance-contract` were run before the push; the pull
  request states their results.
- No paid provider call. No private QRE content. No device.

### 11.6 Remaining obligations

Unchanged from §10.8, plus:
- the relation-evolution finding (§11.3 B), for the Product Owner's decision;
- the copy approval (§11.4);
- the new head's CI results.

The ITG-07 obligation stays `VOICE-RECOVERY`'s. iOS interaction evidence beyond the proposed exceptions is not claimed.

## 12. The Product Owner's Final Decisions & Completion (D1 – D4, 2026-12-02; reviewed head `0151c72e`)

The final bounded completion round. Accepted as delivered:
- the architecture and the restriction removal;
- naming;
- provider-neutral recovery and the 3-paid-attempt bound;
- intent / history separation and chronological ordering;
- the Live Attention optimization;
- the A2 adapter fix;
- the temporary 2,000 / day budget until Stage 9.

D1 and D2 are implemented, D3 is applied, and D4's exceptions are recorded. The rules are amendment R-12, R-13 and the
copy decision.

**Evidence types.** Everything below is implementation plus synthetic evidence: unit and service specs, static contracts,
and a disposable PostgreSQL 17. None of it is real-provider validation, which stays `QANDEEL-REAL-EXPERIENCE-02`'s
(`QAN-BL-INTEL-07`).

### 12.1 D1 — relations evolve after a topic exists (R-12)

**Where it lives.** It reuses the one judgement that already runs for every committed unit, the focus judgement. That is
the judgement that continues, attends, corrects or redirects a known topic. It adds no provider call and no relation
engine.
- **Prompt v4** (`focus-resolution-anchored-v4`) adds one instruction. When the current unit's own words make it clear,
  the model may say how two supplied focus candidates relate:
  - `PART_OF`, `CONTAINS` or `RELATED` (a discovery);
  - a different value (a correction);
  - `NOT_RELATED`, which withdraws an understood relation.
- Saying nothing is the normal answer. The schema property is **optional**: it is the only property not required. The
  instruction says "never force a relation, and when unsure omit it".
- **What the judgement sees.** The data envelope carries `topicRelations`, the relations currently understood among the
  session's focus candidates. It is placed after the candidates and before the current unit, so the cached prefix is
  kept.
  - The establishment service reads them from the ledger (`server_read_thread_relations_v1`) for the Threads the
    session's candidates are bound to.
  - The read happens only when two or more are bound, and never in provider-free mode.
  - A read that fails is noted as `TOPIC_RELATIONS_NOT_READ` and never fails the analysis.
- **The normaliser** (`focus-resolution-validator.ts`, step 6) applies only identity and vocabulary:
  - two different supplied candidates;
  - one of the four values;
  - one statement per pair, from either side;
  - a structural bound of 16.
  Anything else is dropped as `TOPIC_RELATION_DROPPED`, and the rest of the interpretation stands.
- **The evaluator** folds what each unit states into the context of every LATER unit of the batch, and of none before
  it (`foldTopicRelations`).
- **Resolution and recording.**
  - The establishment loop resolves the statement's candidates to Threads after the unit's own Thread-layer step, so
    its bindings exist.
  - A subject that never became a Thread records nothing (`TOPIC_RELATION_UNBOUND`).
  - After the canonical commit, each relation is written through `server_record_thread_semantic_knowledge_v1` at that
    unit's committed position (`session_position`, or the half's first SP plus the unit index).
  - The prompt identity of the judgement is written with it.
- **The ledger** (`0210`, amended in place; unmerged and unpinned) is now an append-only event ledger:
  - Each record holds the pair, the relation, `understood_session_id`, `understood_sp` and `prompt_version`, stored in
    one orientation (lower id first; `PART_OF` and `CONTAINS` invert).
  - A record is written only when it changes the pair's latest understanding. An equivalent judgement, and
    `NOT_RELATED` for a pair never related, write nothing.
  - Writes are serialised per pair by a transaction advisory lock.
  - The writer refuses:
    - another person's session;
    - a position the session has not committed;
    - a relation to a same-session topic established after that position.
- **The reader** answers the latest understanding per pair, either now or AT a position:
  - a record is known at a position if it comes from the same session at or before it, or from another session before
    that position's unit was created;
  - `NOT_RELATED` is never returned.
- **Establishment relations.** Relations proposed when a topic is established (R-9) now go through the same positioned
  ledger. A topic name keeps its first record.

**Evidence (the Product Owner's seven points).** Specs are in `conversation-semantic-establishment.service.spec.ts`,
section "final decisions"; SQL is in `verify-migration-0210` T4 and T8.

| # | Point | Evidence |
|---|---|---|
| 1 | Two independently established topics become related later | Service: Ahmed and the manager are established by U1 and U2; A1 states `PART_OF`, which is recorded at SP 3 with the focus prompt identity. SQL T8: RELATED is recorded at u4 between two topics established earlier. |
| 2 | A recorded relation is corrected | Service: the judgement sees `RELATED` and states `PART_OF`, which is recorded, and later units see `PART_OF`. SQL T8: `PART_OF` at u5; `CONTAINS` stated from the broader side is equivalent and writes nothing. |
| 3 | A relation is withdrawn when the person corrects it | Service: `NOT_RELATED` is recorded, and later units see no relation. SQL T8: `NOT_RELATED` at u6, and the current reader returns none. |
| 4 | Unrelated topics stay independent | Service: no statement, nothing recorded, nothing sent. SQL T8: `NOT_RELATED` for a never-related pair writes nothing. |
| 5 | Repeated equivalent judgements create no duplicates | SQL T8: the same relation restated, or stated from the other side, returns `ALREADY_RECORDED`; the history holds exactly 3 records. |
| 6 | Historical projections are unchanged | SQL T8: the relation state at each past position is exactly as known then (u3 none, u4 `RELATED`, u5 `PART_OF`, u6 none), including another session's as-of view. Every topic's name at every position and the current world's names are byte-identical before and after the relation records. |
| 7 | No additional provider call | Service: provider counts are identical with and without the relation answer, and the canonical focus record is byte-identical. No new transport (`ai-cost-01` census unchanged except the adapter's re-anchored blob). |

### 12.2 D2 — knowledge from earlier written messages, acquired now (R-13)

- **SQL.** `server_read_unanalysed_written_exchanges_v1` no longer drops an unanalysed exchange that precedes the latest
  analysed one. It returns it with `stranded = true`.
- **Repository.** The flag travels on the pair, never on a turn.
- **The API's catch-up.** A stranded exchange is kept through `establishExchange(…, { mode: 'PROVIDER_FREE' })`, which
  means:
  - its turns are committed whole, in the person's words;
  - every unit is `FUNCTION_UNRESOLVED` / `UNRESOLVED_ATTENTION`;
  - it takes the **current** semantic position;
  - no provider call is made, and the `PROVIDER_FREE_COMPLETION` code is recorded.
  An exchange that is not stranded keeps the C3 path unchanged.
- **Nothing is rewritten.** Nothing already committed is touched. The original turns, their text and their order stay
  where they were; the semantic clock is never run backwards; and no paid retry loop, re-analysis of the session or new
  engine is introduced.
- **How the knowledge is acquired.**
  - Later judgements see the kept units in their prior context, as units kept but not understood.
  - Under prompt v3/v4 they may understand them from their own words, at their own position: a new reference, a
    started or attended subject, and `targetCuId` naming the earlier unit as durable evidence.
  - Under v4 they may also relate the resulting topics.
  - The model decides relevance. An exchange nothing returns to stays unresolved.
- **Focused scenario** (synthetic; service spec "D2: a stranded earlier exchange…"):
  - The person's next message finds one stranded exchange.
  - It is committed first, whole and unresolved, with provider counts identical to the new message's alone.
  - The new message is then analysed as before.
  - SQL T6: a stranded exchange is offered and flagged, and once kept it is never offered again. The earlier
    understanding-from-a-later-unit path is §11.3 A (prompt v3, unchanged).
- **Integrity conflict.** None was found. The text commit path has no turn-order guard; only call halves do
  (`CALL_HALF_OUT_OF_ORDER`). Keeping the exchange at the current position is therefore chronologically truthful: it is
  when QANDEEL acquired it.

### 12.3 No new restrictions

The model is never required to name, relate, reconsider or acquire anything. Uncertainty stays uncertainty.

The only mechanical checks added are identity and integrity:
- a supplied candidate, the frozen vocabulary and the structural bound of 16;
- a committed position, ownership, and no relation before both topics exist.

There is no keyword, regular expression, threshold, hierarchy, count target, forced relation or provider-specific rule.
The codes are content-free.

### 12.4 Provider-call impact

- **D1: zero additional calls.** The relation rides in the focus judgement's existing answer, and the envelope carries
  only ids.
  - Static prompt growth is one instruction plus one optional schema property, cached in the static system prefix.
  - Per-request growth is the `topicRelations` ids, and only when relations exist.
- **D2: zero calls** for a stranded exchange. It replaces nothing that previously called a provider, because the
  exchange was not analysed at all before.
- **Database cost.** There is one read RPC per analysed exchange, issued only when two or more of the session's topics
  are bound to Threads. Each recorded relation is one write, and only a write that changes the pair is stored.

### 12.5 D3 — copy (CLOSED)

- `topicNameByQandeel`: AR «اسم اقترحه قنديل» (unchanged), EN "Suggested by QANDEEL" (was "Named by QANDEEL").
- `INTEL_TOPIC_NAME_COPY_GATE` is CLOSED with 1 row APPROVED (D3), held byte-exact by `cosmos-e2-copy-gate.test.ts`.
- The hint is shown only for `QANDEEL_NAME` (`LivingAnalysisMap.tsx` `topicNameHint`), so a name the person gives
  replaces it.
- Precedence (alias → QANDEEL → original wording) and Replay naming are unchanged (T5; mobile Replay and topic-name
  suites).
- The copy rides in the consolidated push and has no CI cycle of its own.

### 12.6 Targeted local verification (this round)

- API: `tsc --noEmit` over `src` including specs, and the API scripts type check, are both clean. Temporary local
  tsconfigs were used for the junction-linked `@qandeel/runtime` and deleted before the commit.
- API jest, `live-focus`, `conversational-focus`, `thread-establishment` and `thread-lifecycle`: **35 suites, 592 / 592
  PASS** (268 / 268 after the last move).
  - New D1 / D2 service cases: 8.
  - New normaliser cases: 3.
  - New evaluator cases: 4.
  - New provider cases: 2.
  - New repository cases: 1, plus the extended stranded case.
- Mobile jest (copy gate, topic name, Replay history API, detail sheets, current world, projection wire): **8 suites,
  109 / 109 PASS**.
- `verify-migration-0210` on a fresh disposable PostgreSQL 17 (all 210 migrations applied): **19 / 19 PASS**, including
  new T8 and re-anchored T4 / T6.
- The 25 static contracts that read the changed files: **516 / 516 PASS**. That count excludes `forward-safety`, which
  CI runs; locally it exceeds the harness's 600 s bound.
- Re-anchored pins, each reviewed:
  - the focus adapter blob (`ai-cost-01` census);
  - the focus evaluator blob;
  - the repository RPC census: eleven call sites, the eleventh being the relations read (effective-live-focus
    cutover).
- Test fixtures re-anchored:
  - prompt v3 → v4 pins;
  - the strict-schema rule, with `topicRelations` as the one optional property;
  - the understanding-record shape (position and prompt);
  - `UnanalysedWrittenExchange.stranded`.
  No A2 smoke adapter implements the changed boundary methods.
- `npm run test:task-closure-governance-contract` was run before the commit (the pull request states the result).
- **A stale CI expectation re-anchored (§12.8).** The CALL-ATTR-01 T-2 proof's fake provider had answered the focus
  layer with an empty object, which before R-1/R-2 was a refusal and so a counted retry. That is now asked once more and
  recorded as UNCERTAIN. The proof's B1/B2 subject, attribution of a counted retry recovered by another worker, is kept
  by a truthful outage instead: the fake reports DeepSeek's `insufficient_system_resource` after the accounted attempt
  settled with its usage. The assertions are unchanged except one label. Run locally against a disposable PostgreSQL 17
  through the pg shim: **18 / 18 PASS**, with the teardown checks T1 – T3 included.
- No paid provider call. No private QRE content. No device.

### 12.7 Exceptions (D4)

The Product Owner accepted three exceptions for head `a9b3a6a9`. Each is a scoped exception, not a pass:
- **EX-1:** ITG-02. The unreached cases stay NOT TESTED. ITG-07 stays `VOICE-RECOVERY`'s. The live-call startup
  concern is preserved.
- **EX-2:** the World gate, iPhone 17 en.
- **EX-3:** the World gate, small device.

**On later heads,** the policy is applied rather than the gates rerun:
- relevance is checked;
- evidence is reused;
- a new failure's cause is found;
- an environmental failure is recorded as one;
- a genuine regression is fixed.

**On `0151c72e`, the iOS Targeted Gate:**
- ITG-01, ITG-02, ITG-03 and ITG-07 **PASS**. ITG-02 is the case EX-1 covered, so on this head it has evidence of its
  own. ITG-07 passing here does not move its obligation, which stays `VOICE-RECOVERY`'s.
- **ITG-08 FAIL: environmental, recorded as such; not a pass and not a regression.**
- ITG-04, ITG-09, ITG-05 and ITG-06 are **NOT TESTED** (not reached).

**Cause of ITG-08,** from the gate's own server evidence:
- The gate's proof server pauses 650 ms between two scenario segments. The endpointer commits a turn after 800 ms of
  silence on the capture clock.
- After segment 7, the server's own pause timer fired 118 ms late. On `main`'s passing run it was 2 ms late. The capture
  gap was 880 ms, so the endpointer committed the turn mid-scenario.
- The scenario's later segments then became separate turns, each with a reply.
- Under that foreground work, the provisional lane's evaluation of the negation was deferred for its permit (six
  `DEFERRED_PERMIT`).
- The committed analysis settled that turn first, so the evaluation was `STALE_AFTER_SETTLEMENT`. That is the
  INTEL-LIVE-01 design: committed analysis supersedes provisional attention.

**Why it is not this pull request:**
- This pull request changes no voice, endpointer, proof-server or gate code.
- The gate's attention evaluator is the corpus oracle, which reads only the new evidence. The stepped window (C4) and
  the static schema (P10) do not reach it.
- The call analysis worker was idle when the timer slipped.

Whether ITG-08 is accepted as an exception on this head is the Product Owner's decision (proposed: EX-4, scoped like
EX-1).

### 12.8 CI on the reviewed head `0151c72e`

- **API CI: FAILURE, cause found and fixed in this round.**
  - Every step up to the last passed. That includes the A2 smoke, which confirms FIX-1 (§11.2).
  - The last step's PostgREST loop passed every proof before CALL-ATTR-01 T-2, which failed B1/B2 on the stale
    expectation described in §12.6.
  - That was a genuine expectation drift caused by R-1/R-2, not an environmental failure. It is re-anchored and proven
    locally, and it is in the consolidated push.
  - The bound root contracts job was skipped behind it. Its affected contracts were run locally (§12.6).
- **Mobile CI: SUCCESS.**
- **iOS Targeted Gate: FAILURE.** ITG-08 is environmental (§12.7).
- **iOS World gate:** still running when this round was pushed. Its result is read on the new head.

The new head's results are stated in the pull request, and none is re-run merely to obtain a green dashboard.

### 12.9 Remaining obligations

Unchanged from §10.8 and §11.6, without the items this round closed:
- the relation-evolution finding: implemented (D1);
- the copy approval: closed (D3).

Still open:
- the new head's CI results;
- the Product Owner's decision on the ITG-08 environmental failure (§12.7);
- the real-provider validation of naming, evolving relations and stranded-knowledge recovery, which is
  `QANDEEL-REAL-EXPERIENCE-02`'s (`QAN-BL-INTEL-07` stays VALIDATION — OPEN);
- `QAN-BL-INTEL-05`, `QAN-BL-INTEL-08`, `INTEL-SEMANTIC-REVIEW-01`, `QAN-BL-AI-01`, `QAN-BL-VOICE-10` and ITG-07
  (`VOICE-RECOVERY`), all unchanged;
- every Replay, device and release obligation, unchanged.

The pull request stays unmerged until the Product Owner explicitly authorises the merge.
