# ANDEEL — Project Map

> **Identity (the Product Owner, 2026-12-19):** the product is **ANDEEL — أنديل** (formerly QANDEEL — قنديل). QANDEEL in older
> text means ANDEEL; file names, IDs and task names keep their spelling.

**Role:** the product's structure, architecture and core rules, and where each authority lives. **Not here:** the actual state
([Current State](QANDEEL_CURRENT_STATE.md)), the plan ([Roadmap](QANDEEL_PRODUCT_ROADMAP.md)), open work
([Backlog](docs/qandeel-canonical-backlog-v1.md)) and dated progress (task records). The earlier map, with every dated note, is in
the [archive](docs/archive/2026-12-reconciliation/PROJECT_MAP_UNTIL_2026-12-29.md).

**What ANDEEL is.** ANDEEL is not a chatbot. Writing, voice notes and calls are ways to reach its intelligence. The product is five
core capabilities, all required and accepted before launch
([decision](docs/final-roadmap/ANDEEL_FIVE_CORE_CAPABILITIES_PO_DECISION_2026-12-29.md), [acceptance matrix](QANDEEL_PRODUCT_ROADMAP.md)):

| Capability | What it is |
|---|---|
| 01 Personal Understanding & Personality Analysis | understands the person and how their life develops, and expresses it in talk, behaviour and the living analysis screen |
| 02 Shared World | understands people together and helps them understand each other; not a group chat with an assistant |
| 03 Public World | people share, find and discuss experiences, with ANDEEL understanding the content |
| 04 Matching & Introductions | finds real compatibility from real understanding, with reasons, restraint, privacy and mutual consent |
| 05 Replay | brings an experience back to watch, hear, understand, keep, share and publish |

**Fixed choices.** One voice, Google Gemini Cruz. Public World is for registered members. Calls between people are a future extension.

**The architecture in one paragraph.** A NestJS modular monolith over PostgreSQL, with an Expo / React Native app. Conversation is
the source. **Reply** answers, **Read** understands each exchange, **Reflect** looks again; all three work over **One Living
Knowledge** that belongs to the person, keeps its sources, and can be corrected or forgotten. The Living Analysis Map shows that
knowledge, and Replay shows how it grew. Shared, Public and Introductions are separate Worlds with their own consent. Luna
understands; engineering enables and protects. Models and voice sit behind replaceable adapters.

---

## 1. Authority precedence

The rules below are the repository's own, each cited to where it is stated.

1. **Later explicit canonical amendments bind over earlier sources.** "Later amendments bind"
   ([`docs/canonical-authority/README.md`](docs/canonical-authority/README.md)). "Where a later canonical record in
   this repository amends it, the later record wins" ([`docs/design/canonical-artifacts/README.md`](docs/design/canonical-artifacts/README.md)
   rule 5). The artifact index's last section lists the amendments that currently bind.
2. **Recovered upstream authority does not override later records.** A historical checkpoint or a frozen
   upstream source never outranks:
   - a T-series amendment;
   - a closed Connected Worlds phase, I-04 … I-07 with their REM remediations;
   - an I-08B design closure;
   - the frozen I-08A Product Shell / IA / Naming foundation and I-08N-01 attention contract where those records own the Product rule;
   - the P1 User Identity / Preferences / QANDEEL Understanding Product closure, which narrowly amends named statements
     of I-08A4, F2 / G2 / G3 and the T-14 sign-in requirement (its §15);
   - the P2 Final Iconography System closure, which supplies the final icon geometry and narrowly supersedes G1.2 §6's
     proof-only icons and the G3.2 proof craft it names, while C3, E1R, F1R2 and the T-series temporal semantics stay
     unchanged (its §13);
   - the P3 Notification & Activity Final Product Realization closure, which consumes I-08N-01 and closes only the
     Product realization I-08N-01 §21 left open. It supersedes no I-08N-01 semantics and keeps G3 §D's Matching rule
     (its §19);
   - the P4 closure and its controlled amendments (P4-C1, P4-C2, the P4-C3R approvals, P4-C4) with APP-OPS-01, each
     binding only in its named scope, and the CW2-08A controlled amendment in its named scope;
   - the [ACE-SP-01 Shared / Public QANDEEL Personality Core controlled amendment](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_ACE-SP-01_SHARED_PUBLIC_PERSONALITY_CORE_CONTROLLED_AMENDMENT_v1.0.md),
     in its named scope: the model-facing guidance of the Shared World and Public World QANDEEL replies. It supersedes
     no CW2 sentence (registered in the [Canonical Authority Index](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md));
   - the [S8A-02 Personality Core v2, then v3, narrow controlled amendment of ACE-SP-01](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8A-02_PERSONALITY_CORE_V2_CONTROLLED_AMENDMENT_v1.0.md),
     in its named scope: the ONE QANDEEL personality core is core v2 in Personal, Shared and Public, and the world-neutral
     paragraph 3, derived by the ACE-SP-01 mapping (binding since the merge of PR #354 as `37812845`, 2026-10-23). It
     supersedes no CW2 sentence. From CP1 (§5.3) it also sets the Shared model input's separated messages and speaker
     labels, narrowly replacing "Names only"; every other ACE-SP-01 boundary stands. From CP3 (§5.4) it also sets, in the
     Personal conversation only, the core v3.2, the leading preference block and the Personal budgets;
   - the [S8A-02 CP2 Shared Attribution Layer controlled amendment](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8A-02_CP2_SHARED_ATTRIBUTION_LAYER_CONTROLLED_AMENDMENT_v1.0.md),
     in its named scope: the Shared World QANDEEL reply only — on gate tiers 1 / 2 one server-only attribution reading and
     the server's notes, under a 6 s FAST / 10 s DEEP total, with fallback to the notes alone (CA-S1 / CA-S2 / CA-S3;
     binding since the merge of the S8A-02 pull request, PR #354 as `37812845`, 2026-10-23). It supersedes no CW2
     sentence (registered in the
     [Canonical Authority Index](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md));
   - **the later intelligence authority wins over the four S8A entries here wherever they differ:** the model is Luna, and Reply,
     Read and Reflect over One Living Knowledge is the one architecture (`INTEL-SEMANTIC-REVIEW-01`, the
     [Product Owner's decision of 2026-12-29](docs/final-roadmap/ANDEEL_FINAL_ROADMAP_PO_DECISIONS_2026-12-29.md) §5;
     in every World, with one shared COSMOS engine: [decision of 2027-01-01](docs/final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md) §8, [Roadmap §4.1](QANDEEL_PRODUCT_ROADMAP.md));
   - the [S8A-03 DeepSeek Structured Functions controlled amendment](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8A-03_DEEPSEEK_STRUCTURED_FUNCTIONS_CONTROLLED_AMENDMENT_v1.0.md),
     in its named scope: the provider, model, transport and output of the seven structured AI functions (DeepSeek Flash,
     Chat Completions with JSON Output, the `SYNTHETIC_ONLY` gate) and the removal of every non-DeepSeek production AI
     path; semantics, ports and validators unchanged (S8A-03 CP1, merged). It supersedes no CW2 sentence (registered in the
     [Canonical Authority Index](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md));
   - the [S8A-03 CP2 Personal Understanding controlled amendment](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8A-03_CP2_PERSONAL_UNDERSTANDING_CONTROLLED_AMENDMENT_v1.0.md),
     in its named scope: one background structured acquisition call (a QIR-001 §7 exception; the foreground unchanged),
     QIR-005 v2 (four provider effects, cap 4), a model-assisted extraction stage beside the unchanged deterministic
     Memory Write Evaluator, and a semantic index path for Memory retrieval with no model call at read time (S8A-03 CP2, merged); its §9 adds the Living Personal Memory design
     corrections after CP3 (a read-time CORE / CURRENT picture inside the unchanged MEMORY slice, family relationship
     knowledge, verified restatements and endings). It supersedes, once effective, the quoted
     sentences of QIR-001 rule 7, QIR-005 §2 / §3 and Memory Retrieval v1, and adds to the Memory Write Evaluator v1;
     it supersedes no CW2 sentence (registered in the
     [Canonical Authority Index](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md));
   - the [CW2-06A Matching Onboarding Preparation and Assistance controlled amendment](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_CW2-06A_MATCHING_ONBOARDING_PREPARATION_ASSISTANCE_CONTROLLED_AMENDMENT_v1.0.md),
     in its named scope: the pre-enrollment preparation draft, the separate `MATCHING_ONBOARDING_ASSISTANCE` consent
     family and the declared sex fact (`CA-09` part 1), added to CW2-06 §4–§5, §7 and §9 (S6-01, binding on the merge
     of the pull request that carries it). It supersedes no CW2-06 sentence and keeps the six `0149` commands closed.

   Source: [`docs/canonical-authority/README.md`](docs/canonical-authority/README.md), "What this directory is not".
3. **Current records do not erase upstream history.** Upstream sources stay preserved byte-exact as the
   original authority for their own stage. A later record narrows or implements them. It does not delete
   them ([`CANONICAL_AUTHORITY_INDEX.md`](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md)).
4. **The backlog is governance, not Product authority.** "Nothing here defines runtime semantics, and no
   reader may implement from an entry" (BG-07, [`docs/qandeel-canonical-backlog-v1.md`](docs/qandeel-canonical-backlog-v1.md)).
   Severity is not priority (backlog §2).
5. **A preserved proof is not a decision.** The canonical-artifacts directory is a
   "PRESERVATION RECORD — NOT A DESIGN DECISION". G3 §A freezes three decisions and one disposition, and
   everything else in the G3 proofs "remains evidence". The assurance register's "remediation direction"
   is evidence, not a decision ([`docs/assurance/connected-worlds/README.md`](docs/assurance/connected-worlds/README.md)).
6. **A lifecycle comes from a closure record,** never from a proof board, a package's self-description, a
   file's existence or its position in a list (§4).
7. **Engineering implements canonical contracts and does not invent missing product logic**
   ([`AGENTS.md`](AGENTS.md) §2).

---

## 2. Top-level repository map

| Path | What it is |
|---|---|
| [`README.md`](README.md) | repository entry point and local development instructions |
| [`AGENTS.md`](AGENTS.md) | guardrails and the reading order for coding agents |
| [`package.json`](package.json), [`package-lock.json`](package-lock.json), [`tsconfig.base.json`](tsconfig.base.json) | root npm workspace (`apps/*`, `packages/*`), and one lockfile |
| [`.env.example`](.env.example) | names of local integration variables. The real `.env` is ignored |
| [`apps/api/`](apps/api/README.md) | NestJS backend. `src/` holds the conversation, intelligence, memory, hypothesis, question, human-model (HIM), thread / focus / live-focus, historical-projection, post-response, runtime-events and health modules, plus `connected-worlds/` (the server-side kernel and authority services) |
| [`apps/mobile/`](apps/mobile/README.md) | React Native + Expo client for the Living Analysis Map: `src/state`, `map`, `timeline`, `temporal-navigation`, `return-navigation`, `orientation-chrome`, `motion`, `responsive`, `integration`, `recovery`, `runtime-entry` and others |
| [`packages/runtime/`](packages/runtime/README.md) | `@andeel/runtime`, the type-only wire contracts shared by API and mobile |
| [`database/`](database/README.md) | PostgreSQL / Supabase: `migrations/` (0001–0328 on `main`; `0329`–`0332` R3 WP4-B, `0340`–`0341` R3 WP5, `0342` R3 WP6; next `0343`), `tests/`, the `verify-migration-NNNN.mjs` verifiers and the focused-verification runner. Its README is also the canonical record of Connected Worlds `I-05` |
| [`tests/`](tests/) | root static contract gates (`*-contract.test.mjs`), including `task-closure-governance-contract.test.mjs` and `forward-safety-contract.test.mjs` |
| [`scripts/`](scripts/) | `preflight.mjs`, integration diagnostics, and the T-12 / T-13 Phase-M device-validation helpers |
| [`infra/`](infra/README.md) | placeholder for deployment configuration |
| [`.github/workflows/`](.github/workflows/) | API CI, Mobile CI, the iOS World and targeted gates, focused database verification, and `merge-gate`, the check `main` requires; the finished one-time workflows were removed in R2 |
| [`docs/`](docs/README.md) | implementation-facing specifications and records, and the docs index |
| [`docs/final-roadmap/`](docs/final-roadmap/) | the Product Owner's three decisions of 2026-12-29, the final reconciliation, the R1 closure and step contracts |
| [`docs/archive/`](docs/archive/2026-12-reconciliation/README.md) | earlier versions of the governing documents, byte for byte. History, not the present state |
| [`docs/implementation-foundation/`](docs/implementation-foundation/README.md) | the Engineering Foundation set: Foundation Freeze, Tech Stack, Project Skeleton, Core Runtime, Model Router, Memory, Conversation Orchestrator, Safety and Behavioral Runtime |
| [`docs/canonical-authority/`](docs/canonical-authority/README.md) | recovered authority missing from GitHub: Experience Architecture Stages 0–6, Connected Worlds v2 CW2-00 … CW2-08, plus final I-08A Product Shell / IA / Naming and I-08N-01 Notification / Proactive Attention authority. Preservation, **not the entry point** |
| [`docs/design/`](docs/design/) | design-track records: `phase-v/`, `phase-vi/`, the I-08B3.1-G closures in `i-08b3.1-g1.1/`, `i-08b3.1-g1.2/`, `i-08b3.1-g2/`, `i-08b3.1-g2.3/` and `i-08b3.1-g3/`, the P2-A iconography proof package in `p2-iconography/` (evidence for the P2 closure), the P3-A notification & Activity proof package in `p3-notifications/` (evidence for the P3 closure), and the P4-C comparative proof in `p4-shell/` and the P4-C3 residual visual + copy proof in `p4-residual/` (evidence for the P4 closure) |
| [`docs/p4/`](docs/p4/P4_READ_FIRST.md) | P4's local evidence and reconciliation package, **final**: the 66-row residual census, the **closed** `APP-OPS-01` App ↔ Company Operations contract (`CLOSED / FROZEN`; the file keeps its `_CANDIDATE` path), the final carry-forward matrix, the resolved decision queue and the final authority compatibility matrix. P4's primary closure record is [`QANDEEL_P4_FINAL_CLOSURE_v1.0.md`](docs/canonical-authority/final-product-experience/p4/QANDEEL_P4_FINAL_CLOSURE_v1.0.md); read it first |
| [`docs/design/canonical-artifacts/`](docs/design/canonical-artifacts/README.md) | byte-exact final Product / design artifacts: I-08B1, brand, typography, I-08B3.1 A–G proofs. Located by its index |
| [`docs/assurance/connected-worlds/`](docs/assurance/connected-worlds/README.md) | the `QAN-CW-ASSURE-01` findings register. **Evidence only** |

---

## 3. Where do I look for…?

| Looking for | Start at | Then |
|---|---|---|
| current project state | [`QANDEEL_CURRENT_STATE.md`](QANDEEL_CURRENT_STATE.md) | the primary record it cites |
| current forward roadmap / sequencing | [`QANDEEL_PRODUCT_ROADMAP.md`](QANDEEL_PRODUCT_ROADMAP.md) | use it for ordering only; a concrete task still needs its own Task Contract |
| open obligations | [`docs/qandeel-canonical-backlog-v1.md`](docs/qandeel-canonical-backlog-v1.md) §4–§5 | the archived lines the item names |
| historical Experience Architecture (Stages 0–6) | [`docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md`](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md) | its "Superseded by / later amendments" column |
| current Product / design canon | [`docs/design/canonical-artifacts/QANDEEL_CANONICAL_ARTIFACT_INDEX.md`](docs/design/canonical-artifacts/QANDEEL_CANONICAL_ARTIFACT_INDEX.md) | its "Later amendments that override preserved sources" table |
| the Living Analysis world (visual) | [`docs/design/canonical-artifacts/living-analysis/README.md`](docs/design/canonical-artifacts/living-analysis/README.md) (I-08B1) | `QAN-BL-VIS-01` |
| the Living Analysis Map (runtime) | [`docs/living-analysis-map-runtime-v1.md`](docs/living-analysis-map-runtime-v1.md) (T-04), [`docs/final-living-analysis-map-integration-v1.md`](docs/final-living-analysis-map-integration-v1.md) (T-12) | [`apps/mobile/README.md`](apps/mobile/README.md), `apps/mobile/src/` |
| time, Timeline, Return, chrome | [`docs/timeline-presentation-window-v1.md`](docs/timeline-presentation-window-v1.md) (T-05), [`docs/temporal-navigation-layer-v1.md`](docs/temporal-navigation-layer-v1.md) (T-06), [`docs/return-navigation-layer-v1.md`](docs/return-navigation-layer-v1.md) (T-07), [`docs/inspection-orientation-return-chrome-v1.md`](docs/inspection-orientation-return-chrome-v1.md) (T-08) | the G2.3 and G3 amendments below |
| motion, responsive layout | [`docs/living-analysis-map-motion-system-v1.md`](docs/living-analysis-map-motion-system-v1.md) (T-10), [`docs/responsive-recomposition-v1.md`](docs/responsive-recomposition-v1.md) (T-11) | [`docs/visual-motion-authority-boundary-v1.md`](docs/visual-motion-authority-boundary-v1.md) (QAN-GOV-02) |
| Product shell / Global navigation / canonical naming / first use | [`I-08A4`](docs/canonical-authority/final-product-experience/i-08a/QANDEEL_I-08A4_CLOSURE_SYNTHESIS_CANONICAL_PRODUCT_SHELL_IA_NAMING_DECISION_RECORD.md) | later G1.1 / G1.2 Product naming and shell amendments bind where explicit, and so does P1 (below); the P3 closure adds the separate non-Analysis Activity entry (below); the [W1B-01 controlled amendment](docs/canonical-authority/final-product-experience/w1b/QANDEEL_W1B01_FIRST_USE_WELCOME_FIRST_CONVERSATION_OPENING_CONTROLLED_AMENDMENT_v1.0.md) supersedes the COPY of §14 (first-use Welcome) and §15 (First Conversation Opening) only |
| account identity, identifiers, sign-in / sign-up Product semantics, General Settings, Memory versus QANDEEL Understanding, appearance preference, exposure boundaries, Introduction image stages | [P1 closure](docs/qandeel-p1-user-identity-preferences-understanding-canonical-closure.md) | its §15 precedence matrix names every earlier statement it supersedes; its §16 lists only implementation/runtime carry-forwards, not open Product Owner decisions. Change Email, Security & Login v1, the Shared ID format, app language, accessibility preferences, Export and Delete Account are decided by the later [W3-PDG-01 closure](docs/canonical-authority/final-product-experience/w3/QANDEEL_W3_PDG01_ACCOUNT_SECURITY_PRIVACY_PRODUCT_DECISION_CLOSURE_v1.0.md), which is Product authority only, implements nothing, and blocks account deletion across Connected Worlds (`QAN-BL-ACCT-01`) |
| iconography: signature glyphs, navigation glyphs, the Call Rail, the Temporal Spine + Aperture, utility-glyph sourcing, icon motion, icon RTL / accessibility | [P2 closure](docs/qandeel-p2-final-iconography-canonical-closure.md) | geometry by reference to the P2-A package ([`P2_READ_FIRST.md`](docs/design/p2-iconography/QANDEEL_P2-A_FINAL_ICONOGRAPHY_INTEGRATED_VISUAL_PROOF/P2_READ_FIRST.md), `docs/P2_ICON_GEOMETRY_SPEC.md`, `source/src/`); material stays C3's, state stays E1R's, temporal semantics stay T-05 … T-08's; its §13 precedence matrix |
| the Conversation / Analysis shell | [`docs/design/i-08b3.1-g1.1/QANDEEL_G1_1_CANONICAL_CLOSURE_AND_AMENDMENTS.md`](docs/design/i-08b3.1-g1.1/QANDEEL_G1_1_CANONICAL_CLOSURE_AND_AMENDMENTS.md), [`docs/design/i-08b3.1-g3/QANDEEL_G3_CANONICAL_CLOSURE.md`](docs/design/i-08b3.1-g3/QANDEEL_G3_CANONICAL_CLOSURE.md) | [`G2_F2_ANALYSIS_SHELL_CONTROLLED_AMENDMENT.md`](docs/design/i-08b3.1-g3/G2_F2_ANALYSIS_SHELL_CONTROLLED_AMENDMENT.md), [`T11_T12_TEMPORAL_ORIENTATION_CONTROLLED_AMENDMENT.md`](docs/design/i-08b3.1-g3/T11_T12_TEMPORAL_ORIENTATION_CONTROLLED_AMENDMENT.md), [`T11_RETURN_PRESENTATION_CONTROLLED_AMENDMENT.md`](docs/design/i-08b3.1-g2.3/T11_RETURN_PRESENTATION_CONTROLLED_AMENDMENT.md) |
| Matching / Introductions | runtime: [`docs/matching-introduction-runtime-v1.md`](docs/matching-introduction-runtime-v1.md) (I-07). Product: [`docs/design/i-08b3.1-g2.3/QANDEEL_G2_3_CANONICAL_CLOSURE.md`](docs/design/i-08b3.1-g2.3/QANDEEL_G2_3_CANONICAL_CLOSURE.md) and G3 §D | architecture: [CW2-06](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_CW2-06_INTRODUCTIONS_MATCHING_RUNTIME_ARCHITECTURE_v1.0_FROZEN.md); the artifact index's Matching table |
| Replay | runtime: [`docs/replay-runtime-v1.md`](docs/replay-runtime-v1.md) (I-06; §64 the S7-01 amendment). Personal Replay boundary: migration `0169`, `apps/api/src/replay` ([S7-01 record](docs/e2e/QANDEEL_S7_01_IMPLEMENTATION_RECORD_v1.md)). Placement: G1.1 closure | architecture: [CW2-05](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_CW2-05_REPLAY_RUNTIME_ARCHITECTURE_v1.0_FROZEN.md); the artifact index's Replay table |
| Connected Worlds (Shared, Public) | [`docs/shared-world-lifecycle-conversation-runtime-v1.md`](docs/shared-world-lifecycle-conversation-runtime-v1.md) (I-04), [`database/README.md`](database/README.md) (I-02, I-03, I-05 and the REM sections) | the CW2 architecture in [`docs/canonical-authority/connected-worlds-v2/`](docs/canonical-authority/connected-worlds-v2/architecture/); `apps/api/src/connected-worlds/`. Shared Product integration: the [S4-01 record](docs/e2e/QANDEEL_S4_01_SHARED_WORLD_REACHABILITY_INVITATION_BIRTH_IMPLEMENTATION_RECORD_v1.md) (merged, PR #310; migration `0138`, `apps/api/src/shared-world/`, `apps/mobile/src/shared-world/`) the [S4-02 record](docs/e2e/QANDEEL_S4_02_SHARED_CONVERSATION_MATERIAL_IMPLEMENTATION_RECORD_v1.md) (merged, PR #311; migration `0139`, the reply composition in `apps/api/src/connected-worlds/material-commit/`) and the [S4-03 record](docs/e2e/QANDEEL_S4_03_SHARED_LIFECYCLE_GOVERNANCE_IMPLEMENTATION_RECORD_v1.md) (merged; migration `0140`, `apps/api/src/shared-world/shared-world-lifecycle.*`, Manage World / the ended World in `apps/mobile/src/shared-world/`, the former-member own-material page in `apps/mobile/src/settings/`) |
| Voice / Live Call | [`docs/design/i-08b3.1-g1.2/QANDEEL_G1_2_CANONICAL_CLOSURE.md`](docs/design/i-08b3.1-g1.2/QANDEEL_G1_2_CANONICAL_CLOSURE.md) (Product); the call controls' drawing is the [P2 closure](docs/qandeel-p2-final-iconography-canonical-closure.md)'s Call Rail A; the non-signal Voice visual language is the [P4 closure](docs/canonical-authority/final-product-experience/p4/QANDEEL_P4_FINAL_CLOSURE_v1.0.md) §6 | the [Voice Runtime contract](docs/voice-runtime-v1.md); the [S8B-01 amendment](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8B-01_VOICE_RUNTIME_CONTROLLED_AMENDMENT_v1.0.md); built and merged behind closed gates (the S8B records in `docs/e2e/`) |
| notifications / proactive attention, Activity, badges, the Attention Strip, Lock Screen labels, notification settings, Quiet Hours, frequency ceilings | [`I-08N-01`](docs/canonical-authority/final-product-experience/i-08n/QANDEEL_I-08N-01_FINAL_CLOSURE_PACKAGE.md) — the foundational semantics (truth, authority, privacy, interruption classes, Direct Entry, disclosure, speaker identity); then the [P3 closure](docs/qandeel-p3-notification-activity-final-realization-canonical-closure.md) — the final Product realization | evidence: the [P3-A package](docs/design/p3-notifications/QANDEEL_P3-A_NOTIFICATION_ACTIVITY_INTEGRATED_VISUAL_PROOF/P3_READ_FIRST.md), by reference; the P3 §19 precedence matrix. G3 §D's Matching-during-Live-Call rule stays binding. Implementation: the [A3-01 record](docs/e2e/QANDEEL_A3_01_ACTIVITY_ATTENTION_INAPP_PRODUCTION_IMPLEMENTATION_RECORD_v1.md) (merged, PR #307; `apps/api/src/activity/`, `apps/mobile/src/activity/`, migration `0136`); platform delivery: the [A3-02 record](docs/e2e/QANDEEL_A3_02_NATIVE_PUSH_PLATFORM_DELIVERY_IMPLEMENTATION_RECORD_v1.md) (merged, PR #308; `apps/api/src/push/`, `apps/mobile/src/push/`, migration `0137`) |
| database and migrations | [`database/README.md`](database/README.md) | `database/migrations/`, `database/tests/`, [`docs/local-focused-database-verification-v1.md`](docs/local-focused-database-verification-v1.md) |
| mobile implementation | [`apps/mobile/README.md`](apps/mobile/README.md) | `apps/mobile/src/`; [`docs/mobile-runtime-entry-preconditions-v1.md`](docs/mobile-runtime-entry-preconditions-v1.md), [`docs/recovery-persistence-v1.md`](docs/recovery-persistence-v1.md), [`docs/mobile-product-sign-in-gateway-v1.md`](docs/mobile-product-sign-in-gateway-v1.md) |
| runtime behaviour (conversation, safety, behaviour) | [`docs/implementation-foundation/`](docs/implementation-foundation/README.md) | [`docs/foundation-freeze-v1.md`](docs/foundation-freeze-v1.md); the QIR records via [`docs/README.md`](docs/README.md) |
| security | [`docs/implementation-foundation/QANDEEL_SAFETY_RUNTIME_v1.0.md`](docs/implementation-foundation/QANDEEL_SAFETY_RUNTIME_v1.0.md), [`docs/t12-auth-storage-at-rest-disposition-v1.md`](docs/t12-auth-storage-at-rest-disposition-v1.md) | `QAN-BL-SEC-01`, `QAN-BL-CW-01`; [CW2-08](docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_CW2-08_SAFETY_MODERATION_ENTITLEMENTS_LAUNCH_v1.0_FROZEN.md); [`docs/assurance/connected-worlds/README.md`](docs/assurance/connected-worlds/README.md) |
| CI | [`.github/workflows/`](.github/workflows/) | [`docs/native-ci-build-validation-decoupling-v1.md`](docs/native-ci-build-validation-decoupling-v1.md), [`docs/local-focused-database-verification-v1.md`](docs/local-focused-database-verification-v1.md) |
| local development | [`README.md`](README.md) "Local development" | [`.env.example`](.env.example), [`scripts/preflight.mjs`](scripts/preflight.mjs), [`database/README.md`](database/README.md), [`apps/mobile/README.md`](apps/mobile/README.md) |
| closure governance | [`AGENTS.md`](AGENTS.md) §10; backlog BG-08, BG-09 and §9 | `npm run test:task-closure-governance-contract` |
| P4 residual decisions: shell / small chrome, brand ratification, static launch / gateway, the lantern boundary, non-signal Voice visuals, residual copy | [P4 final closure](docs/canonical-authority/final-product-experience/p4/QANDEEL_P4_FINAL_CLOSURE_v1.0.md) | then, in order: the [P4 census](docs/p4/P4_RESIDUAL_GAP_CENSUS.md) and [carry-forward matrix](docs/p4/P4_CARRY_FORWARD_MATRIX.md); the P4-C1 / P4-C2 / P4-C3R / P4-C4 records in [`docs/canonical-authority/final-product-experience/p4/`](docs/canonical-authority/final-product-experience/p4/); evidence [P4-C3](docs/design/p4-residual/QANDEEL_P4-C3_RESIDUAL_VISUAL_COPY_PROOF/P4C3_READ_FIRST.md) |
| the language of fixed Arabic copy (neutral or simplified Modern Standard Arabic, gender-considerate) as against QANDEEL's adaptive conversation | the Product Owner's binding QANDEEL-wide rule (2026-10-13), recorded in the [Stage 6 WP0 record](docs/e2e/QANDEEL_S6_WP0_MATCHING_INTRODUCTIONS_REPO_TRUTH_GAP_CENSUS_v1.md) §14.1; the default language of generated conversation in §14.14 (D4) | the [fixed-copy conflict census](docs/e2e/QANDEEL_S6_WP0_ARABIC_FIXED_COPY_MSA_CONFLICT_CENSUS_v1.md); frozen or approved copy changes only by a controlled Copy Amendment that the Product Owner approves; until then the rule binds every new or amended fixed string, and the conflicting frozen language authorities stay in force as written; generated conversation with no determinable preference or dialect defaults to neutral simplified Modern Standard Arabic, never to Egyptian (D4). LANG-01 (merged): the approved wording of all 109 units is in the [LANG-01 resolved manifest](docs/e2e/lang-01/QANDEEL_LANG_01_RESOLVED_APPROVAL_MANIFEST_v1.json); the language authorities and the 87 frozen or approved strings are amended by the [LANG-01 controlled amendment](docs/canonical-authority/final-product-experience/lang/QANDEEL_LANG01_ARABIC_LANGUAGE_AUTHORITY_FIXED_COPY_CONTROLLED_AMENDMENT_v1.0.md) and, for G2.3, the [G2.3 one](docs/design/i-08b3.1-g2.3/G2_3_LANG01_MATCHING_COPY_CONTROLLED_AMENDMENT.md) |
| App ↔ Company Operations: operational telemetry, the private-content boundary, Company → App controls | the closed [APP-OPS-01](docs/p4/APP_OPS_01_COMPANY_OPERATIONS_CONTRACT_CANDIDATE.md) | the [P4 compatibility matrix](docs/p4/P4_AUTHORITY_COMPATIBILITY_MATRIX.md); CW2-08 / CW2-08A; the telemetry, outbox and health records |
| what a user can actually do today, per user moment; the End-to-End gap matrix | [`docs/e2e/E2E01_READ_FIRST.md`](docs/e2e/E2E01_READ_FIRST.md) | the census, gap matrix and proposed closure waves it links. Evidence only: each row cites the record that decides it |

---

## 4. Lifecycle / closure map

There is one primary record per closed track. Reach anything finer through that record.

| Track | Primary closure record | Locator for the rest |
|---|---|---|
| Engineering Foundation v1 | [`docs/foundation-freeze-v1.md`](docs/foundation-freeze-v1.md) | [`docs/README.md`](docs/README.md) "Foundation closure" |
| Human Intelligence Activation | [`docs/human-intelligence-activation-freeze-v1.md`](docs/human-intelligence-activation-freeze-v1.md) | [`docs/README.md`](docs/README.md) |
| Integrated Intelligence Runtime (QIR) | [`docs/integrated-intelligence-runtime-phase-freeze-v1.md`](docs/integrated-intelligence-runtime-phase-freeze-v1.md) | [`docs/README.md`](docs/README.md) (QIR-001 … QIR-008) |
| Experience Architecture Stage 5 | [Stage 5 Final Freeze Record](docs/canonical-authority/experience-architecture/stage5/QANDEEL_STAGE5_FINAL_FREEZE_RECORD_v1.md) | [`CANONICAL_AUTHORITY_INDEX.md`](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md) |
| Experience Architecture Stage 6 | [Stage 6 Final Freeze Record](docs/canonical-authority/experience-architecture/stage6/final-authority/freeze-records/QANDEEL_STAGE6_FINAL_FREEZE_RECORD_v1.md) | [`CANONICAL_AUTHORITY_INDEX.md`](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md) |
| T-10, T-11, T-12, T-13, T-14 | their own documents; T-12 BG-08 tombstones in the backlog §6 | backlog §9 closure records |
| Connected Worlds I-04, I-05, I-06, I-07 | [I-04](docs/shared-world-lifecycle-conversation-runtime-v1.md), [I-05](database/README.md), [I-06](docs/replay-runtime-v1.md), [I-07](docs/matching-introduction-runtime-v1.md) | backlog `### I-0N closure record` sections |
| Connected Worlds v2 architecture | [architecture closure](docs/canonical-authority/connected-worlds-v2/closure/QANDEEL_CONNECTED_WORLDS_V2_ARCHITECTURE_CLOSURE_v1.0.md) | [`CANONICAL_AUTHORITY_INDEX.md`](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md) |
| Phase V | [`docs/design/phase-v/README.md`](docs/design/phase-v/README.md) | its `ARCHIVE-MANIFEST.md` |
| VI-01, VI-02 | [VI-01](docs/design/phase-vi/vi-01-bilingual-product-language/README.md), [VI-02](docs/design/phase-vi/vi-02-analysis-navigation-density/README.md) | their `ARCHIVE-MANIFEST.md` |
| I-08A Product Shell / IA / Naming | [`I-08A4 closure synthesis`](docs/canonical-authority/final-product-experience/i-08a/QANDEEL_I-08A4_CLOSURE_SYNTHESIS_CANONICAL_PRODUCT_SHELL_IA_NAMING_DECISION_RECORD.md) | [`CANONICAL_AUTHORITY_INDEX.md`](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md); later G1.1 / G1.2 amendments |
| P1 User Identity / Preferences / QANDEEL Understanding | [P1 canonical closure](docs/qandeel-p1-user-identity-preferences-understanding-canonical-closure.md) (`CLOSED / FROZEN`) | its §15 precedence matrix |
| P2 Final Iconography System | [P2 canonical closure](docs/qandeel-p2-final-iconography-canonical-closure.md) (`CLOSED / FROZEN`) | its §13 precedence matrix; evidence [P2-A package](docs/design/p2-iconography/QANDEEL_P2-A_FINAL_ICONOGRAPHY_INTEGRATED_VISUAL_PROOF/P2_READ_FIRST.md) |
| P3 Notification & Activity Final Product Realization | [P3 canonical closure](docs/qandeel-p3-notification-activity-final-realization-canonical-closure.md) (`CLOSED / FROZEN`) | its §19 precedence matrix; evidence [P3-A package](docs/design/p3-notifications/QANDEEL_P3-A_NOTIFICATION_ACTIVITY_INTEGRATED_VISUAL_PROOF/P3_READ_FIRST.md) |
| P4 Remaining Product / Visual Gaps Census & Closure, with APP-OPS-01 | [P4 final closure](docs/canonical-authority/final-product-experience/p4/QANDEEL_P4_FINAL_CLOSURE_v1.0.md) (`CLOSED / FROZEN`, merged through PR #280 at `d6d0999dea26ba97b595e8a97e1a630eb659874f`) | 1. that record; 2. the final local evidence and census, [`docs/p4/`](docs/p4/P4_READ_FIRST.md); 3. the closed [APP-OPS-01](docs/p4/APP_OPS_01_COMPANY_OPERATIONS_CONTRACT_CANDIDATE.md); 4. the [carry-forward matrix](docs/p4/P4_CARRY_FORWARD_MATRIX.md); backlog (archived register) |
| I-08N-01 Notification / Proactive Attention | [`I-08N-01 final closure package`](docs/canonical-authority/final-product-experience/i-08n/QANDEEL_I-08N-01_FINAL_CLOSURE_PACKAGE.md) | [`CANONICAL_AUTHORITY_INDEX.md`](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md); G3 §D for the compatible Matching-during-call rule; the P3 closure for the final Product realization |
| I-08B1 Living Analysis World | [`docs/design/canonical-artifacts/living-analysis/README.md`](docs/design/canonical-artifacts/living-analysis/README.md) | the artifact index |
| I-08B3.1-C Living Brass | [`C3_FINAL_CLOSURE_RECORD.md`](docs/design/canonical-artifacts/living-brass/i-08b3.1-c3/docs/C3_FINAL_CLOSURE_RECORD.md) | the artifact index |
| I-08B3.1 A, B, D, E, F; I-08B2.5 brand; I-08B3.0 typography | the artifact index row per domain, which states each lifecycle and its evidence | [`QANDEEL_CANONICAL_ARTIFACT_INDEX.md`](docs/design/canonical-artifacts/QANDEEL_CANONICAL_ARTIFACT_INDEX.md) |
| I-08B3.1-G (G1.1, G1.2, G2, G2.3, G3, parent G) | [`docs/design/i-08b3.1-g3/QANDEEL_G3_CANONICAL_CLOSURE.md`](docs/design/i-08b3.1-g3/QANDEEL_G3_CANONICAL_CLOSURE.md) §J | G3 §J names each stage's record |
| Personal intelligence, `INTEL-SEMANTIC-REVIEW-01` (development closed 2026-12-27, formal acceptance NOT MET) | [Stage 7 record](docs/e2e/intel-semantic-review-01/ANDEEL_STAGE7_RECORD.md) | [`docs/e2e/intel-semantic-review-01/`](docs/e2e/intel-semantic-review-01/) |
| Governance (QAN-GOV-01 … 03) | [`docs/qandeel-canonical-backlog-v1.md`](docs/qandeel-canonical-backlog-v1.md) | [`docs/visual-motion-authority-boundary-v1.md`](docs/visual-motion-authority-boundary-v1.md) (GOV-02) |

Some tracks are implemented but have no final lifecycle record: T-01 … T-08, T-12P, and Connected Worlds
I-01 … I-03. The [archived Current State](docs/archive/2026-12-reconciliation/CURRENT_STATE_UNTIL_2026-12-29.md) §3 (lines 1836–1935) describes each one and does not call any of them closed.

---

## 5. Standing constraints: capacity, speed and economy

Binding text: the [archived map](docs/archive/2026-12-reconciliation/PROJECT_MAP_UNTIL_2026-12-29.md), lines 1053–1107, **still in force**. Owner: R10; Credits: R9b.

**GCR-01 — Growth & Capacity Readiness (launch gate, not started).**

| Tier | To prove | Before |
|---|---|---|
| 1,000 people | 1,000 separate accounts acting at once, including **1,000 simultaneous real-time calls** | public launch |
| 10,000 people | the same, revalidated | 1,000 registered |
| 50,000 people | the same, revalidated | 10,000 registered |

- Each tier needs free multi-instance proof, confirmed provider capacity with a scoped paid proof approved by the Product Owner, a
  cost plan, and evidence of privacy, safety, consistency and speed. Stand-ins alone are not enough. The case of everyone at once
  is a proof target, not a forecast. The Product Owner has not cancelled it.
- Refusing traffic above a proven tier is right. Refusing it within the tier is a failure.
- **GCR-01-A, before voice launch:** background analysis adds at most **+50 ms P50 and +100 ms P95** to First Audio against the
  same-run baseline, in the SHIPPED, CALIBRATED and CONSERVATIVE settings; a spoken turn reaches Live Focus within **2 s at P95**.
  Measured misses stay open: +69 / +131 ms, and 3.9 s. Analysis is never dropped to pass.
- **Functional blocker:** a sudden server crash must not lose words a person has already spoken (`QAN-BL-VOICE-07`).

**Credits and economy.**

- Entitlement limits actions, not ownership. Running out never deletes data, and Credits never change consent, ownership or truth.
- One unified monthly balance across all services, Replay included. Reserved before the work, settled after it, no final charge for
  a failed, undelivered job, and no double charge.
- **No independent daily allowance** (`QAN-BL-INTEL-08`). No global spending cap that stops service for people who have Credits:
  monitor and alert instead. Concurrency limits protect resources; they are not a price.
- No price, rate, allowance, rollover or top-up is set. The figures of 650 and 1,000 EGP in old text are illustrations.
- Existing gains in cost, caching and reuse of knowledge are kept.

---

## 6. Historical and superseded traps

Each of these has misled, or could mislead, a new reader or agent. The documents themselves are
historical and are not edited. Only the entry points that pointed at them were corrected.

| Trap | What it says | What is true now |
|---|---|---|
| A migration-seeded IMMUTABLE policy row read as calibration (`0191` `call_analysis_policy_v1`, `daily_attempt_budget` = 2000 per UTC day) | "L5: three attempts, then PARKED and retried later within the daily budget" (a cost bound) | the row encodes a per-user calendar-day ration of funded use that no canonical economy decision made; the Product Owner rejected artificial daily rationing on 2026-12-01 (`QAN-BL-INTEL-08`, Issue #421). Check seeded numeric policy against the Roadmap's economy section instead of treating it as calibration |
| [Core Checkpoint v2](docs/canonical-authority/experience-architecture/core-checkpoint/QANDEEL_CANONICAL_CORE_CHECKPOINT_v2.md) | `Status: CURRENT CANONICAL ENTRY POINT` | current **as of 2026-09-03** only. Historical / upstream. Its frozen North Star is still quoted by the Current State. The current entry point is `QANDEEL_CURRENT_STATE.md` |
| Navigation Checkpoint `START_HERE.md`, `NEXT_STAGE_HANDOFF.md`, `README_UPLOAD_TO_NEW_CHAT.md` | "NEXT: Stage 5"; "We are starting Stage 5" | Stage 5 and Stage 6 both closed on 2026-09-03, and implementation has run since |
| The Connected Worlds architecture closure | "Implementation: NOT STARTED", "next phase", and a §14 plan numbered I-00 … I-10 | implementation ran through I-01 … I-07 ([`CANONICAL_AUTHORITY_INDEX.md`](docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md)). The executed phase numbers differ from §14, so resolve an `I-0N` against the closed record that uses it |
| Older `CW-00` / `CW-01` / `CW-02` reports | "NOT FROZEN / NOT SELF-APPROVED" | not in the repository and not authority. CW2-00 §1 supersedes them |
| `docs/README.md` Phase VI section | "IN PROGRESS", "VI-02 visual morphology — OPEN / carried into VI-03", "Next task: VI-03" | now marked `HISTORICAL TRACK STATE — SUPERSEDED BY LATER CANONICAL WORK`. VI-03 is not the next task. The same "next task: VI-03" wording inside the frozen VI-02 archive is historical too |
| [T-12 §12](docs/final-living-analysis-map-integration-v1.md) | "No canonical visual freeze later than VI-02 exists at this baseline" | true at T-12's baseline. The I-08B design closures came later. The production Map paint is still the placeholder, though |
| [`apps/mobile/README.md`](apps/mobile/README.md) opening | "technical foundation only", "Do not implement product screens…" | written at T-01. The same file's later sections record T-02 … T-13 |
| [`apps/api/README.md`](apps/api/README.md) "Current scope" | the first conversation endpoints | later controllers exist under `apps/api/src/conversation/`. Treat that section as the first vertical slice, not the full API |
| [`docs/implementation-foundation/README.md`](docs/implementation-foundation/README.md) | "The original Word documents remain the canonical archive" | those Word files are not in the repository. The Experience Architecture and Connected Worlds upstream authority is now in `docs/canonical-authority/` |
| I-08A / I-08N-01 Product-track identifiers and `I-08B…` design-track identifiers | the same `I-08` prefix as the Connected Worlds phase numbering | these are Product/design tracks under the Final Product Experience program, not Connected Worlds phase identifiers. `I-08B3.1-G3` explicitly says it "is a design-track identifier, not Connected Worlds phase `I-08`" |
| G3 §D notification-context prose | says the repository had no canonical notification Product behavior to reference at that time | historical for behaviour. The recovered I-08N-01 final closure is the frozen foundational attention contract, and the P3 closure is its final Product realization: together they are the current Product attention authority. G3's no-runtime statement remains true — no production notification runtime exists; its Matching-during-call rule remains compatible and binding (P3 §19.2–§19.3) |
| Proof packages' own wording: G1.x, G2, G3 "READY FOR … REVIEW"; typography, A3R2, B4R, F self-status "candidate"; the G3 handoff "G3 NOT STARTED"; G2's "Q-LIGHT-SHELL remains open" | candidate or open | the closure records and the artifact index hold the lifecycle, and the package bytes are not edited (G3 §I) |
| Pre-closure banners with no closure record: T-04 (`awaiting independent Architecture review`), T-12P (`CANDIDATE`), QAN-INF-05 (`CANDIDATE`) | awaiting review | none is recorded as closed. `QAN-GOV-03` reported T-04 and T-12P to Architecture rather than correct them. They are not closed and not failed; their lifecycle is not established |
| T-03B2b3 / T-03B3 `PRODUCTION-INERT` banners | nothing wired | historical: T-03D performed the production cutover |
| the word "attention" in HIM / HSE code (`hse.attention@1`, migrations `0014`, `0057`) | looks like notification attention | internal human-model measurement of the reader's self-reported attention; not the Product Activity / notification runtime (A3-01 record §5) |
| The P4-C and P4-C3 packages' own wording: "P4 remains ACTIVE — NOT CLOSED / NOT FROZEN", `P4-C3 — CORRECTIONS COMPLETE / READY FOR FINAL INDEPENDENT REVIEW`, each spec's `NOT FROZEN` banner, proof-time `PROPOSED_FOR_PO_REVIEW` labels; the P4-C3 report's "five statuses"; APP-OPS-01's `_CANDIDATE` file name and its historical `CANDIDATE` markers | P4 open; copy unapproved; APP-OPS a candidate | superseded by the P4 closure and P4-C4; the package bytes are not edited. APP-OPS-01 is `CLOSED / FROZEN` and its `CANDIDATE` clauses bind (its reading conventions). The "five statuses" sentence is a non-authoritative nit: six classes after P4-C3R |
| I-08A4 §8 / §9 `Readings` = «القراءات», `Reading` = «قراءة» | the user-facing name of the understanding surface | P1 §10 renames that surface **QANDEEL Understanding / «فهم قنديل»**. P1 explicitly preserves the distinct in-Analysis peer-reading vocabulary of VI-01, G1.1 §2 and the T-08 chrome |
| F2 "Default appearance follows the system" (`follow-system-no-in-app-override`); the G2 / F2 Analysis-shell amendment and G3 §C.1 "Non-Analysis surfaces keep following the system appearance" and "not a user appearance override or toggle" | no in-app appearance choice | P1 §12: non-Analysis surfaces follow a Dark / Light / System preference, default Dark. The Analysis stays one dark place under every value. No token or preserved byte changed |
| T-14 Email-only sign-in and its copy "Email or password is incorrect." | the Product sign-in | the implemented v1 gateway, still `CLOSED / FROZEN`. The final Product requirement is one `Login ID OR Email` identifier plus Password (P1 §3) |
| G1.2 §6 "The current icons and audio strip are **PROOF ONLY — NOT A VISUAL FREEZE**"; the roadmap's former "P2 — CURRENT / NEXT" | final iconography not frozen | P2 is `CLOSED / FROZEN`: the icon glyphs and the call controls are frozen by the P2 closure. G1.2's audio strip and the broader Voice visual language were left unfrozen by P2 (§13.1). **Later, P4** froze the non-signal Voice visual language (P4 closure §6); the signal-bearing half — waveform, levels, speaking / listening morphology — still waits on `QAN-BL-VOICE-01` |
| The P2-A package's own wording: "P2 NOT CLOSED / NOT FROZEN", "P2 remains not closed / not frozen until the later P2-B canonical closure task" | P2 open | superseded by the P2 closure; the package bytes are not edited. Its comparison variants (Call Rail B / C, Spine A / B, N2, the other utility libraries) are evidence only |
| The P3-A package's own wording: "P3 remains NOT CLOSED / NOT FROZEN", `P3-A FINAL MICRO-REFINEMENT — READY FOR PRODUCT OWNER + INDEPENDENT REVIEW`, each spec's `NOT FROZEN` banner; the roadmap's former "P3 — CURRENT / NEXT" | P3 open | superseded by the P3 closure; the package bytes are not edited. Its comparison glyphs (Quiet Bell, At the Door, the two-opening Introductions drawing), the rejected ordinary Analysis strip (planted defect D24), its exit tie-break "oldest waited first", its timings and its `PROOF` / `OPEN` / `FIXTURE` copy are evidence only, not frozen (P3 §8, §16–§18) |
| Preserved proofs, boards, prototypes, assurance "remediation direction" | look like decisions | they are evidence. Only a closure record decides (§1, rule 5) |
| Any "CURRENT TASK", "NEXT" or "not merged" note in the archived governing documents or a task record | work in progress | true on its own date only. The state is in Current State, the order in the Roadmap |
| "Stage 9", "Stage 8B" or a task name as the owner of open work | a live owner | replaced by the steps R3 to R12 and E1; the Backlog index names the present owner |

---

## 7. No local-machine paths as authority

Orientation must work from any fresh clone. None of the following is a required source:

- laptop recovery folders or legacy backup paths;
- the Downloads folder;
- earlier Claude or ChatGPT sessions;
- external worktrees.

Some preserved provenance records name an archive's local path, size and SHA-256, for example the artifact
index and each `SOURCE-PROVENANCE.md`. Those are the identity of an archive that lives outside Git. They are
not places to read authority from. If a task seems to need a file that is not in the repository, report
the gap. Do not reconstruct the file.
