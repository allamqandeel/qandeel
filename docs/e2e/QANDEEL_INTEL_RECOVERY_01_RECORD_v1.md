# QANDEEL INTEL-RECOVERY-01 — Intelligence Recovery: Implementation Record v1

**Task (2026-12-02):** `INTEL-RECOVERY-01` — **DELIVERED — CANDIDATE FOR REVIEW — NOT MERGED — NOT CLOSED.** The second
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
