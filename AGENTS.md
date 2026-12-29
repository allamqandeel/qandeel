# ANDEEL — Coding Agent Guardrails

> **Identity (the Product Owner, 2026-12-19):** the product, application and AI personality are **ANDEEL — أنديل**
> (formerly QANDEEL — قنديل). Write ANDEEL in English and أنديل in Arabic in every new user-facing word, document title
> and task name. Do **not** rename technical identifiers (file names such as `QANDEEL_CURRENT_STATE.md`, `QAN-BL-*` IDs,
> packages, database objects, bundle / application IDs, environment variables): see
> `docs/brand/ANDEEL_TECHNICAL_IDENTIFIER_DECISION_REGISTER_v1.md`. The assistant's name comes only from
> `apps/api/src/capabilities/brand-identity.ts`. A consent or disclosure text the database versions is never edited for
> the brand (`QAN-BL-BRAND-01`). Record: `docs/brand/ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md`.

These instructions apply to coding agents working in this repository.

## 1. Read before coding
Before any task-specific work, read in this order:
1. `QANDEEL_CURRENT_STATE.md` — what is true now, per domain, and the current step.
2. `QANDEEL_PROJECT_MAP.md` — structure, core rules, where authority lives, what binds over what, and the historical traps.
3. `QANDEEL_PRODUCT_ROADMAP.md` — the one approved plan and its order. It does not authorize implementation.
4. `docs/qandeel-canonical-backlog-v1.md` — the rules, the whole index, and the entries of your step with the archived lines
   they name (BG-05).
5. The task-relevant current canonical record(s) that `QANDEEL_CURRENT_STATE.md` and
   `QANDEEL_PROJECT_MAP.md` point to, including the later amendments that bind over them.
6. Where implementation work requires them, the foundation documents under `docs/implementation-foundation/`,
   starting with:
   1. `QANDEEL_FOUNDATION_FREEZE_v1.0.md`
   2. `QANDEEL_Recommended_TECH_STACK_v1.0.md`
   3. `QANDEEL_PROJECT_SKELETON_v1.0.md`

   Then read the runtime specification(s) relevant to the task.
7. Historical / upstream authority (`docs/canonical-authority/`) only when exact provenance or an audit needs it.

Historical documents may describe themselves as "current" relative to their original date. Current
repository orientation comes from `QANDEEL_CURRENT_STATE.md` plus the later authority it cites.

**One role per document (the Product Owner, 2026-12-29):** Project Map = structure and core rules; Current State = the actual
state; Roadmap = plan, order and dependencies; Backlog = obligations, defects and risks; Future Improvements log = approved later
improvements only; task records = history. State a fact in its one place and link to it. Rewrite the present in place: never append
dated notes to a governing document. `docs/archive/` is history, not the present state; a backlog entry's archived lines stay in force.

Current State and Project Map are locators. The Product Roadmap records Product Owner sequencing but creates no
Product/runtime semantics and does not authorize coding. The task you were given, under its own Task Contract,
defines your scope.

## 2. Source-of-truth rule
Engineering implements canonical contracts; it does not invent missing product logic.
If a genuinely blocking product-contract gap appears, report it explicitly instead of silently redefining ANDEEL.

## 3. Scope discipline
Implement only the requested task. Do not opportunistically add unrelated features, providers, screens, services, engines, or abstractions.
Prefer the simplest implementation compatible with the frozen foundation.

## 4. Architecture constraints
- TypeScript + NestJS backend.
- Modular monolith first; no premature microservices.
- PostgreSQL is primary source of truth.
- Provider-specific AI logic stays behind Model Router adapters.
- Voice-provider-specific logic stays behind Voice Adapter abstractions.
- Memory is user-scoped, selective, bounded, and provenance-aware.
- Conversation Orchestrator owns authoritative turn lifecycle.
- Behavioral Runtime governs visible ANDEEL behavior.
- Safety is a runtime constraint, not just a post-filter.

## 5. Security and privacy
- Never commit secrets or real credentials.
- Never place provider API keys in mobile/client code.
- Default-deny user-scoped resources.
- Preserve explicit user isolation in schema and code.
- Do not log private transcripts, raw audio, memory content, or sensitive data unless the approved contract explicitly requires it.

## 6. Behavioral integrity
Do not turn ANDEEL into a generic chatbot.
Preserve the frozen behavior principles: concise ordinary conversation, minimal intervention, direct questions when appropriate, hypothesis restraint, narrative non-steering, optional reflection, and anti-lecture behavior.

## 7. Testing rule
Every implementation PR must include the smallest meaningful verification for its scope.
Run/build/test what the repository supports. Fix failures before proposing merge.
Do not claim a check passed unless it actually ran successfully.

Every code implementation checkpoint also carries iOS simulator validation (backlog BG-10, PO 2026-11-18):
- real interaction with assertions on the affected journeys, never a build-only or launch-only smoke;
- permanent iOS regression coverage for each platform defect that was fixed;
- Arabic and English, and the responsive sizes, whenever UI, layout, navigation, gestures or presentation change;
- recorded evidence, with every case classified PASS / FAIL / NOT TESTED.

Green Android, Jest or iOS-build results never substitute for it. A pure backend change records an iOS-facing
contract-compatibility check and an impact assessment. A checkpoint whose required iOS validation is unexecuted or
failing is not closed or merge-ready without explicit PO approval. Never weaken a test or bypass the gate to get green.
Scope is proportional to impact (BG-10 clarification, PO 2026-11-25): a change-aware iOS Targeted Gate proves the
changed functionality; the World Gate's scope (pull request or push to main) follows a conservative dependency analysis
plus a functional classification of the change: the full gate when COSMOS rendering, camera, gestures, navigation or a
shared dependency can be affected, or on any doubt; only the relevant COSMOS cases when the change is confined to a
surface its own targeted gate proves; targeted validation is recorded separately, and an unexecuted suite is never
reported as passed.

### 7.1 Validation economy and evidence reuse (backlog BG-11, PO 2026-12-19; binding)
Before executing any task, its plan states:
1. the change-impact analysis;
2. the minimum sufficient validation plan;
3. the existing evidence that stays valid and is reused;
4. the targeted local tests;
5. each required CI job, with its justification;
6. the estimated verification duration and cost;
7. the conditions that would justify broader testing.

Then:
- Prefer deterministic, targeted local verification. Do not rerun unaffected successful checks.
- Consolidate corrections before pushing. Investigate a failed check against the baseline before any rerun, and
  prefer selective job reruns.
- Never cancel a running CI job. Run no comprehensive CI cycle without PO authorisation.
- Never weaken an assertion or hide a regression. BG-10 and the release-validation obligations keep their force;
  BG-11 sets their scope.

## 8. Git / PR discipline
- Work on a dedicated branch.
- Keep each PR focused on one implementation objective.
- Explain what changed, why, what was deliberately not implemented, and how it was verified.
- Do not merge a failing CI change.

## 9. Change-control boundary
The Foundation Freeze may be tuned through configuration where explicitly allowed, but material contract changes require controlled change.
Do not casually alter runtime ownership boundaries, provider abstraction, memory principles, user isolation, safety requirements, or core behavioral principles.

## 10. Task closure discipline
Before claiming a task is `CLOSED / FROZEN`, or preparing the change that closes it:
1. Read `docs/qandeel-canonical-backlog-v1.md`. It is the governance authority; this section only
   makes it hard to overlook.
2. Reconcile every backlog item the task inherited (BG-08) — tombstone it, re-own it to one named
   task, or record why it stays deferred. Silence is not a disposition.
3. Admit any new qualifying cross-task residue (BG-08 / BG-06). A qualifying item must not survive
   only in a review comment, a final report or a task-local note.
4. Update the task's own primary canonical document from its candidate/review banner to its final
   lifecycle state (BG-09), in the same closing change.
5. A Connected Worlds phase (`I-0N`) closes on exactly these terms. Its closure is recorded as an
   `### I-0N closure record` section of the backlog, and its primary canonical record carries the
   `**Phase:**` banner that must reach `CLOSED / FROZEN` in the same change. A phase with no
   standalone document still has one — `I-05`'s is `database/README.md` — and "it has no document"
   is not a reason for its lifecycle state to go unstated. A SLICE is not a phase: `I-07D` closes
   as a slice, under `**Slice:**`, and never through an `### I-07D closure record` heading, which
   would claim a phase closure that did not happen.
6. Leave no successor task responsible for finishing any of the above. Repairing a predecessor's
   closure record is a governance task, not ordinary inheritance.
7. Run `npm run test:task-closure-governance-contract`, which enforces 4 and 5 and the continued
   existence of the rules behind 1–3, and with it the governance-registers contract: index and entries agree, every open
   item has one open owner, nothing is lost or repeated, and the governing documents stay small.
8. Never move required work to the Future Improvements log without the Product Owner's approval of that item, and re-own
   every item your step still holds (BG-12).

## 11. Default engineering bias
When more than one valid implementation exists, prefer:
1. simpler,
2. easier to test,
3. easier for future AI coding agents to understand,
4. lower operational complexity,
5. provider-replaceable,
6. cost-conscious,
while preserving the frozen contracts.

## 12. Cognitive freedom (binding Product Owner directive, 2026-12-22)
**Luna understands. Engineering enables and protects.** This binds ISR-01 Stage 4 and every later intelligence stage.

The model is responsible for meaning: what matters, how facts relate, what is stated as opposed to understood, what
time means, what a natural correction is, how knowledge is organized and what is relevant. Engineering is responsible
for sufficient evidence and context, tools, evidence attribution and traceability, consent and privacy, access control
and ownership integrity, deletion and withdrawal, atomic and reliable execution, data integrity, and economic and
runtime efficiency. Engineering does not replace the model's semantic judgment with rules because rules are easier to test.

An inherited prompt, validator or restriction is not correct merely because an accepted stage shipped it. Protect the
intended capabilities, the privacy guarantees and engineering integrity; do not protect an unnecessary cognitive
restriction; do not reopen unrelated previous-stage work.

**Mandatory review.** Before implementing an intelligence capability, and before any paid evaluation, inspect the
directly affected path (concisely, not as an audit) for any rule, inherited or new, that:
1. forces literal wording instead of preserving meaning;
2. overrides contextual understanding by keyword matching;
3. forces semantic fragmentation;
4. imposes an arbitrary semantic classification;
5. prevents knowledge from evolving naturally;
6. rejects valid knowledge because of superficial text structure;
7. needs an extra model operation to compensate for an avoidable engineering limitation.

For each one found, state the genuine protection it gives, whether it is technically necessary, whether it interferes
with the model's understanding, and whether a simpler mechanism keeps the protection without restricting judgment.
Propose the smallest justified correction. **A new cognitive restriction needs explicit Product Owner authorization.**
Structural text matching is never presented as proof of semantic truth, and passing tests are never presented as proof
of an intelligence improvement.

The first application is recorded in the ISR-01 ARC 2 Stage 4 record
(`docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_ARC2_STAGE4_RECORD_v1.md`, section 5B.6).
