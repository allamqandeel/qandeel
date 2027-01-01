# ANDEEL — Canonical Backlog v1

> **Identity (the Product Owner, 2026-12-19):** the product is **ANDEEL — أنديل** (formerly QANDEEL — قنديل). Item IDs
> (`QAN-BL-*`) and file names are stable identifiers and keep their spelling (BG-04).
> [Record](brand/ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md).

**Status:** ACTIVE — governance authority
**Established by:** QAN-GOV-01. **Reorganised by:** R1 — Project Control Reset (2026-12-29), under the
Product Owner's [first](final-roadmap/ANDEEL_FINAL_ROADMAP_PO_DECISIONS_2026-12-29.md) and
[final](final-roadmap/ANDEEL_R1_FINAL_APPROVAL_PO_DECISIONS_2026-12-29.md) decisions
**Authority:** documentation and governance only. Nothing here is executable or authorizes implementation, a migration,
a dependency, spending or a Product semantic.

This is ANDEEL's one register of **obligations, defects, risks and remaining work**. Approved improvements for after
launch live only in the [Future Improvements log](future-improvements/QANDEEL_FUTURE_IMPROVEMENTS.docx). The order of work
lives only in the [Roadmap](../QANDEEL_PRODUCT_ROADMAP.md).

**The full earlier register** (12,979 lines) is kept byte for byte in the
[archive](archive/2026-12-reconciliation/BACKLOG_UNTIL_2026-12-29.md). Each item below names its archived lines. An archived
entry's source, required properties, validation set and exit condition **stay in force** unless the live entry or a later
decision says otherwise. Where a present fact differs, the live entry's *Present truth* wins; the old text shows what was
known then.

---

## 1. Why this document exists

Review findings must not become an endless loop, and closing a task must not make a defect somebody else's problem. So the
register separates a current blocker (fixed in its task, never moved here), an owned obligation, a check that becomes work
only on stated evidence, and closed work. **It must stay small enough to read:** each task reads the rules, the index and the
entries of its own step.

---

## 2. Item schema

| Field | Meaning |
| --- | --- |
| **ID** | stable, never reused (BG-04) |
| **Owner** | exactly one open step of the Roadmap (BG-02) |
| **Class** | one of the Product Owner's classes below |
| **Severity** | `HIGH` / `MEDIUM` / `LOW`: the consequence, never the order or an estimate |
| **Release blocker** | `yes` means the product cannot launch while it is open; only the Product Owner removes it |
| **Present truth / Remaining work / Done when** | what is so now, what is left, and the evidence that closes it |
| **Status** | one of the five below |

### The only five statuses

| Status | Meaning |
| --- | --- |
| `DEFERRED — OWNED` | a real obligation owned by a step. The word is historical: it does **not** mean "after launch" |
| `VALIDATION — OPEN` | built; stated evidence decides whether there is work |
| `OPEN — UNASSIGNED` | no owner. Allowed only inside the change that admits it; none may remain when a task closes |
| `MERGED — CARRIED` | the same obligation is delivered and proven inside another item, named in the owner column. It is **not** passed, closed or cancelled, and its exit condition travels with it |
| `CLOSED — TOMBSTONE` | retired, with its evidence |

### Classes (the Product Owner, 2026-12-29, §4)

1 Mandatory functional completion · 2 Mandatory safety, privacy & reliability · 3 Production & launch readiness ·
4 Required verification & acceptance · 5 Parallel engineering improvement · 6 Future Improvements (kept in the log, not
here) · 7 Resolved, obsolete or superseded (tombstones).

An item **proposed** for Future Improvements stays here, required and owned, until the Product Owner approves it. An approved
one leaves with its log number and its conditions (§6.2); the conditions stay obligations of the item that is named there.

---

## 3. Governance rules

**BG-01 — No blocker laundering.** A finding that violates the ACTIVE task contract cannot be moved
into this backlog merely so the task can close. It is fixed, unless Architecture explicitly changes
or dispositions the active contract — and then the disposition, not the backlog entry, is the
record. Nothing in this document may be cited as authority for leaving a contract violated.

**BG-02 — Ownership is explicit.** Every item names one future owner task or says `UNASSIGNED`.
"Later", "a future release" and "TBD" are not owners.

**BG-03 — Validation is conditional.** Every `VALIDATION — OPEN` item states the exact evidence that
reopens implementation. "Check later" is not a reopen condition.

**BG-04 — IDs are never reused.** A closed item keeps its row in the index as `CLOSED — TOMBSTONE` for good. Its closure
task, PR, SHA and disposition stay in §6 or in the archived register. A retired ID is never re-issued to different work.
*(Amended by the Product Owner's decision of 2026-12-29, §8: the full text may live in the archive.)*

**BG-05 — Future tasks inherit owned items.** At every task kickoff, Architecture reads the rules, the whole index and the
entries of the step being opened, with their archived lines, and lists every open item whose owner is that step. Each is
included in the task contract, explicitly re-owned, or explicitly left with a reason. Silence is not a disposition. See §9.
*(Amended by the Product Owner's decision of 2026-12-29, §8: index and owned entries, instead of every entry.)*

**BG-06 — Anti-scope is not automatically backlog.** A sentence saying a task did not do something
is not an obligation. An item enters this backlog only if it has an existing `OPEN` identifier, is
explicitly deferred to a future task by a canonical document, is explicitly carried forward for
validation, or Architecture explicitly designates it.

**BG-07 — Backlog is not Product authority.** An item becomes executable only through a future Task
Contract. Nothing here defines runtime semantics, and no reader may implement from an entry.

**BG-08 — Closure reconciliation / backlog admission.** Before an ACTIVE task may be declared
CLOSED / FROZEN, Architecture reconciles that task's cross-task residue against this backlog. Every
newly discovered item that is not a current blocker and qualifies under BG-06 is admitted here, with
the complete schema of §2, *before* closure. Every backlog item that task inherited is explicitly
updated as one of: completed → `CLOSED — TOMBSTONE`, re-owned to one named task, or still deferred
with a recorded reason. Once the task has closed, a qualifying item may not exist only in a review
comment, a final report, a task-local note or a model's memory. This adds no lifecycle state and
relaxes nothing: a current blocker is still fixed inside the active task (BG-01), anti-scope is
still not automatically backlog (BG-06), and admission still authorizes no implementation (BG-07).

**BG-09 — Same-task closure-state synchronization.** A task may not be treated as CLOSED / FROZEN
while its primary canonical task document still advertises a pre-closure lifecycle state such as
`CANDIDATE — awaiting independent review`. The closing task — the change that closes it — performs
BOTH halves itself: the BG-08 backlog reconciliation above, and the update of its own primary
document from its candidate/review banner to its final lifecycle state. A later ordinary task must
not be relied upon to finish a predecessor's closure record. Where a historical omission is
discovered after the fact, it is repaired by an explicit governance-reconciliation task that records
the correction without reopening Product semantics — never by quietly rewriting the record so that
the omission appears not to have happened.

This complements BG-08; it does not replace it, duplicate it or relax it. BG-08 remains the one
authority for what the backlog must say at closure, and this document remains the one backlog: BG-09
adds no second register, no second lifecycle model and no new Product state. It governs only the
agreement between a closed task's own banner and the closure the register already records.

**BG-10 — Mandatory iOS simulator validation (PO decision, 2026-11-18; permanent).** Every code
implementation checkpoint carries iOS simulator validation proportionate to its impact:
- Real application interaction, with assertions on the affected journeys. A build-only or launch-only
  smoke does not satisfy this rule.
- Permanent iOS regression coverage for every platform defect found and corrected.
- Arabic and English, and the responsive sizes, whenever UI, layout, navigation, gestures or
  presentation are affected.
- Recorded evidence, with each case classified explicitly as PASS, FAIL or NOT TESTED. A case that did
  not run is NOT TESTED, never PASS.

A green Android suite, Jest suite or iOS build does not replace iOS simulator interaction.

A pure backend change records an iOS-facing contract-compatibility verification and an impact
assessment. Simulator interaction is added whenever the change can affect mobile behaviour.

A checkpoint whose required iOS validation is unexecuted or failing is neither closed nor
merge-ready without the Product Owner's explicit approval.

The rule is enforced by a change-aware CI gate, not by instruction alone. Existing tests are never
weakened to pass it, and the gate is never bypassed silently. Approvals already given stand, and
full-matrix reruns are not required where the change does not reach them.

The gate's change-awareness is not limited to the mobile directories (PO, 2026-11-18): backend changes
that can affect iOS behaviour — the API, the database and its migrations, shared packages and the
contracts the iOS client reads — bring the same obligation, through iOS-facing contract verification
and, where behaviour can change, simulator interaction. Until the gate reaches them, that coverage is
recorded as not yet enforced, never claimed.

It was recorded by COSMOS-INT-01 Slice E, whose iOS baseline found a Personal stage defect (D-1)
that Android, Jest and the iOS boot smoke had all passed. It relaxes nothing in BG-01 – BG-09.

**BG-10 clarification — validation proportional to impact (PO directive, 2026-11-25; recorded by
INTEL-LIVE-01 CP1).** iOS compatibility stays mandatory and no blanket exemption exists. A required
iOS case is never marked NOT TESTED to avoid its cost. What changes is only the scope, which is
proportional to the change's impact:
- A change is validated by a lightweight, change-aware **iOS Targeted Gate**. It proves the changed
  functionality by real application interaction on a simulator; a build alone is insufficient. For
  the live call this is `.github/workflows/ios-targeted-gate.yml`.
- The full **iOS World Gate** covers COSMOS: zoom, pan, camera, every World and every device size. It
  is impact-aware for pull requests and for pushes to main alike (PO, 2026-11-25, on the CP1
  resolution). Reachability alone is too broad a scope (PO, 2026-11-25, on the CP1 report), so a
  conservative dependency analysis decides whether COSMOS can be affected, and a functional
  classification decides how much of the gate that warrants:
  - **the full gate**, every cell, World and native gesture: for its own inputs; for a shared
    dependency of the iOS binary (the lock, the manifests beyond their `scripts`, the app config, the
    plugins, the assets, native iOS code, the shared packages); for a protected surface itself, or a
    source it imports that no targeted gate owns; and for any doubt;
  - **the relevant COSMOS cases only**: when every file that reaches COSMOS belongs to a surface the
    Analysis mounts that has its own mandatory iOS Targeted Gate (the live call). That means the
    Analysis entered with the surface mounted, a stage tap and its PEEK (P-TAP, F1-RESOLVED), in the
    reference cell. Zoom, pan, the other Worlds and the other cells are not repeated for it;
  - **nothing**: the API and the database (its app reaches neither), documentation, Jest tests, other
    suites' flows, or a mobile source no protected surface reaches.

  Manual dispatch always runs the full gate. Its suites, cases and assertions are never deleted or
  weakened; a case that did not run is reported as not run.
- An expensive regression suite runs when the change, or a dependency analysis, shows it is affected.
  Each skip is justified in writing, in the workflow or in the checkpoint's record.
- Targeted validation is recorded separately from the World Gate. A suite that did not run is
  reported as not run, never as passed.
- Android real-device validation stays on HONOR. A physical iPhone is a separate future requirement.

This supersedes COSMOS-FINAL-01's backend trigger scope for the World Gate (COSMOS-INT-01 contract
§21.2 / §29.7, a closed record kept as written). It relaxes nothing else in BG-10.

**BG-11 — Validation economy and evidence reuse (PO directive, 2026-12-19; permanent; binding on every
ANDEEL task).** The objective is the maximum sufficient confidence for the minimum necessary verification
time, compute and cost.

Every task proposal and execution plan states, **before execution**:
1. the change-impact analysis;
2. the minimum sufficient validation plan;
3. the existing evidence that remains valid and is reused (its inputs and dependencies unchanged);
4. the targeted local tests;
5. the CI jobs required, each with its justification;
6. the estimated verification duration and cost;
7. the explicit conditions that would justify broader testing.

Mandatory principles:
- **Scope:**
  - A code change is not a full product requalification.
  - An unaffected successful check is not rerun without a written justification.
  - Deterministic, targeted local verification comes first.
  - Valid historical evidence is reused when its relevant inputs are unchanged.
  - Device, locale and simulator matrices run only where the change can affect them.
- **CI discipline:**
  - Corrections are consolidated before a push.
  - A failed check is investigated and compared with the established baseline **before** any rerun.
    Selective job reruns are preferred where they are technically supported.
  - A running CI job is never cancelled to save time (its evidence is kept).
  - No comprehensive CI cycle runs without PO authorisation.
- **What never changes:** assertions are never weakened, a regression is never concealed, and no genuine safety
  or correctness requirement is bypassed. BG-10's iOS obligation and the broader release-validation obligations
  stay. BG-11 governs their *scope* (as BG-10's clarification of 2026-11-25 already does for iOS), never their
  existence.

CI-optimisation work (for example changes to VAL-01's selection) is proposed for PO authorisation, never started
as a side effect of another task.

**BG-12 — One obligation, one owner, one proof (PO decision, 2026-12-29, §8 and §12).**
- Every open item is owned by one **open** step of the Roadmap. When a step closes, none of its items may stay with it.
- The same obligation is not opened twice. A second finding joins the existing item; items that share one delivery are
  merged with `MERGED — CARRIED`, and the carrier is never weaker in severity or blocking effect than what it carries.
- Required work never moves to Future Improvements without the Product Owner's explicit approval of that item.
- Progress notes, reviews and evidence belong in the task's record, not here. An entry states the present truth and is
  rewritten in place; its earlier text stays in Git and in the archive.
- `npm run test:governance-registers-contract` checks these rules.

---

## 4. Index

| ID | Title / Finding | Owner task | Severity | Status |
| --- | --- | --- | --- | --- |
| `OPEN-06` | Bookmarks | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `OPEN-08` | Coarse Temporal Step | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `OPEN-09` | Object-Originated Version Jump | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `OPEN-19` | Dedicated No-Op Acknowledgement | `R1 — Project Control Reset` | `LOW` | `CLOSED — TOMBSTONE` |
| `QAN-BL-T12-01` | Original Inspection Journey-Origin Binding | `T-12 — Final Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-T12-02` | Locale Provider / Regional Numeral Policy | `T-12 — Final Integration` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-T12-03` | Final App-Shell Composition | `T-12 — Final Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-MOT-01` | Meaning Ignition Authoritative Trigger | `T-12 — Final Integration` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-MOT-02` | Exact Composite Spatial-Cause Binding | `T-12 — Final Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-MOT-03` | Physical Motion Validation | `T-12 — Final Integration / pre-release physical validation gate` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-MOT-04` | Direct-Drag Presentation Culling | `T-12 — Final Integration / pre-release physical validation gate` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-RSP-01` | Physical Responsive Recomposition Validation | `T-12 — Final Integration / pre-release physical validation gate` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-RSP-02` | Outboard Live Label Clipped at Large Text | `T-12 — Final Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-T12-04` | Mobile Auth Session Storage Production Security + Device Validation | `T-12 — Final Integration / pre-release physical validation gate` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-SEC-01` | Mobile Credential Backup & Hardware Security Hardening | `R11 — Brand, Complete Product Experience & Store Readiness` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-T13-01` | Restart / Recovery / Persistence | `T-13 — Recovery / Persistence v1` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-NAV-01` | Cross-Session Timeline | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-NAV-02` | Analysis Replay | `S7-05 — Replay Final Integration, Device Proof & Stage Closure` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VOICE-01` | Personal Voice / Live Call Runtime + Durable Audio Source | `QAN-BL-CW-09` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-AUTH-01` | Mobile Product Sign-In Gateway | `T-14 — Mobile Product Sign-In Gateway v1` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VIS-01` | Heavy-History / Long-Term Living Analysis World Density + LOD Stress Proof | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-CTX-01` | Runtime-backed Conversational Relevance | `R1 — Project Control Reset` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CW-01` | Owner Deletion Does Not Reach the Public DRAFT Source-Content Derivative (`ASSURE-F05`) | `S5-02 — Publishing + Rights + Draft/Review + Privacy Closure` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-LANTERN-01` | Lantern Gateway Identity Moment v1 — Creative / Motion / Interaction Realization | `R11 — Brand, Complete Product Experience & Store Readiness` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-ACCT-01` | Account Deletion Across Connected Worlds — Explicit Connected-Worlds Deletion Blocker | `R8a — Shared World Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PROD-01` | Unbounded Per-Account Turn Admission and Foreground AI Spend (PR01-S02) | `PROD-SEC-02 — Turn Admission Concurrency & Cost Bound` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-PROD-02` | API Baseline Hardening: Rate Limiting, Trusted Proxy, Header Baseline (PR01-S01 / S-03 / S-04) | `PROD-SEC-01 — API Baseline Hardening` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-PROD-03` | Operational Readiness & Silent-Failure Visibility: Readiness Probe (PR01-S05), Privacy Deletion / Export Preparation / Confidence Re-evaluation Silent Failures (P-1 / P-5 / U-4), Stuck-Job Visibility | `PROD-OPS-01 — Operational Readiness & Silent-Failure Visibility` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-PROD-04` | Remote Auth Verification Cost and Capacity (PR01-A01 / A-03 / A-04) | `R6 — Production Foundation` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-PROD-05` | List / Fan-out Corrections and Unmeasured Payload / Semantic-Phase Sizes (PR01-D/M) | `R10 — Capacity, Performance & Reliability` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-LAUNCH-01` | Trusted Proxy / Edge / Origin Production Proof | `R6 — Production Foundation` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-LAUNCH-02` | Retired Login ID / Public ID Digest: Keyed (HMAC) Hardening Under Managed Key Custody (P-7) | `R6 — Production Foundation` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-PRIV-01` | Export My Data Omits the Reader's Later Explicit Agreement with a Disagreed Understanding Item | `R7 — Data Rights & User Protection` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-A11Y-01` | Reduce Motion Read Only at Launch by the T-10 Camera / Temporal Motion Hooks | `VPORT-02 — Timeline + Orientation Chrome + P2 Final Coherence` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-NOTIF-01` | Native Push, OS Permission and Platform Delivery for the A3-01 Activity Spine | `A3-02 — Native Push, Permission & Platform Delivery Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-NOTIF-02` | No Proactive QANDEEL Gate and No Proactive Event Producer | `R4 — Final Integrated Real Experience` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-NOTIF-03` | No User-Requested Exact-Time Reminder Runtime and No Reminder Event Producer | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-NOTIF-04` | No Security / Sign-in / Account Event Source for Activity | `R7 — Data Rights & User Protection` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PRIV-02` | Export My Data Omits the Reader's Notifications & Activity Preferences and Context Mutes | `QAN-BL-PRIV-01` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-NOTIF-05` | Native Push Physical-Device Exit Gates (PD-01 … PD-09) | `R11 — Brand, Complete Product Experience & Store Readiness` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-LAUNCH-03` | Shared ID Sealing Key: Production Custody, Provisioning and Rotation | `R6 — Production Foundation` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-CI-01` | iOS Simulator Maestro / XCTest Driver Startup Reliability in Mobile CI | `QAN-BL-CI-04` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-CW-02` | Shared Standing Context Product & Private-Source Integration | `SHARED-CTX-01 — Shared Standing Context Product Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CW-03` | Shared World Living Analysis Map / Semantic Geography Product Integration | `SHARED-VIS-01 — Shared World Living Analysis Map Product Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CW-04` | Public Lightweight Reactions Runtime (PG-07) | `R8b — Public World & Replay Publishing Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-CW-05` | QANDEEL Conversational Output Cannot Be a Shared Semantic-Place Source | `R8a — Shared World Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-CW-06` | The Ended Shared World Has No Read-Only Living Analysis View | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CW-07` | Shared World Temporal Navigation | `R8a — Shared World Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-MATCH-01` | Matching Setup Enrollment, Correction and Resume Suspended Before Launch (SEC-MATCH-00) | `S6-07 — Activity, Direct Entry and Final Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-PROD-06` | Data API Unbounded `40001` Retry on PostgREST Before v16 (Core Conversation, Hypothesis, Shared Standing Context, Matching, Shared ID Rotation) | `R6 — Production Foundation` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PROD-07` | Post-v16 PostgREST: Race-Converging `40001` Paths and Genuine Deadlocks Lose the Server-Side Re-run | `QAN-BL-PROD-06` | `LOW` | `MERGED — CARRIED` |
| `QAN-BL-PROD-08` | Introduction Photo Object Store: Hosted Supabase Storage Provisioning and Live Conformance | `R6 — Production Foundation` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-01` | Personal Evidence Invalidation → Derived Understanding Re-evaluation (PG-02) | `INTEL-TM-01 — Personal Evidence Truth Maintenance (PG-02)` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-QIR-01` | General Question Bind-Time Version and Lifecycle Recheck (R3-G) | `QAN-BL-INTEL-30` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-02` | Post-Response Intelligence Ledger Content (`0029` Intent Span, `0033` Candidate Plan): Retention and Reuse After Forget / Do-Not-Rely | `R7 — Data Rights & User Protection` | `HIGH` | `VALIDATION — OPEN` |
| `QAN-BL-CI-02` | Forward-Safety Mirror: the `QAN-INF-03` Expo Dependency-Validation Leg Fails Intermittently on Some Local Hosts | `R2 — CI & Engineering Efficiency` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-03` | Hypothesis Semantic Support: Legacy Never-Supported Hypotheses (R-G1a) and Support by Unrelated Eligible Evidence (R-G1b) | `QAN-BL-INTEL-30` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-PRIV-03` | Export My Data Omits Whom Each Memory Is About (the Subject `about` Field) | `QAN-BL-PRIV-01` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-IP-01` | Personal Interaction Preferences Do Not Shape Public World QANDEEL Replies | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-IP-02` | Interaction Preferences: Real-Model Behavioural Quality (Seven Reply Languages / Dialects, Brevity, Humour, Explanation Style) | `QAN-BL-INTEL-32` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-ACE-01` | The QANDEEL Personality Core Does Not Reach Shared / Public QANDEEL Replies (Gate B) | `ACE-SP-01 — Shared / Public QANDEEL Personality Core Decision` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-ACE-02` | Adaptive Conversational Expression: Real-Model Personality Behaviour on the Golden Conversations Suite | `QAN-BL-INTEL-32` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-GOV-01` | Locator and Closure-Record Drift After the IP-IMP-01, ACE-01 and SHARED-VIS-01 Merges | `GOV-REC-01 — Post-merge Locator & Closure-Record Reconciliation` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-LAUNCH-04` | Shared / Public Living Analysis — Physical Android Rapid-Interaction & Resize Stability Proof | `R4 — Final Integrated Real Experience` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-MATCH-02` | Introduction-Phase Account Name Exposure Through Phase-Blind Shared World Reads | `S6-02 — Introduction-Phase Privacy Isolation & Safe END Boundary` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-MATCH-03` | Safe Compatibility Conclusion Production Capability, AI Cost Attribution and Evaluation | `R8c — Matching & Introductions Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PRIV-04` | Export My Data Omits the Reader's Matching and Introductions Data | `S6-07 — Activity, Direct Entry and Final Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-PRIV-05` | Export My Data Omits the Reader's Shared, Public and Replay World Data | `R7 — Data Rights & User Protection` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-MATCH-04` | Understanding Readiness Before Real Matching | `R8c — Matching & Introductions Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-MATCH-05` | The Confirmed Introduction First Name Is Not the Canonical Matching First-Name Source | `S6-03 — Matching Proposal Pipeline & Intelligence Prerequisites` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-MATCH-06` | No Runtime Producer Forwards a First-Approved Proposal to the Second Recipient | `S6-07 — Activity, Direct Entry and Final Integration` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-LAUNCH-05` | Introduction Photos on iOS: Device Cache Proof and Store Review of the Purpose Strings | `R8c — Matching & Introductions Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-ACCT-02` | Replay Has No Account-Deletion Module: an Account's Replay Footprint Blocks Its Erasure | `S7-01 — Replay Secure Integration & Account Erasure` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-PROD-09` | No World Opens in Production Without an Automated Account-Deletion Coverage Check | `R7 — Data Rights & User Protection` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PROD-10` | A Photo Object Lost From the Private Store Blocks Its Owner's Export Bundle | `R8c — Matching & Introductions Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-LAUNCH-06` | Export My Data's Photo Folder Save on iOS, Physical Android Devices and Read-Only Places | `QAN-BL-LAUNCH-05` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-ACCT-03` | Account Erasure Outside the Personal Replay: Non-Personal Replay Sources and Replay Distribution | `QAN-BL-REPLAY-S9-01` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-RSP-03` | Arabic Global Switcher Destination Words Truncated at the Default Text Size on a Physical Phone | `R4 — Final Integrated Real Experience` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-AI-01` | DeepSeek Real-User Enablement: Data Terms, Disclosure, Consent, Policy, In-App Report, Pseudonymous Identifier and Output Moderation | `R5 — Legal, Consent, Safety & Providers` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-AI-02` | The Background and Semantic Model Calls Are Still Bound to OpenAI and Gemini | `R1 — Project Control Reset` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-AI-03` | DeepSeek's Time-of-Day Pricing Cannot Be Represented by a Price Card | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-AI-04` | Shared and Public World DEEP Replies Keep the 10 s Budget Under DeepSeek | `R4 — Final Integrated Real Experience` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-AI-05` | Complex Messages Routed FAST Rarely Complete Within the 3 s Budget Under DeepSeek | `QAN-BL-AI-04` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-AI-06` | Two Shared World Participants With the Same Name Reach the Model as One Speaker | `S8A-02 — QANDEEL Conversational Personality & DeepSeek Real-Model Quality` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-AI-07` | Shared World Participants Without a Name All Reach the Model as One "A participant" | `S8A-02 — QANDEEL Conversational Personality & DeepSeek Real-Model Quality` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-AI-08` | QANDEEL's Earlier Shared Replies Reach the Model Without the Person They Answered | `R8a — Shared World Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-AI-09` | Text Inside One Participant's Shared Message Can Pose as Another Participant Speaking | `S8A-02 — QANDEEL Conversational Personality & DeepSeek Real-Model Quality` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CI-03` | Android API 36 Emulator Boot Smoke: GitHub Runner Emulator Infrastructure (PO-WAIVED) | `R2 — CI & Engineering Efficiency` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-PUB-REV-01` | Published Topic Revisions and Version-Continuous Public Discussion (PRE-LAUNCH BLOCKER) | `R8b — Public World & Replay Publishing Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-02` | Personal Voice Note Gate-Opening Conditions: the Open External Proof Conditions PC-S1 … PC-S7 and PC-D | `R5 — Legal, Consent, Safety & Providers` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-03` | A Real Android Recording Refused by the Voice Note Duration Proof (First AAC Frame of 1792 Ticks) | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-04` | Personal Voice Note Physical-Device Proof List (Call, Headset, TalkBack / VoiceOver, Sign-out Cycle, Backup Run, C-53, iOS Device) | `R4 — Final Integrated Real Experience` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-MOB-01` | Local `expo-sqlite` Stores Fail After BACK and a Relaunch in the Same Process (`NullPointerException`) | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-05` | QANDEEL's Voice Paid Evidence Not Run: Real Speed, Live-Transcript Quality, Voice Quality (D-S5, Speechmatics Realtime, P-1) and Their Preconditions | `QAN-BL-VOICE-02` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-VOICE-06` | Live Call Resume Residue on the Phone: a Drained Turn Not Answered, No REPLY_END for an Inherited Exchange, a Resent PLAYOUT Bounded by the Close | `S8B-06 — Native Call (CP3: the call UI and device acceptance)` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VOICE-07` | Live Call Launch Capacity Residue: an Instance Crash Loses an Uncommitted Utterance's Transcript; Cross-User First Audio Contention (#34 under SHIPPED) and the ≤ 2 s Live Focus P95 Target | `R10 — Capacity, Performance & Reliability` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-08` | Live Call Endpointer on Real Speech: Room Sound on the Speaker Route Arms Utterance Ends | `R4 — Final Integrated Real Experience` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-04` | Thread Lifecycle Derivation Disagreement (`0070`): the Establishing CU Counts as Away From Its Own Thread, a Canonical Payload Is Refused and the Session's Analysis Stalls | `INTEL-04 — Thread Lifecycle Derivation Correction` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-MOB-02` | Written Composer on Android: the Last Composing Word Returns at the Start of the Next Message | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-09` | Live Call 60-Minute Notice After a Late Rejoin: No CALL_ENDING Is Repeated on a Connection That Resumes Inside the Last Minute | `CALL-RELIABILITY-CLOSURE-01` | `LOW` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-05` | Analysis Refusal Handling: a Deterministic Semantic-Establishment Refusal Is Treated as Transient (a Call Item Parks and Retries With No Terminal State; a Written Exchange's Chain Is Silently Skipped) | `QAN-BL-INTEL-32` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-06` | In-Speech Incremental Understanding: long continuous speech receives no semantic/map updates before the call turn commits | `QAN-BL-INTEL-32` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-NAV-03` | Shared / Public World Replay Surface | `R8a — Shared World Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-MOB-03` | Conversation History Order on an Equal Timestamp: Two Exchanges Whose User Turns Share One `createdAt` Are Ordered by Their Random Id, Not by Write Order | `E1 — Controlled Engineering Cleanup` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-PROD-11` | Replay Generation Hand-over: the Phone's Content-free `TRANSIENT_HANDOVER_DEGRADED` Has No Receiver, and the Server Cannot Tell a Degraded Switch From an Ordinary End | `QAN-BL-PROD-12` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-MOB-04` | Voice Note Playback on Android: a Note That Plays to Its End Starts Again From Its Start While Its Control Shows Paused | `S8B-07 — Original Audio Replay, Media Rendering & Distribution (CP1-B)` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-MOB-05` | Live Call on HONOR: the Call Rail Takes Touches About 400 px Below Where It Is Drawn, and After the Call the Screen Takes No Touch Where It Is Drawn Until the App Restarts | `S8B-07 — Original Audio Replay, Media Rendering & Distribution (CP1-B)` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-PRIV-06` | Protected-Human Analytical Subject-Authority Producer for Replay Distribution | `QAN-BL-NAV-03` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-PROD-12` | Hosted Replay Pool Isolation & Monitoring Proofs | `R6 — Production Foundation` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-CW-08` | Shared World: No Navigation From a Semantic Place's Source to Its Position in the World's Conversation | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VIS-02` | Replay's Personal Map Still Draws With the Pre-COSMOS Renderer (REPLAY-COSMOS-01) | `R4 — Final Integrated Real Experience` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-NAV-04` | No Full Personal Detail Surface Beyond the PEEK (PERSONAL-DETAIL-01) | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CI-04` | iOS World Gate (BG-10): Maestro Hangs Leave Cases NOT TESTED, Evidence Is Lost When the Job Is Cancelled, and the iPhone SE Cell Exceeds Its Time Budget | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-CI-05` | Test-Fixture Cleanup / CI Hygiene: the S8B-05 CP2 Spoken-Turn Proof Leaves Orphaned Ledger Usage and Rating Rows in the Shared CI Database | `R2 — CI & Engineering Efficiency` | `LOW` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-07` | Semantic Understanding & Knowledge Formation Review: Topics Are Lost or Fragmented, and an Earlier Unanswered Turn Is Merged Into the Current Intent (H-3, O-2) — CRITICAL, Mandatory Release Blocker | `R4 — Final Integrated Real Experience` | `HIGH` | `VALIDATION — OPEN` |
| `QAN-BL-VOICE-10` | Live-Call Spoken Reply Capacity: Vertex TTS Answers 429 Under Load and a Failed Reply Is Silent (F-01 Not Installed) (H-TTS) — Mandatory Release-Readiness Blocker | `QAN-BL-CAP-01` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-MOB-06` | Replay Stage Residual Stalls: 0 – 2 Stage Stalls of 66.6 – 99.9 ms per Playthrough on HONOR During Audio Playback (H-6, Cause Not Established) | `R4 — Final Integrated Real Experience` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-REPLAY-PUB-01` | Publishing a Replay Video Has No Product Caller: I-06C's PUBLISH Path Is `auth.uid()`-Only and the In-App Audience Binding Is Not Implemented | `QAN-BL-REPLAY-S9-01` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-REPLAY-LIM-01` | Replay Video Distribution Resource Limits for Pre-Production Review: Fingerprint 6 h, Public Upload 4 GiB in One PUT, `moov` 16 MiB | `QAN-BL-REPLAY-S9-01` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-CI-06` | iOS Simulator Replay Gate and Native Export Tests: a Slow Accessibility Snapshot, an Undelivered First Tap and the Video Writer's STALL Under `xcodebuild | `QAN-BL-CI-04` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-REPLAY-S9-01` | Stage 9 Must Complete Public Publishing and CW2-08 for Every Source, Integrate Replay Without Rebuilding It, and Close Only With No Replay Regression | `R8b — Public World & Replay Publishing Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-REPLAY-ERASE-01` | Transient Media Erasure Ledger Stamps `erasure_late_at` on an On-Time Erasure (the Sweep Runs Before the Claim) | `QAN-BL-PROD-12` | `LOW` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-08` | Live-Call Analysis Admission Rations Funded Use by an Independent Per-User Calendar-Day Budget (`0191` `daily_attempt_budget` = 2000, UTC day, PARKED `DAILY_BUDGET_EXHAUSTED`) — Product Owner Rejection of Artificial Daily Rationing (Issue #421) | `R9b — Plans, Credits & Payment` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-REPLAY-LIM-02` | Personal Replay Bounds Kept by REPLAY-RECOVERY-01 for the Product Owner's Review: an Unplayable Original Voice Refuses the Whole Selection, 10 000 Written Messages per Video, the Oldest-100 Replay List | `REPLAY-RECOVERY-01 — Source-First Personal Replay` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CI-07` | INTEL-RECOVERY-01`'s Merge-Time Exception EX-5: the Live-Call First-Audio Isolation Overlap (L2 `M1_SHIPPED`) Is Unexplained, the Later L2 Checks and the CALL-ATTR-01 Proof Were Never Run on GitHub | `QAN-BL-CAP-01` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-VIS-03` | Topic Relations (`0210`) Are Not Drawn on the Personal Map or in Replay | `MAP-RECOVERY-01 — Living Knowledge Map & Historical Replay Fidelity` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-REPLAY-EXPORT-01` | Video Creation on the HONOR Proof Build Returned to «إنشاء فيديو» Without a File (Package Prepared, Export Audio Served, No Video Encoder Started; Cause Not Established) | `MAP-RECOVERY-01 — Living Knowledge Map & Historical Replay Fidelity` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VIS-04` | During a Call, Each Live Turn Scrolls the Current World's Topic Sheet Back to the Top (the Rename Editor Survives, Its Buttons Slide Under the Call Box) | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-MOT-05` | Live Knowledge Motion: the Personal Map Does Not Show QANDEEL's Understanding Developing During a Call | `R4 — Final Integrated Real Experience` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-NAV-05` | «Go to this place» Does Nothing When a Knowledge Change Rebuilds the Map Under the Open PEEK (Freshness Race) | `R4 — Final Integrated Real Experience` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-11` | Live Call Stalls After a Barge-In: the USER Half Is CLAIMED but Never PERMITted, and No Turn Commits Until a Server Restart — Production-Release Blocker | `VOICE-RECOVERY` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VIS-05` | Late Live Delivery: After Some Commits the Map Issues No Projection Read for 5 – 17 s, With No HTTP Error | `R4 — Final Integrated Real Experience` | `MEDIUM` | `VALIDATION — OPEN` |
| `QAN-BL-INTEL-09` | A Reading Changed Outside the Conversation (Session-less: «I see it differently», a Direct Transition, PG-02 Re-evaluation) Is Never Disclosed to the Live Session That Is Open | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-10` | A Topic Relation Recorded After the Live Head Moved On Changes an Already Sealed Historical Position After the Fact; the Client Never Re-reads Sealed Entries | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-11` | The QIR-004 Atomic 24,576-Byte Hypothesis + Recommendation Slice Binds the Reply's Knowledge Context Before Any Count; a Maximal Reading Never Fits | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-12` | Five Structured Brain Roles' Schemas Are Rejected by OpenAI Strict Structured Output (HTTP 400 `invalid_json_schema`): They Fail Closed on Every Call Under `MODEL_PROVIDER=openai | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | `CRITICAL` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-13` | Live Intelligence & Analysis Execution: Post-response Serialised Behind the Session Lease (Long Live Calls Diverge; Multi-user Head-of-Line Blocking) — CRITICAL — ACTIVE TASK 6 CLOSURE BLOCKER — OWNED BY CROSS-TOPIC-KNOWLEDGE-LINKS-01 | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | `CRITICAL` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-14` | The Analysis Execution Architecture Misses Its T7 Target at LIVE-60 (Stale p95 13 > 12; Lag p95 147 > 135 s): a Parked Unpaid Item Waits Its Backoff After the Provider Is Reachable Again | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-15` | Deferred Analysis Execution Optimizations: M2 (Association and Intent in Parallel Inside One Execution), the Dispatcher's ≈ 12 Database Round Trips per Execution, the Frontier Wake on the Written Request Path | `QAN-BL-INTEL-30` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-16` | Superseded Post-response and Analysis Commands Stay `service_role`-Executable (the `0224` `v1` Surface, `0222`'s `v2` Coordinators Wrapped by `0226`): the Fence Is Advisory for Old Pods and Fixtures | `R6 — Production Foundation` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-17` | Personal Memory Serves a Superseded Value to the Model: a Compound Memory Outlives Its Corrected / Forgotten Atomic Facts (D-1) and a Corrected Memory Keeps a Stale Person Label (D-2) | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-18` | The Degraded Personal Memory Read (S8A-03 CP2 §9.3, "Byte-for-Byte as Before") Serves an Ended Fact Unlabelled, Against §9.2's "Recalled HISTORICAL" | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-19` | Arabic Memory Matching and Copy: the Light Stem Misses a Lone «ل» Proclitic (O-2); the Memory Clarification Copy Is MSA for an Egyptian Speaker (O-3) | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | `LOW` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-20` | Adaptive Meaning Supply (`0227`) Follow-ups: Depth Beyond the Evidence Head, Negative-Margin Corroboration at Small n, a Stricter Variant Measured Offline, Scaling in n, Masking | `QAN-BL-INTEL-51` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-PROD-13` | Analysis Capacity Sizing: Fair Only While Offered Load per Slot Is at Most About 0.67; K × Instances Must Be Sized Within the 16 Shared Permits Before Launch | `QAN-BL-CAP-01` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-CI-08` | Operator Harness Adapter Drift No CI Step Type-checks (`scripts/ci-01/intelligence-reality.ts` Composes the Orchestrator With 21 of 22 Arguments; `scripts/s8a-03/cp3-memory-acceptance.ts` Lacks Two Capture Reads; a Latent List) | `R2 — CI & Engineering Efficiency` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CI-09` | verify-migration-0130`'s "Grace ≤ 7 Days" Check Flakes When the Database Clock Is Ahead of the Host Clock by Up to About 2 ms | `R1 — Project Control Reset` | `LOW` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CI-10` | Interrupted `forward-safety-contract` Mirrors in `%TEMP%` Hold Junctions to the Shared `node_modules`; Removing Them Naively Can Delete the Shared Tree | `E1 — Controlled Engineering Cleanup` | `LOW` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-12` | Live Call: A Reply Closed by the Next Commit Without a Phone Barge-In Keeps Playing, and Later Replies Queue Behind It | `R4 — Final Integrated Real Experience` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-13` | iOS Call Start: When the Server Closes the First Socket Before HELLO (`4008 SILENCE`), the App Ends the Call Instead of Reconnecting | `R4 — Final Integrated Real Experience` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-CI-11` | iOS Targeted Gate ITG-09: the Cleanup Check Accepts a Database Removal Only as the Database's Latest Event, So a Legitimate Earlier Settlement Expiry Fails When Later Events Opened and Closed During ITG-08's Withheld Frames | `CALL-RELIABILITY-CLOSURE-01` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VOICE-14` | Live Call: the Release Guard Releases the Provider's Internal-Channel Text (`[[/assistant]] (analysis: …`, `|final`), Which Is Then Spoken | `CALL-RELIABILITY-CLOSURE-01` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VOICE-15` | Live Call: the 160-Token Answer Bound Cuts the Person's Meaning and Prepared Actions; a Malformed Tail Discards a Valid Earlier Action | `CALL-RELIABILITY-CLOSURE-01` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VOICE-16` | Live Call: a Resumed Connection Is Closed `4005 OVERLOADED` When the Phone's Resend Burst Queues Behind a Slow Database Answer | `CALL-RELIABILITY-CLOSURE-01` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-AI-10` | Replay / Video Action Field Shapes the Real Model Writes Are Refused: `part: recent with exchanges: N` as One Value, and `said` on `part: choose`; the Reply Announces a Replay That Is Not Prepared | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-CI-12` | iOS Targeted Gate `ITG-T9`: the Flow Reads Arabic Only on an English Simulator, Its In-Call Return to the Conversation Is a Synthetic Touch the Simulator Drops, and `UT-3` Waits for What J3 Never Draws | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-17` | Live Call Reversible Interruption (Protocol v4, `REPLY_RESUME`) on iOS: the Swift Engine Changes and Their Tests Were Never Compiled or Run, and Resumption Was Never Shown on an iPhone | `RECOVERY-01` Task 11 — QANDEEL iOS REAL EXPERIENCE` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VOICE-18` | Live Call Interruption: Resumption of a Held Reply Was Never Demonstrated on a Real Android Phone, and Its Documented Limits Remain (a False Numeral While QANDEEL Is Silent, an Acknowledgment Written as Letters, a Short Real Numeral Set Aside, the Stored Anchor of a Resumed Reply) | `QAN-BL-VOICE-08` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-VIS-06` | Personal World: Topic Names Crowd Each Other Where Topics Gather, and Choosing a Topic or Moving Between Topics Is Hard | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-19` | Live Call Interruption on the iPhone Loudspeaker: Short Sounds Cut QANDEEL's Reply (Resumed by the Server) and a Person's Voice Over It Is Not Reliably Detected on the iPhone 11 Pro Max; Other iPhone Models Never Tried | `QAN-BL-VOICE-08` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-VOICE-20` | Live Call: Words the Recognizer Hears Below the Endpointer's Level While No Reply Is Held Wait for the Person's Next Loud Utterance | `R1 — Project Control Reset` | `LOW` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VOICE-21` | Live Call Latency: Speech End to QANDEEL's First Audio 2.3 – 4.0 s, and a Call's First Reply About 0.9 s Slower (the First Provider Requests After an Idle Period) | `R4 — Final Integrated Real Experience` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-LAUNCH-07` | A Distributed iOS Build Must Carry the Third-Party Notices of the Call's Echo Canceller (BSD-3-Clause webrtc-audio-processing, Apache-2.0 abseil-cpp) | `R11 — Brand, Complete Product Experience & Store Readiness` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-PROD-14` | Permanent Voice Messages: the Reply Archive Is Uncompressed WAV (48 KB/s) Kept Without a Time Limit — Storage Cost Not Audited | `R6 — Production Foundation` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-CI-13` | iOS Targeted Gate `ITG-07` Requires the Person's Correction Before the Turn Settles, an Order the Live Attention Contract Does Not Promise; a Correction That Arrives After the Settlement Is Not Shown Live | `QAN-BL-CI-12` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-21` | ISR-01 Retrieval: Secondary Performance and the Remaining Per-Item Read-Bar Paths (the Conversations Page, the Topic Page's Own Topic, `evidence_fence_v1`, `revision_readable_v1`, the Topic-Name Item's First-Name Read; the 50k Hybrid Query About 1.2 s; `verify-migration-0259` About 40 Minutes in CI) — Performance Only | `QAN-BL-INTEL-51` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-PUB-ERASE-01` | A Real Public World Publication Resting on a Deleted Conversation (a Published Replay's Public Experience) Is Held, Not Erased: the Product Behaviour Is Undecided (ISR-01 B-5) — Mandatory Before the Public World Launches | `R8b — Public World & Replay Publishing Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-22` | ISR-01 Sensitive Inference Residue (B-4, `0255`): the Check Cannot Tell a Self-Disclosure From a Statement About Another Person, Re-evaluation of Already-Formed Knowledge Is Not Scheduled, Historical Replay Names Are Not Re-checked — PRIVACY, Activation Blocker | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-23` | ISR-01 Live Attention: an Evaluation Already in Flight at a Mode Change May Still Be Paid Once Before the Next Committed Turn Stops the Lane (Its Result Is Refused by the Commit Fence) — Cost Only | `QAN-BL-ECON-02` | `LOW` | `MERGED — CARRIED` |
| `QAN-BL-PROD-15` | ISR-01 ARC 1 Deploy Order: the API Requires Migrations `0258` and Later Applied First; Without Them Its Checks Fail Closed | `QAN-BL-PROD-06` | `LOW` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-24` | ISR-01 Provider Refusal Classification Residue (`0260`): the LEGACY Semantic Chain Records a Consent Refusal as `PROVIDER_REJECTED`, and Live Attention Backs Off on It as `PROVIDER_FAILED | `E1 — Controlled Engineering Cleanup` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-25` | ISR-01 Derived Bar Residue (`0262`): a Reading Bound Only to a Topic Kept by an Open Erasure Run Is Not Derived-Barred Until the Run Ends — PRIVACY, Activation Blocker | `INTEL-SEMANTIC-REVIEW-01 — Semantic Understanding & Knowledge Formation Review` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-VOICE-22` | ISR-01 `VOICE_RECORDING_V5` Residue (`0261`): Resuming a Call Already `ACTIVE` When V5 Becomes Current Does Not Re-check the Voice Consent (Segment Writes Do) | `INTEL-SEMANTIC-REVIEW-01 — Semantic Understanding & Knowledge Formation Review` | `LOW` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-26` | ISR-01 Bar Residue (`0266`): the Person's Own Tables Are Readable by Row-Level Security Through the Data API, Without the Bar (a Deleted Conversation's Turns Until Its Run Erases Them; a Barred, Never-Erased Item for Good) — PRIVACY, Activation Blocker | `PROTECTION-MEMORY-CONTROL-01 — Protection & Memory Control Completion` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-27` | ISR-01 `verify-migration-0259` Does Not Finish Within 20 Minutes on the Development PC (It Stalls After Scenario E2, With and Without `0268`); a Killed Run Leaves a Backend Holding Locks | `R1 — Project Control Reset` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-MOB-07` | iOS: the First Screen Says Nothing When the Server Is Unreachable or Its Certificate Is Not Trusted | `R3 — Functional Corrections & COSMOS Completion` | `LOW` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-28` | ISR-01 `verify-migration-0266.mjs:402` Asserts a Literal Row Count (4) That the Static Verifier-Hazard Contract Refuses (H4) | `INTEL-SEMANTIC-REVIEW-01 — Semantic Understanding & Knowledge Formation Review` | `LOW` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-29` | ISR-01 Stage 2 Interpretation Residue: What Must Be Settled Before `INTERPRETATION` / `CONSOLIDATION` / `RECONCILIATION` Is Switched to `ACTIVE` for Anyone — Activation Blocker | `QAN-BL-INTEL-32` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-30` | ISR-01 Future Engineering Review of the Semantic Path (Verification Cost, Source-Text Contract Censuses, Retired-Chain Removal) — Non-Blocking | `E1 — Controlled Engineering Cleanup` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-MATCH-07` | S6-06 CP1 Media Erasure (P04): Physical Deletion of a Removed Introduction Photo Is Unverified at the ISR-01 Stage 2 Integration Head — Release Blocker | `PROTECTION-MEMORY-CONTROL-01 — Protection & Memory Control Completion` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CI-14` | ISR-01 Stage 2 Live-PostgREST Evidence Not Reached at `def46fec` (Everything After S6-06 CP1 P04 on v12.2.9, Including CALL-ATTR-01, and the Whole v13.0.8 / v14.18 / v16.4 Passes) — Not Passed | `PROTECTION-MEMORY-CONTROL-01 — Protection & Memory Control Completion` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CI-15` | iOS Targeted Gate `ITG-03` Sends `/proof/speak` Once, About 1.3 s After End Is Drawn, Without Waiting for the Uplink — an Intermittent Gate Synchronization Race | `QAN-BL-CI-12` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-CI-16` | iOS Targeted Gate `ITG-08` Holds Attention Frames on One Connection Only; a Spontaneous `4008 SILENCE` Resume During the Hold Delivers the Withheld Events and Fails the Step | `QAN-BL-CI-12` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-CI-17` | API CI `prove-0196-media-service` S07 V-35a (5) Failed on `main` `f061b96b`: a 60-Minute Audio File Resumed Under a One-Second Response Lifetime; Cause Not Established | `PROTECTION-MEMORY-CONTROL-01 — Protection & Memory Control Completion` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-31` | Reading Writer / Reader Mismatch: a Stored Reading Whose Statement Has Edge Whitespace Fails Every Later Reply (Found as the C-20 Long-Call Preflight Failure) | `INTEL-SEMANTIC-REVIEW-01 — Semantic Understanding & Knowledge Formation Review` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-32` | ISR-01 Personal Product Acceptance Deferred to the Final Integrated Real Experience: the E2 Shadow, the `ACTIVE` Switch, A1 / A2 / A3-NH, A2-C5 and A3-I8 — Never Recorded as Passed | `R4 — Final Integrated Real Experience` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-33` | ISR-01 Created-Topic Duplicates (A1-T3c) Above the ≤ 5 % Target at the Stage 3 Hybrid — Not Passed | `QAN-BL-INTEL-32` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-34` | ISR-01 Topic Discovery (A1-T1) Below the Baseline at the Stage 3 Hybrid — Not Passed | `QAN-BL-INTEL-32` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-35` | ISR-01 Attribution Quality (A1-A1) Below the Baseline at the Stage 3 Hybrid — Not Passed | `QAN-BL-INTEL-32` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-36` | ISR-01 Late Live Corrections (A1-L2) Not Applied During Calls — Not Passed | `QAN-BL-INTEL-32` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-37` | ISR-01 Automatic Knowledge Repair (A1-C4) Far Below the ≥ 90 % Target — Not Passed | `QAN-BL-INTEL-32` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-38` | ISR-01 Interpretation Decision Auditability: Request Payloads (Topics Shown, possiblySame Marks) Are Not Retained | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-39` | ISR-01 ARC 1 Independent Acceptance (G4-E) Incomplete — Environmentally Interrupted — Not Passed | `QAN-BL-INTEL-32` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-BRAND-01` | ANDEEL Brand Migration: Database-Versioned Consent and Disclosure Texts Still Name «قنديل» / QANDEEL (a Brand-Only Re-Version Would Ask Every Person Again) | `R5 — Legal, Consent, Safety & Providers` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-BRAND-02` | ANDEEL Brand Migration: Real-Model Self-Identification and the Spoken «أنديل» Are Proven Only Deterministically (No Paid Check Run) | `QAN-BL-INTEL-32` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-BRAND-03` | ANDEEL Visual Brand Identity: Logo, Icon, Launch Art and Wordmarks Still Carry the Former Identity | `R11 — Brand, Complete Product Experience & Store Readiness` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-BRAND-04` | ANDEEL Brand Migration: the Public World Is Invoked Only by `@qandeel` (the Database Rule of `0147`); No `@andeel | `R8b — Public World & Replay Publishing Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-40` | ISR-01 Stage 4 Formal Acceptance: Original Thresholds Not Met, Sealed Acceptance Not Run, Production Activation Not Authorized — Not Passed | `QAN-BL-INTEL-32` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-41` | ISR-01 Stage 5 Pre-Launch Carry-Forward: Efficient Use of the Knowledge Vault and the Conversational Benefit of Readings, the Personal Picture and Pending Matters Are Not Demonstrated | `QAN-BL-INTEL-32` | `HIGH` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-42` | ISR-01 Knowledge Integrity Findings Open at the Stage 4 Development Closure: Grouped-Knowledge Detail Loss, Dependent Review, Transient Knowledge, Stale Pending Matters, Context Capacity, Attribution | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-43` | ISR-01 Migration 0290 Makes Every Fenced Knowledge Write Cost More: the Widened "Barred" Definition Is Evaluated per Row (Verifier 0218's 20,000-Row Statement 118 s to 214 s Against a 300 s Limit on the Development PC) | `QAN-BL-INTEL-51` | `MEDIUM` | `MERGED — CARRIED` |
| `QAN-BL-INTEL-44` | ISR-01 Shared Disclosure Check: the Request Declares an Empty List Without Its Items When a Reply Has No Claim Span (the Shape the Provider Refused in the Personal Capture) | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-45` | ANDEEL — Intelligent Knowledge Retention & Evolution: Low-Value Information Is Kept as Durable Personal Knowledge (K6 2/12, then 5/12, Now 7/12) — Blocks General Production Activation and Public Release | `R4 — Final Integrated Real Experience` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-46` | ANDEEL — What the Person Asks of Their Topics Is Understood and Not Carried Out: a Join Refused for One Extra Field, a Confirmation Refused Because It Came Before the Question, Luna's Own Joins Refused Within 24 Hours; and a Corrected Ended Fact Becomes Current Again | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-47` | ANDEEL — A Reading Still Tells What the Person Asked to Be Forgotten When It Also Rests on Something Else — Blocks General Production Activation and Public Release | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-48` | ANDEEL — Two Completed Intelligence Capabilities Are Off When a Setting Is Missing, and Nothing Says So (Live-Call Attention, the Person's Topic Corrections) — Before Stage 6B Implementation | `INTEL-SEMANTIC-REVIEW-01 — Semantic Understanding & Knowledge Formation Review` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-49` | ANDEEL — A Confirmed Forgetting Is Answered "I Have Forgotten That" While the Memory Stays Active and Is Used Again — Blocks General Production Activation and Public Release | `INTEL-SEMANTIC-REVIEW-01 — Semantic Understanding & Knowledge Formation Review` | `HIGH` | `CLOSED — TOMBSTONE` |
| `QAN-BL-INTEL-50` | ANDEEL — Proactive Intelligence: Luna Is Not Told Whether She Chose a Day or an Hour, and the Operational Limits Stay Reviewable From Real Experience | `R4 — Final Integrated Real Experience` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-51` | ANDEEL — A Very Large Vault: the Reply's Read Nears Its Time Limit at 15,000 Items, and a Reflection Finds Four of Six Long Stories and Is Sent the Name of Every Open Part of the Person's Life | `R10 — Capacity, Performance & Reliability` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-52` | ANDEEL — An Ordinary Sentence Is Taken as a Memory Correction by a Fixed Text Rule, and a True Memory Is Overwritten; a Confirmed "Forget It" With Two Matches Is Left Unfinished | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-VOICE-24` | The First Live Understanding on the Map Freezes the App, and the Call's Microphone Audio Stops With It | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-55` | A Correction Understood During a Call Does Not Show on the Live Map When Its Turn Has Already Settled | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-SHARED-02` | Shared World: Proven Social Understanding and Useful Participation | `R8a — Shared World Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PUB-EXP-01` | Public World: The Whole Experience Proven, With ANDEEL's Understanding of the Content | `R8b — Public World & Replay Publishing Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-MATCH-09` | Matching: Proven Quality of Fit, Reasons and Restraint | `R8c — Matching & Introductions Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-DESIGN-01` | Final UI/UX and Visual Design Review of the Whole App | `R11 — Brand, Complete Product Experience & Store Readiness` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-CONV-01` | Stop a Reply While It Is Being Written | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-CONV-02` | A New Visit Opens the Last Conversation, and an Empty Conversation Is Recorded Before Any Interaction | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-LEGAL-03` | Legal Classification of ANDEEL's Voice Services in Egypt (NTRA) | `R5 — Legal, Consent, Safety & Providers` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-53` | The Official Architecture Serves the Person: Installed Consent, No Older Path, No Human Model Step in the Reply | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-INTEL-54` | Personal Obligations Restored From Future Improvements: Preferences, State and Time, Address and Names, Lost Knowledge | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-REPLAY-SEL-01` | Replay Selection: Leave a Part Out, Join Separate Parts, and Edit by Speaking | `R3 — Functional Corrections & COSMOS Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-LEGAL-01` | Terms, Privacy Policy, Support and Contact, Version, and the Public Repository's Licence | `R5 — Legal, Consent, Safety & Providers` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-LEGAL-02` | Age Rule and Launch Countries | `R5 — Legal, Consent, Safety & Providers` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-SAFE-02` | Six Safety Replies: Language, Independent Review and a Crisis Policy | `R5 — Legal, Consent, Safety & Providers` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PRIV-08` | Installed Consent Is a Condition of Opening Production | `R5 — Legal, Consent, Safety & Providers` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PROD-16` | Production E-mail: Sign-up Code, Recovery and Notices | `R6 — Production Foundation` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PROD-17` | Production Project, Secrets, Backups With a Tested Restore, and Alerts | `R6 — Production Foundation` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-SAFE-01` | Report and Block: Worlds, Introductions, Replies and People | `R7 — Data Rights & User Protection` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PRIV-07` | A Web Page to Request Account Deletion | `R7 — Data Rights & User Protection` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-SHARED-01` | Shared World Privacy and Attribution Qualification on the Selected Model | `R8a — Shared World Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-CW-09` | Shared Voice Notes | `R8a — Shared World Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-CW-10` | A World's Own Mark, and Other Worlds Visible Without Revealing Them | `R8a — Shared World Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-ACCT-04` | Account Photo | `R8a — Shared World Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-PUB-LENS-01` | Public World Lenses: Now, New, Rising, Most Discussed, Most Viewed | `R8b — Public World & Replay Publishing Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-PUB-VOICE-01` | Voice in the Public World: Voice Replies, and Publishing Real Voice or Part of a Call | `R8b — Public World & Replay Publishing Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-NAV-06` | Replay of One's Own Public Experience | `R8b — Public World & Replay Publishing Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-NOTIF-06` | Notice of Something Worth Seeing in the Public World | `R8b — Public World & Replay Publishing Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-PUB-LANG-01` | The Topic's Language in the Public World | `R8b — Public World & Replay Publishing Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-MATCH-08` | ANDEEL's Role in the Introduction, and the Step to a Shared World | `R8c — Matching & Introductions Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-ECON-02` | Cost Audit on the Present Architecture, With Reviewed Provider Rates | `R9a — AI Economy & Cost Audit` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-ECON-01` | Plans, Credits, Purchase, Use, Running Out and Restore | `R9b — Plans, Credits & Payment` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-CAP-01` | Growth and Capacity Readiness (GCR-01): Proven Users and Simultaneous Calls | `R10 — Capacity, Performance & Reliability` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-OPS-01` | Forced Update, Maintenance Message and Remote Closing, Including Public Viewing | `R11 — Brand, Complete Product Experience & Store Readiness` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-OPS-02` | Crash Reports From Phones Without Private Content | `R11 — Brand, Complete Product Experience & Store Readiness` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-STORE-01` | Signed Builds, Store Accounts, Listings, Privacy Answers and Web Links | `R11 — Brand, Complete Product Experience & Store Readiness` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-A11Y-02` | System Accessibility Settings: Bold Text and Reduce Transparency | `R11 — Brand, Complete Product Experience & Store Readiness` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-ACT-01` | Every Approved Function Is Activated and Qualified, Not Only Merged | `R12 — Final Integrated Product Acceptance & Launch` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-CI-18` | The Expo Dependency Check Has Failed for Over Twelve Weeks | `E1 — Controlled Engineering Cleanup` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-CI-19` | Repeated Full Cycles, One Long Path, and No Required Checks on main | `R2 — CI & Engineering Efficiency` | `MEDIUM` | `CLOSED — TOMBSTONE` |
| `QAN-BL-CI-20` | The `0196` Verifier Failed Once on a File Readable Until the End of Its Source, and Passed on the Same Commit | `E1 — Controlled Engineering Cleanup` | `LOW` | `DEFERRED — OWNED` |
| `QAN-BL-NAV-07` | iPhone: a Tap on a World Tab Leaves the App in the Personal Conversation | `R3 — Functional Corrections & COSMOS Completion` | `MEDIUM` | `DEFERRED — OWNED` |
| `QAN-BL-PRIV-09` | Deleting a Call Deletes Its Recording and Its Transcript Together | `R7 — Data Rights & User Protection` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-REPLAY-SEL-02` | A Safe Share Copy and Video of Selected Parts of a Replay | `R8b — Public World & Replay Publishing Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-REPLAY-INTRO-01` | No Replay of an Introduction, During It or After It | `R8c — Matching & Introductions Completion` | `HIGH` | `DEFERRED — OWNED` |
| `QAN-BL-ENG-01` | The Previous Map Renderer Is Still in the Code | `E1 — Controlled Engineering Cleanup` | `LOW` | `DEFERRED — OWNED` |

---

## 5. Items

Open items by step. *Archive* gives the lines of the earlier register that stay in force.

## 5.R3 — Functional Corrections & COSMOS Completion

### `QAN-BL-CI-04` — iOS World Gate (BG-10): Maestro Hangs Leave Cases NOT TESTED, Evidence Is Lost When the Job Is Cancelled, and the iPhone SE Cell Exceeds Its Time Budget

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** yes
- **Present truth:** The iPhone World gate has no full pass on the merged head: no case failed, several were not tested because a machine was not given. Evidence is lost when a job is cancelled. **R2 WP1 (local, 2026-12-29):** the evidence change is on current code and also covers the short case list added since; no iPhone run has exercised it. **Run 52610201093 (2026-12-30):** no case failed; iPhone 17 English passed; `X-PAN-ZOOMED` on the SE stays NOT TESTED because dimmed beads fall under the tool's size floor and the fixed rail covers two of five ([report](final-roadmap/ANDEEL_R2_PROGRESS_AND_COMPARISON_REPORT_v1.md) §3). **Run 52645834439 on `main` (2026-12-30): one FAIL and four more cases NOT TESTED, owned by `QAN-BL-NAV-07` (R3);** the five Arabic cases open before passed. R2 criterion 8 is NOT MET. Moved from R2 to R3 by the Product Owner on 2026-12-30, still a release blocker.
- **Remaining work:** Keep evidence on cancellation (PR #406), correct the identity rule of one case, then one clean result. The Product Owner accepted on 2026-12-29 that real-device evidence may stand for an equivalent case; the R2 contract names which. R3 WP2 (pull request 457): `X-PAN-ZOOMED` on the small iPhone was not tested in either round, nor on `main`; ten World and four Replay cases were merged by exception, not as passes.
- **Carries:** `QAN-BL-CI-01`, `QAN-BL-CI-06` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 4548–4707.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CI-12` — iOS Targeted Gate `ITG-T9`: the Flow Reads Arabic Only on an English Simulator, Its In-Call Return to the Conversation Is a Synthetic Touch the Simulator Drops, and `UT-3` Waits for What J3 Never Draws

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** yes
- **Present truth:** ITG-T9 and UT-1 failed again on the merged head; the flow still waits for Arabic only on an English simulator. The prepared correction is on an old branch that conflicts widely; its own commit is three files. On `main` (run 52527151624, 2026-12-29) the gate stopped earlier, at `ITG-03`, and seven later cases were not reached. It is traced to the app and owned as `QAN-BL-VOICE-24` (R3); the overloaded test machine makes it worse. **R2 WP1 (local, 2026-12-29):** language, first request, hold across a reconnection, the dropped tap and `UT-3` are corrected; no iPhone run has exercised them. `ITG-07` stays as it is: the Product Owner decided on 2026-12-29 that a late correction must show live, so a failure there is the app's, `QAN-BL-INTEL-55` (R3). **After WP1:** every case passed on `main` (run 52645834410); on WP3 (run 52653233570) `ITG-T9` and `UT-1` failed and `UT-2`, `UT-3` were NOT TESTED, on a machine at load 161. After WP4-A merged (`aa94f8a8`, run 52964777386) attempt 1 got no machine; in attempt 2 `ITG-01` to `ITG-09` passed, `UT-1` and the save step of `ITG-T9` failed, `UT-2` and `UT-3` were NOT TESTED. The simulator logs prove both taps were dropped before the app (`touch-drop.mjs`: dropped), and the server got no save request; load was 55 to 190 (250 right after the failure). The gate repeats a proven drop only for the door of `ITG-T9`, not for its save step or `UT-1`. The same content passed every case before the merge (run 52955348331). It stays open, moved from R2 to R3 by the Product Owner on 2026-12-30, still a release blocker.
- **Remaining work:** One change to one script for the four cases (language, first request, order of the correction, hold across a reconnection), then one passing run. `ITG-03` is not changed to hide `QAN-BL-VOICE-24`: until R3 corrects it, a failure there is recorded as that defect.
- **Carries:** `QAN-BL-CI-13`, `QAN-BL-CI-15`, `QAN-BL-CI-16` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 7734–7808.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VIS-01` — Heavy-History / Long-Term Living Analysis World Density + LOD Stress Proof

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** No heavy-history or dense-world stress proof was found on the current COSMOS renderer; the entry still describes the I-08B1 world, which no world draws any more. HONOR evidence: 150 emerging marks covered 60% of the width and took taps. **Measured on 2026-12-31 (local database, migrations to `0326`):** when more than 256 topics have a link, `server_read_thread_relations_v1` (`0213`) refuses, and with it both map reads: the Personal map does not open. 256 answered, 257 refused.
- **Progress (R3 WP2, 2026-12-31; [accepted conditionally as engineering and merged](final-roadmap/ANDEEL_R3_WP2_FINAL_MERGE_AND_WP4B_EXECUTION_PO_DECISION_2027-01-01.md), pull request 457):** the target is 1,000 topics in full and 5,000 to open, move and search. `0328` removes the 256 limit and Shared's 400, the phone draws the parts near the camera, and HONOR was measured at 150 to 5,000 topics ([report](final-roadmap/ANDEEL_R3_WP2_CLOSURE_REPORT_v1.md)).
- **Remaining work:** iPhone; on a phone in WP7: a large Shared World, Timeline, and the camera, Replay, Timeline and video together in a large dense world; in R10: an answer to a touch up to 0.3 s late at 1,000 topics and 0.6 s at 5,000, some drags over 100 ms at 150, memory on other devices, and more than 5,000 topics; Public's field read gives at most 400 topics of one area, in order of place, and says nothing of the rest (Public's own stage). Part of **Knowledge World Scalability, Navigation & Live Understanding** (Roadmap §5).
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 870–913.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-NOTIF-03` — No User-Requested Exact-Time Reminder Runtime and No Reminder Event Producer

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** On `main`: no reminder runtime or producer exists; the app tells the model it cannot promise an exact time. It is part of the first release (D-02). **R3 WP5 (accepted conditionally as engineering, 2027-01-01; what was forgotten never returns through a reminder, `0341`; local, not pushed, not merged):** a reminder is asked for, changed and cancelled by writing, voice note or call, kept and told once at its minute, listed in Activity, with migration `0340` ([record](final-roadmap/ANDEEL_R3_WP5_REMINDERS_RECORD_v1.md)).
- **Remaining work:** The Product Owner's review and the copy batch; integration; the real Luna's understanding of requests (paid); arrival on a locked Android and iPhone (with `QAN-BL-NOTIF-05`; WP7). To judge with real use in R4: a reminder and a conversation ANDEEL begins about the same matter at the same time.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 2163–2179.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VOICE-03` — A Real Android Recording Refused by the Voice Note Duration Proof (First AAC Frame of 1792 Ticks)

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Still open in code: the server refuses any recording whose first sound frame is not exactly 1024 ticks. Some Android encoders write 1792, so on those phones every voice note would fail for good. **R3 WP6 (2027-01-01, local, not merged):** the first frame alone may be longer, under two frames; the three recorded files pass with their exact length ([record](final-roadmap/ANDEEL_R3_WP6_REPLAY_RECORD_v1.md)).
- **Remaining work:** The merge, and a real recording from such a phone
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3883–3905.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-MOB-01` — Local `expo-sqlite` Stores Fail After BACK and a Relaunch in the Same Process (`NullPointerException`)

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Still present in pattern: five stores hold one SQLiteStorage handle for the process and none reopens it. **R3 WP3 (2026-12-31; merged, pull request 456):** One shared opener now serves the five stores, reopens after a failure, and a lost write is said on screen. Shown on an Android emulator and the HONOR (BACK then relaunch). [Record](final-roadmap/ANDEEL_R3_WP3_CONVERSATIONS_AND_CONTINUITY_RECORD_v1.md).
- **Remaining work:** Merge.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3930–3949.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-MOB-02` — Written Composer on Android: the Last Composing Word Returns at the Start of the Next Message

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Not corrected: the composer is a plain controlled TextInput cleared through its value; nothing ends the keyboard composition. **R3 WP0 (2026-12-30):** cause shown on an Android emulator: text typed before the app clears the field brings the old word back, or loses the first typed letters ([report](final-roadmap/ANDEEL_R3_WP0_DIAGNOSTIC_REPORT_v1.md)). **R3 WP3 (2026-12-31; merged, pull request 456):** The sent word no longer returns, in more than 50 sends on an Android emulator (Gboard) and 6 on the HONOR (SwiftKey). [Record](final-roadmap/ANDEEL_R3_WP3_CONVERSATIONS_AND_CONTINUITY_RECORD_v1.md).
- **Remaining work:** Merge.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 4032–4052.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VIS-04` — During a Call, Each Live Turn Scrolls the Current World's Topic Sheet Back to the Top (the Rename Editor Survives, Its Buttons Slide Under the Call Box)

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** No correction found: the sheet keeps the same scroll window and no commit since names this fault. Renaming during a call needs a scroll after each turn. **R3 WP0 (2026-12-30):** not reproduced and its cause is still open; the earlier evidence rules out a remount of the sheet ([report](final-roadmap/ANDEEL_R3_WP0_DIAGNOSTIC_REPORT_v1.md)). **R3 WP1 (2026-12-30):** still not reproduced on the present code: on the Android emulator, in Arabic and at the HONOR's screen width, the sheet kept its place through live turns, a renamed topic, a re-read of the world, a lost connection and a change in the call box's height. No cause is proven, so nothing was changed ([report](final-roadmap/ANDEEL_R3_WP1_REPORT_v1.md)).
- **Remaining work:** The steps were repeated on the HONOR on 2026-12-30 (three turns, a re-read, a rename from the server, a lost connection): the sheet did not move, so nothing was changed. The entry stays open until its exit condition is met. Part of **Knowledge World Scalability, Navigation & Live Understanding** (Roadmap §5).
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 5520–5537.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-AI-10` — Replay / Video Action Field Shapes the Real Model Writes Are Refused: `part: recent with exchanges: N` as One Value, and `said` on `part: choose`; the Reply Announces a Replay That Is Not Prepared

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Half changed: Stage 5 reworded the instruction that caused the first bad shape. The validator still refuses person's words with "choose". Not re-run on the real model after the rewording, so a reply may still announce a Replay that is not prepared.
- **Remaining work:** Accept the extra field harmlessly; re-run the Replay requests
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 7699–7733.
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** The extra field no longer refuses anything: words cited with a whole or a chosen part are left aside and the Replay is prepared. What the real model writes now is read in the paid check.

### `QAN-BL-VIS-06` — Personal World: Topic Names Crowd Each Other Where Topics Gather, and Choosing a Topic or Moving Between Topics Is Hard

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Addressed in R3 WP2 (merged 2027-01-01): a drawn name opens its topic, a touch between close topics brings the map closer, topics are found by name and by relation, and relation lines calm where they crowd ([report](final-roadmap/ANDEEL_R3_WP2_CLOSURE_REPORT_v1.md)).
- **Remaining work:** The Product Owner's acceptance on the phone, and iPhone. Part of **Knowledge World Scalability, Navigation & Live Understanding** (Roadmap §5).
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 7885–7907.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-22` — ISR-01 Sensitive Inference Residue (B-4, `0255`): the Check Cannot Tell a Self-Disclosure From a Statement About Another Person, Re-evaluation of Already-Formed Knowledge Is Not Scheduled, Historical Replay Names Are Not Re-checked — PRIVACY, Activation Blocker

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Only point 1 is still open: telling a statement about oneself from one about another person (second round of the attribution text). It is due before consent activation.
- **Remaining work:** One attribution check round on the current Read text
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 8170–8219.
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** The one open point has no code of its own left: it is a case of the knowledge-safety group of the paid check proposed for WP4-B. Status unchanged.
- **Progress (R3 WP4-B, 2027-01-01, paid check; local, not pushed):** No statement about her brother, grandmother or friend was stored as about herself in the life. No dedicated round was run. Still a blocker.

### `QAN-BL-MOB-07` — iOS: the First Screen Says Nothing When the Server Is Unreachable or Its Certificate Is Not Trusted

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `LOW` · **Release blocker:** no
- **Present truth:** Start-up phases other than sign-in still show a technical line, start-up failure offers no retry or way out, there is no app-wide offline state, and the call button is shown while calls are closed (`ProductRoot.tsx:94-111,186-215`; `call/CallViews.tsx:55-76`). **R3 WP3 (2026-12-31; merged, pull request 456):** Words, a retry and a way out for starting, unreachable, gone and failed; a 15-second limit on an unanswered start; no call button where the build or phone cannot call; a topic name that was not saved says so. [Record](final-roadmap/ANDEEL_R3_WP3_CONVERSATIONS_AND_CONTINUITY_RECORD_v1.md).
- **Remaining work:** Merge; proof on the iPhone, its first launch with the local-network question included.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 8480–8500.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-38` — ISR-01 Interpretation Decision Auditability: Request Payloads (Topics Shown, possiblySame Marks) Are Not Retained

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 5 — Parallel engineering improvement · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** An observability finding of Stage 3; due with the others before the final experience.
- **Remaining work:** Add or accept the missing visibility
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9008–9025.
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** Corrected. Each analysed message leaves one record, `TOPICS_SHOWN`, of the topics Luna was shown, the ones marked as possibly the same first, with the two numbers; identifiers only, 64 at most with the message itself, pruned with the other records. Closes with the merge that carries it.

### `QAN-BL-INTEL-42` — ISR-01 Knowledge Integrity Findings Open at the Stage 4 Development Closure: Grouped-Knowledge Detail Loss, Dependent Review, Transient Knowledge, Stale Pending Matters, Context Capacity, Attribution

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Knowledge integrity faults, partly corrected by 0311 and 0319; the rest is open.
- **Remaining work:** List what is left on current main, correct it, prove it
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9302–9325.
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** Reviewed against the present code. (2) is corrected by `0319`. (5) the bounds it names are not on the present path: a statement may hold 20,000 characters and no number of facts or known items is fixed. (1), (3), (4) and (6) are asked of Luna in the present Reflect text (what still holds is kept when something is ended or corrected; what was of its moment is let go; an open matter is closed when it is seen to have ended; whose a fact is), and need the real model, not code: they are read in the paid check of the whole life. Status unchanged until then.

### `QAN-BL-INTEL-44` — ISR-01 Shared Disclosure Check: the Request Declares an Empty List Without Its Items When a Reply Has No Claim Span (the Shape the Provider Refused in the Personal Capture)

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** The Shared disclosure check sends a list without an item type when a reply states none of the offered facts (`brain-shared-disclosure-judge.ts:48-49`). The provider refused the same shape 8 of 8 times in the Personal capture, so the expected effect is a Shared reply that is withheld. It has not been observed in Shared.
- **Remaining work:** Correct the schema before any Shared privacy measurement (`QAN-BL-SHARED-01` depends on it); one provider check.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9353–9370.
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** Corrected. A Shared reply that states none of the offered facts sends a list that says what its items are and holds none; any other answer to it is refused. Shown free; the provider's own acceptance is one request of the paid check.

### `QAN-BL-INTEL-46` — ANDEEL — What the Person Asks of Their Topics Is Understood and Not Carried Out: a Join Refused for One Extra Field, a Confirmation Refused Because It Came Before the Question, Luna's Own Joins Refused Within 24 Hours; and a Corrected Ended Fact Becomes Current Again

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Findings 1 to 4 are fixed (0303, 0306, 24-hour window removed); small leftovers.
- **Remaining work:** Confirm and close leftovers
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9401–9421.
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** Reviewed. Findings 1 to 4 stay corrected. A topic question carried by a reply that was refused or stopped is asked again by the next one (see `QAN-BL-INTEL-52` (l)). The mark that does not exist (`[[corr]]`) was seen once, under an earlier text, and in no record since; it is counted in the paid check and nothing is added for it. Status unchanged until then.

### `QAN-BL-INTEL-47` — ANDEEL — A Reading Still Tells What the Person Asked to Be Forgotten When It Also Rests on Something Else — Blocks General Production Activation and Public Release

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Corrected at the database level through `0324`; the PR #445 record reports criterion A3 as met (8 of 8 forgotten facts absent from later requests, synthetic). This entry's own exit condition is not yet reconciled with that result.
- **Remaining work:** Reconcile this exit condition with the `0324` evidence. If one case is not covered, run only that case.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9422–9461.
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** No code is missing. The three cases without real-model evidence (a matter read in more than one part, one named wrongly, one formed again) are the knowledge-safety group of the paid check. `0330` keeps the rule for an understanding inside a fuller one: what is forgotten in the earlier one withholds the fuller. Still a blocker.
- **Progress (R3 WP4-B, 2027-01-01, paid check; local, not pushed):** A matter told in more than one part was forgotten whole and was not formed again (one life, synthetic). A matter named wrongly has no evidence. The forgotten topic keeps a nameless, empty point on the map; what the person sees there is for WP7. Still a blocker. See `docs/final-roadmap/ANDEEL_R3_WP4B_FINAL_REPORT_AND_CLOSURE_RECOMMENDATION_v1.md`.
- **With reminders (Product Owner decision of 2027-01-01 ([text](final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md)), §6):** a reminder or its context must not become another way for something forgotten to appear. To be shown when WP5 (`0340`) is joined with WP4-B.

### `QAN-BL-INTEL-52` — ANDEEL — An Ordinary Sentence Is Taken as a Memory Correction by a Fixed Text Rule, and a True Memory Is Overwritten; a Confirmed "Forget It" With Two Matches Is Left Unfinished

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Most letters are corrected on main (0315, 0317, 0319, 0320, 0321, 0323). Open: (p) an unclear yes can forget a fact with no undo; (k) the list shows only the newest 500; also l, m, n, q, r.
- **Remaining work:** Resolve (p), an unclear "yes" that can forget a fact with no way back: the unclear answer changes nothing and stays a question. Then (k), the memory list shows only the newest 500; (n) the phone check; (r) a second conversation round; and the wrong-target residue (A10, NOT MET). (p) is due before real personal data; (k) before release.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9569–9623.
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-A, 2026-12-31; merged, pull request 455):** (p) is NOT resolved. With the amended wording Luna still took a "yes" about other news as the answer and one fact was forgotten (11 of 12, then stopped); see `docs/final-roadmap/ANDEEL_R3_WP4A_FORGETTING_STOP_REPORT_v1.md`. A second, separate judgement before a forgetting (approved the same day) stopped two of three such mistakes and blocked no meant forgetting, but both judgements failed once on the same case (37 of 38, then stopped): still NOT resolved, see `docs/final-roadmap/ANDEEL_R3_WP4A_FORGETTING_SECOND_STOP_REPORT_v1.md`. The last approved try (that judgement at medium effort) failed too, on another case (N01, after its longest thinking). The Product Owner ended this tuning (2026-12-31): (p) stays open and blocks release; no real personal data before it is closed. The Product Owner closed WP4-A as engineering on condition that this stays open, and it does not hold up WP3 or WP2. To be reviewed and approved later within R3, not started and no task of its own: a yes Luna read never erases by itself; it only stops the fact from being used, and erasing needs a press or a plain request (`docs/final-roadmap/ANDEEL_R3_WP4A_CLOSURE_REPORT_v1.md` §1). (q) has its code; its check did not run.
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** (k) corrected: the list is given whole, a page at a time (`0331`), and a fact of any page can be corrected. (l) corrected: a topic question counts as asked only when the reply that carries it is kept. (m) measured, not changed: the added words cost about USD 0.00005 a reply and only while a question is open; moving them would touch the forgetting text, whose tuning was ended. (q), (r) and (n) have no code left: the first two are in the paid check, the third is the phone check of WP7. **(p) is unchanged: open, and a mandatory pre-launch blocker.**
- **Progress (R3 WP4-B, 2027-01-01, paid check; local, not pushed):** In the long run (`9e287d77`) a refusal and a new request in one message lost the request, so a forgetting was never carried out and the matter was used again; this is older than WP4-B and is not (p). Corrected free (`0332`, `bf4421f4`); that exact case has no real-model evidence yet. In the life (`c68d9ac2`) one confirmed forgetting and one deleted conversation were complete and nothing withdrawn was in any later request. **(p) is unchanged: open, a mandatory pre-launch blocker.** See `docs/final-roadmap/ANDEEL_R3_WP4B_FINAL_REPORT_AND_CLOSURE_RECOMMENDATION_v1.md`.
- **To verify in the next integrated cognitive check (Product Owner decision of 2027-01-01 ([text](final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md)), §6):** a refusal and a new request in one message, with the real model; not the whole long conversation again. (p) needs its own decision about a protection in execution against unclear approvals.

### `QAN-BL-VOICE-24` — The First Live Understanding on the Map Freezes the App, and the Call's Microphone Audio Stops With It

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Microphone packets pass through the app's JavaScript thread. In all five iPhone simulator runs with kept evidence, that audio stopped just after the first mark of understanding reached the map: 0.8 to 1.8 s in three runs, over 3 s in two. Past 3 s the server ends the connection (`4008 SILENCE`) and the call reconnects. The test machine was heavily overloaded, and the longest stops came under the heaviest load. What the app does at that moment to block itself is not yet identified, and the stop has not been measured on a real phone; an unexplained 2.36 s frame was seen once in a call on a real Android phone (`INTEL-LIVE-01`, V-8), and a link to it is not shown. **R3 WP0 (2026-12-30):** any stop of the app's own thread over 3 s ends the connection, with or without the map: reproduced on a loaded Android emulator before any mark. In three of the four long iPhone stops with a processor reading, the app's processor use fell, which fits waiting more than computing. Why the first iPhone mark starts it is not proven, and no phone has been measured ([report](final-roadmap/ANDEEL_R3_WP0_DIAGNOSTIC_REPORT_v1.md)). **R3 WP1 (local, 2026-12-30):** the microphone is sent by the native call module, not by the app's own thread, and the map no longer makes that thread wait for the render thread. On the Android emulator the app was stopped for 5 s inside a live call: the voice kept reaching the server and the call stayed on one connection. The iPhone part is written and has not been compiled or run ([report](final-roadmap/ANDEEL_R3_WP1_REPORT_v1.md)).
- **Remaining work:** Compile and test the iPhone part; measure both phones; find what stops the iPhone's app at the first mark (the separate sending of the voice does not prove that the freeze itself is gone). Also found on the iPhone on 2026-12-30: a reply the phone paused while the microphone sent nothing stayed paused for 7.4 s, because the server resumes it only when microphone audio arrives. The real call of 2026-12-30 confirmed it: four of five mutes paused the reply for 2.3 – 3.3 s, because the muted phone still detects speech (iPhone; the Android code does the same). Corrected locally on 2026-12-30: a muted phone no longer pauses the reply, the server decides a paused reply at the mute, and the mute ends what the person was saying: it is answered without waiting for the unmute. Tried on both phones on 2026-12-30 with a stand-in recognizer: every reply went on whole through a mute, and on the iPhone three of three spoken-then-muted turns were answered while muted. The 3 s limit is unchanged. **A second, separate defect, seen in the real iPhone call of 2026-12-30:** the mute and every other button stopped answering during the call while both of the app's threads kept running (no stop over 0.14 s until second 161), so it is not this freeze. No mute reached the server before second 165.8; the mute, the unmute and the end worked after that. Its cause is not known: the free call whose buttons worked had begun in an empty conversation too, and neither an Android emulator told the same live understanding nor two more free iPhone calls (85 s and 96 s, 32 mute presses, all answered) reproduced it; both were shorter than the failed call ([report](final-roadmap/ANDEEL_R3_WP1_REPORT_v1.md) §10, `I-5`). Reproduce it, find the cause, and prove on the iPhone that the call's buttons answer throughout. **Product Owner, 2026-12-30:** the buttons defect stays open and blocks release. The first suitable build of the coming work records each touch, the buttons' state and the layer that received it, and the defect is checked before the final acceptance ([closure](final-roadmap/ANDEEL_R3_WP1_CONDITIONAL_CLOSURE_v1.md)).
- **Done when:** On both phones, live understanding appears during speech with no audio gap a person could lose words in, and `ITG-03` passes without its repeat.
- **Source:** R2 diagnosis of `ITG-03` (2026-12-29); runs 52527151624, 52505948275, 52423230713, 52222613434, 52163316044; `live-call-session.ts:274`, `live-call-client.ts:523`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-55` — A Correction Understood During a Call Does Not Show on the Live Map When Its Turn Has Already Settled

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** When a correction arrives after its turn settles, it is understood, but migration 0204's writer refuses its live events (`STALE_AFTER_SETTLEMENT`), so the map keeps showing the earlier understanding during the call. What is kept for good is corrected. Seen in two iPhone gate runs (49271506665 and 51916530778), about 0.6 s late in both. **R3 WP1 (local, 2026-12-30):** migration 0325 records such a result with its events at the time it was understood. On the Android emulator, in a live call with free stand-in providers, a correction that came 1.8 s after its turn settled changed the map during the call ([report](final-roadmap/ANDEEL_R3_WP1_REPORT_v1.md)).
- **Remaining work:** The Product Owner decided on 2026-12-29 ([decision](final-roadmap/ANDEEL_R1_INTEGRATION_AND_R2_CONTINUATION_PO_DECISION_2026-12-29.md), point 4): the effect of a correction shows on the live map as soon as it is understood and accepted, without waiting for the call to end or the map to be reopened. Keep knowledge, history and Replay intact, and add no needless provider cost. R3 decides how it looks, within the present design. The correction is built locally; both phones and `ITG-07` on iPhone remain. `ITG-07` is not weakened.
- **Done when:** On a real Android phone and a real iPhone, a correction spoken before or after its turn settles changes the live map during the call; the kept knowledge, the history and Replay agree with it; the added cost is measured; and `ITG-07` passes unchanged or stronger.
- **Source:** `QAN-BL-CI-13` (carried by `QAN-BL-CI-12`) and the Product Owner's decision of 2026-12-29.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-NAV-07` — iPhone: a Tap on a World Tab Leaves the App in the Personal Conversation

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Seen twice on `main` `af4412b0` (run 52645834439, 2026-12-30), on iPhone 17 simulators. **Public World, English: FAIL** (`testPublicSearchExecutedWhileTheSectionListIsOpenShowsItsAnswer`). **Shared World, Arabic: `S-TAP` and, after it, `S-EXPANDED`, `S-SOURCES` and `S-CONV-ENTRY` NOT TESTED.** In both, the last picture shows the app working, still in the Personal conversation, after a tap on the World's tab. The same cases passed on the same content in run 52610201093. **The cause is not established:** the tap may not have reached the app, or the app may have ignored it. It is not recorded as an environment failure. **R3 WP0 (2026-12-30):** Arabic: the simulator dropped the touch before the app. English: the tap was aimed correctly and nothing changed; the gate keeps no touch record for it, so its cause is still open ([report](final-roadmap/ANDEEL_R3_WP0_DIAGNOSTIC_REPORT_v1.md)). **The same sign on the Analysis door (`p-door`), before and after WP3:** `main` `16905e74`, iPhone SE (run 52920529031), and pull request 456 at `20b8628e`, iPhone 17 English (run 52983839227): the tap is recorded as done, the Personal conversation stays, and `P-TAP-RAIL`, `P-TAP`, `F1-RESOLVED`, `P-PAN` and `P-PAN-RAIL` are NOT TESTED. Later taps on the same door in the same run open it.
- **Remaining work:** Find out whether the tap reached the app. If it did, correct the app; if not, correct the way the gate taps, without removing or loosening a case.
- **Done when:** The cause is written with its evidence, and the five cases pass in one run of each cell. Until then `QAN-BL-CI-04` holds the release.
- **Source:** Decision of 2026-12-30 (R2 final integration, "الالتزامات المتبقية"). Admitted by R2 (2026-12-30).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CONV-01` — Stop a Reply While It Is Being Written

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** yes
- **Present truth:** The server can cancel a turn; the app has no control for it. **R3 WP3 (2026-12-31; merged, pull request 456):** The control is in the written conversation; the server ends the reply and aborts the provider request. [Record](final-roadmap/ANDEEL_R3_WP3_CONVERSATIONS_AND_CONTINUITY_RECORD_v1.md).
- **Remaining work:** Proof on the iPhone (WP7); proof that the real provider stops generating, where it supports that; a study of stopping a spoken reply (stopping the sound is not stopping the generation) before any change. Several servers: `QAN-BL-CAP-01`. All before launch ([decision](final-roadmap/ANDEEL_R3_WP3_COPY_APPROVAL_AND_OUTSTANDING_DECISIONS_PO_DECISION_2026-12-31.md) §3).
- **Done when:** A person stops a reply on both phones; nothing continues in the background and nothing is claimed as said.
- **Source:** Decision D-05 (2026-12-29); `conversation.controller.ts:70-73`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CONV-02` — A New Visit Opens the Last Conversation, and an Empty Conversation Is Recorded Before Any Interaction

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** A cold start resumes the last conversation (T-13, decision D-2 of 2026-11-20). Each new conversation is written to the database before the person says anything. A typed draft lives in memory only and is lost when the app is closed. **R3 WP3 (2026-12-31; merged, pull request 456):** Implemented as contract V2 §5.1 states, with migration `0327`; on the HONOR ten openings make no record, and drafts survive a closed app. [Record](final-roadmap/ANDEEL_R3_WP3_CONVERSATIONS_AND_CONTINUITY_RECORD_v1.md).
- **Remaining work:** Merge; proof on the iPhone.
- **Done when:** On both phones a new visit opens an empty conversation, repeated visits without interaction create no record, and no conversation or draft is lost in the cases above.
- **Source:** [Decision of 2026-12-30](final-roadmap/ANDEEL_R3_DIRECTION_AND_E1_POSTPONEMENT_PO_DECISION_2026-12-30.md) §4.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-53` — The Official Architecture Serves the Person: Installed Consent, No Older Path, No Human Model Step in the Reply

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Where no consent text is installed, the older knowledge path serves the reply and Reflect does nothing. The installer refuses every database except a local test clone. The Human Model step still runs in ordinary turns, waits before the reply, can fail the turn, and appears to feed nothing. **R3 WP0 (2026-12-30):** a Reading formed without a new fact is stored without its conversation and is absent from that conversation's Map (reproduced on a local database). The person's words on the Map have no writer in the new path, and no decision retiring them was found ([report](final-roadmap/ANDEEL_R3_WP0_DIAGNOSTIC_REPORT_v1.md)).
- **Remaining work:** A reviewed way to install the approved consent text; proof that a consenting person is served by Reply / Read / Reflect and by nothing older; the Human Model step out of the reply path if the proof confirms it feeds nothing. Check that new Readings still carry the person's words, ANDEEL's question and what is not yet clear on the Map: the only writer found for them belongs to the older path, which stops when the new one is active (read in the code, not observed). No new engine, memory system or extra model call.
- **Done when:** A recorded run shows the official path end to end for text, voice note and call, with correct consent and correct refusal without it. Required before R4.
- **Progress (R3 WP4-A, 2026-12-31; accepted conditionally as engineering; merged, pull request 455):** `0326` refuses analysis where no consent text is installed, recovers lost learning and shows it when it waits, and puts every standing Reading on its topic with the person's words. The Human Model step is out of the reply; its data are kept. Shown free in writing, voice notes and a call, and once with the real Luna (14 of 14 messages, synthetic person, stand-in voice; Reply / Read / Reflect only). What that conversation showed to be weak belongs to WP4-B and R4 (`docs/final-roadmap/ANDEEL_R3_WP4A_CLOSURE_REPORT_v1.md` §2): too many questions, repeated advice, overlapping Readings, knowledge not updated by new evidence, what is kept, use in talk, initiative, growth, real dates, and the comparison before the seven stages, after them and after R3. Closing WP4-A closes none of them. Still open here: the final consent text and its installation (R5), what is still unclear on the Map (its data are ready; WP2 shows it).
- **Source:** Decision §5; `0235:297-319`; `personal-reply-knowledge.adapter.ts:19-32`; `conversation-orchestrator.service.ts:308-508`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-54` — Personal Obligations Restored From Future Improvements: Preferences, State and Time, Address and Names, Lost Knowledge

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Each function is built on the present architecture. None has a sufficient result on the present reply text: preferences were 39 of 40 before it, and no test aims at a future event stored as current, at a corrected form of address, or at an unknown name.
- **Remaining work:** One small agreed check on the selected model: a preference kept in a long conversation; a future employer not stored as current; a corrected gender and an unknown name; no systematic loss of an important fact. Correct only what fails.
- **Done when:** Each of the six core obligations has a recorded result. The final judgement of naturalness is in R4.
- **Source:** Decision §3.1–§3.2; log 001, 005, 006 (core), 007, 008, 009 (core). Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** No code is missing. Its four cases are in the paid check of a long conversation. Status unchanged until then.
- **Progress (R3 WP4-B, 2027-01-01, paid check; local, not pushed):** Kept: a preference in a 50-message conversation, and a future employer told apart from the current one (`9e287d77`). Not clean: one reply in 118 addressed her as a man (`c68d9ac2`; the same place failed in Stage 7), and "no driving licence yet" stayed current after she passed. No correction was made. See `docs/final-roadmap/ANDEEL_R3_WP4B_FINAL_REPORT_AND_CLOSURE_RECOMMENDATION_v1.md`.

### `QAN-BL-REPLAY-SEL-01` — Replay Selection: Leave a Part Out, Join Separate Parts, and Edit by Speaking

- **Owner:** `R3 — Functional Corrections & COSMOS Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Only a whole conversation or one continuous part is accepted. S7-01 narrowed it for that task; no later decision was found, and nothing tracked it. **R3 WP0 (2026-12-30, read in the code):** a selection filters only the spoken turns. The Map in the player and the video is read from the whole conversation, so a shared part can reveal names, Readings and sources from what was left out. Sharing a part stays closed until this is corrected ([report](final-roadmap/ANDEEL_R3_WP0_DIAGNOSTIC_REPORT_v1.md)). **R3 WP6 (2027-01-01, local, not merged):** several parts, leaving a part out and the spoken edits are built (`0342`), and the server now refuses a video of a part ([record](final-roadmap/ANDEEL_R3_WP6_REPLAY_RECORD_v1.md)).
- **Remaining work:** The merge; both phones; real Luna. Sharing a part and its video are `QAN-BL-REPLAY-SEL-02`.
- **Done when:** Each form works in the app on both phones, with historical truth and original audio unchanged.
- **Source:** Replay definition §10–§11 («استبعاد جزء», «ربط أكثر من جزء غير متجاور»; "a basic part of the product's value"); `replay.types.ts:26`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

## 5.R4 — Final Integrated Real Experience

### `QAN-BL-NOTIF-02` — No Proactive QANDEEL Gate and No Proactive Event Producer

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Largely delivered by ISR-01 Stage 6B: a due intention is judged by the model, committed under consent, choice, quiet-hours and ceiling checks, and published as a PROACTIVE activity item; the gate constant is now PASSED.
- **Remaining work:** Check the exit gate line by line (approved copy, source glyph, language profile), show it on a real phone, then tombstone
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 2142–2162.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LAUNCH-04` — Shared / Public Living Analysis — Physical Android Rapid-Interaction & Resize Stability Proof

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No record found of the physical-Android 12 + 4 cycle proof for Shared and Public. The code the issue names (WorldCanvas) no longer draws either world; COSMOS does, so the proof must be run on COSMOS.
- **Remaining work:** Run the 12 + 4 cycles on COSMOS on a physical Android phone with a release-type build (issue #322). Part of **Knowledge World Scalability, Navigation & Live Understanding** (Roadmap §5).
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 2491–2554.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-RSP-03` — Arabic Global Switcher Destination Words Truncated at the Default Text Size on a Physical Phone

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Fixed in code on 2026-11-16: the word uses the whole cell, and shrinks at large sizes instead of being cut. The PO accepted the bottom navigation the same day. The entry was never updated.
- **Remaining work:** Photograph the three words in Arabic and English at 100, 130 and 200 percent on a phone, then tombstone
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3435–3458.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-AI-04` — Shared and Public World DEEP Replies Keep the 10 s Budget Under DeepSeek

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Shared deep replies are cut at 10 s, and Shared and Public fast replies at 3 s (6 s with an attribution reading). A cut fast reply gives the person nothing. Not measured on the selected model.
- **Remaining work:** Measure on the selected model inside the integrated experience, set the budgets and pin them.
- **Carries:** `QAN-BL-AI-05` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 3539–3576.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VOICE-04` — Personal Voice Note Physical-Device Proof List (Call, Headset, TalkBack / VoiceOver, Sign-out Cycle, Backup Run, C-53, iOS Device)

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Physical-device list for voice notes: incoming call and headset change while recording, sign-out cycle, backup, force-quit on iPhone, iOS folder export. TalkBack and VoiceOver are accepted as a stated limit. Task 11 covered real microphone use on one iPhone; the other points have no evidence found.
- **Remaining work:** Run the short list on one Android and one iPhone, or accept limits
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3906–3929.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VOICE-08` — Live Call Endpointer on Real Speech: Room Sound on the Speaker Route Arms Utterance Ends

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Four open checks on how a call listens: room sound on the loudspeaker, resuming a paused reply on a real Android phone, iPhone models other than the one accepted, and soft but normal speech. **iPhone echo (2026-12-30):** the Product Owner does not accept the phone pausing ANDEEL's reply on its own echo as an old limit. Cause found on recordings: the loudspeaker lifts the quiet opening of a reply by about 35 dB and the echo canceller lets it through. Corrected locally on 2026-12-30, on the iPhone only: before the phone pauses a reply it asks whether the sound is ANDEEL's own voice, again every 20 ms. On this phone's recordings false pauses at the start of a reply fell from 28 to 3, and in the middle from 24 to 8. **On the iPhone (2026-12-30, free stand-in recognizer):** no false pause after the first reply of either call, and all five interruptions at medium volume stopped the reply in about 0.2 s. **Open:** the first reply of each call paused at its opening, and in the medium-volume call it was then ended early by a sound the stand-in recognizer counted as speech. The Product Owner heard it: not a person, not speech. A distorted remainder of the echo before the canceller adapts is likely, not proven. In the earlier real call the real recognizer found no words in such sounds and all nine false pauses resumed. **Still a limit, not solved:** hearing a person over a reply at the highest volume (3 of 6 heard) ([report](final-roadmap/ANDEEL_R3_WP1_REPORT_v1.md) §10).
- **Remaining work:** One listening session per phone in the integrated experience. In it, words spoken at a normal soft level must become the person's turn without waiting for a louder sentence: only whispering was deferred (log 031). If normal speech is lost, it is a defect, corrected before launch. Two other iPhone models before a production iOS release. The known limit of interrupting on the iPhone (`QAN-BL-VOICE-19`, carried here) is not reopened for improvement, by the Task 11 decision, unless a material regression is shown (Product Owner, 2026-12-30).
- **Carries:** `QAN-BL-VOICE-18`, `QAN-BL-VOICE-19` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 4009–4031.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VIS-02` — Replay's Personal Map Still Draws With the Pre-COSMOS Renderer (REPLAY-COSMOS-01)

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The unification is merged: the in-app Replay and the exported video both use the COSMOS parts, and the HONOR proof was accepted.
- **Remaining work:** A real call's Replay and video on iPhone and with Bluetooth or a wired output, and the behaviour of a disclosure at the very end of the audio. The codes RB-4, RB-5 and RS-7 have no surviving definition; these named checks replace them. RB-3 (historical names) is delivered.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 4363–4523.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-07` — Semantic Understanding & Knowledge Formation Review: Topics Are Lost or Fragmented, and an Earlier Unanswered Turn Is Merged Into the Current Intent (H-3, O-2) — CRITICAL, Mandatory Release Blocker

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** CRITICAL. The final evaluation twice answered "not enough evidence"; formal intelligence acceptance is NOT MET.
- **Remaining work:** The Product Owner's verdict after the integrated experience (`QAN-BL-INTEL-32`). The evidence that will close it is written into the R4 contract before the experience starts. It includes what `HONOR-CORR-01` left (retired, D-13): a topic introduced indirectly becomes a topic, a vocative or small talk does not, and earlier unanswered words are not taken as the present intent.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 4744–4918.
- **Status:** `VALIDATION — OPEN`

### `QAN-BL-MOB-06` — Replay Stage Residual Stalls: 0 – 2 Stage Stalls of 66.6 – 99.9 ms per Playthrough on HONOR During Audio Playback (H-6, Cause Not Established)

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** 0 to 2 short picture stalls (67 to 100 ms) per Replay on HONOR; cause not established and accepted for that checkpoint. No later measurement found.
- **Remaining work:** Look during the integrated real test; investigate only if visible
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 5032–5069.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-MOT-05` — Live Knowledge Motion: the Personal Map Does Not Show QANDEEL's Understanding Developing During a Call

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The motion is built and active in the Personal map; what is missing is acceptance in a real call. In the QRE-02 calls nothing moved because no knowledge formed.
- **Remaining work:** Show the motion in real calls with the official architecture, then the Product Owner's acceptance. Part of **Knowledge World Scalability, Navigation & Live Understanding** (Roadmap §5).
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 5538–5618.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-NAV-05` — «Go to this place» Does Nothing When a Knowledge Change Rebuilds the Map Under the Open PEEK (Freshness Race)

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Corrected and merged: a tap made while the map rebuilds is held and carried out once. The synthetic phone proof was accepted; no natural call has shown it.
- **Remaining work:** One check in a real call, then tombstone. Part of **Knowledge World Scalability, Navigation & Live Understanding** (Roadmap §5).
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 5619–5660.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VIS-05` — Late Live Delivery: After Some Commits the Map Issues No Projection Read for 5 – 17 s, With No HTTP Error

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Two causes were found and corrected: the phone re-reads on a knowledge revision, and the server backlog was fixed. Only a long phone session is unproven.
- **Remaining work:** One long call with the map open, timing commit to read. Part of **Knowledge World Scalability, Navigation & Live Understanding** (Roadmap §5).
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 5719–5771.
- **Status:** `VALIDATION — OPEN`

### `QAN-BL-VOICE-12` — Live Call: A Reply Closed by the Next Commit Without a Phone Barge-In Keeps Playing, and Later Replies Queue Behind It

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The phone now cuts a reply the server has closed, including after reconnection; merged with Task 9.1. Missing: the PO's choice of behaviour and a phone check.
- **Remaining work:** Confirm behaviour; observe once on Android
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 7440–7478.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VOICE-13` — iOS Call Start: When the Server Closes the First Socket Before HELLO (`4008 SILENCE`), the App Ends the Call Instead of Reconnecting

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Fixed: a connection lost before the server began the call now begins again instead of being refused. No proof under load on iOS was obtained.
- **Remaining work:** Accept the unit proof and real iPhone calls, or run once under load
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 7479–7524.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VOICE-21` — Live Call Latency: Speech End to QANDEEL's First Audio 2.3 – 4.0 s, and a Call's First Reply About 0.9 s Slower (the First Provider Requests After an Idle Period)

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Measured 2.3 to 4.0 s from end of speech to first sound; the PO accepted the experience but no budget is decided. Later intelligence stages changed the reply path, so the figures need re-measuring.
- **Remaining work:** Re-measure in the integrated test; PO sets the number
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 7961–7981.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-32` — ISR-01 Personal Product Acceptance Deferred to the Final Integrated Real Experience: the E2 Shadow, the `ACTIVE` Switch, A1 / A2 / A3-NH, A2-C5 and A3-I8 — Never Recorded as Passed

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The one personal acceptance on the Product Owner's devices. It has not started and is not passed. Every merged result below stays recorded as it was measured; none becomes a pass here.
- **Remaining work:** Run the integrated personal experience on Android and iPhone on the official architecture (`QAN-BL-INTEL-53` first), with synthetic or authorized data. Record a verdict for each carried item. The unresolved iPhone live-call cases and the unfinished World gate cases accepted for PR #445 as engineering exceptions are mandatory here. This is the acceptance of Personal Understanding & Personality Analysis, and of Replay on the phones (Roadmap §8): that ANDEEL really understands the person, and that it shows in talk, behaviour and the analysis screen, not only in stored facts or a good-looking map. Also judged here: memory of the person and of how their life develops across time and absence (D-11, a core ability), and whether a topic's present detail sheet is enough (condition of log 027). **Suspended (decision of 2026-12-29, §4):** the experience does not start, and no paid evaluation runs for it, before R3 is complete and R4 is re-scoped.
- **Carries:** `QAN-BL-INTEL-05`, `QAN-BL-INTEL-06`, `QAN-BL-INTEL-29`, `QAN-BL-INTEL-33`, `QAN-BL-INTEL-34`, `QAN-BL-INTEL-35`, `QAN-BL-INTEL-36`, `QAN-BL-INTEL-37`, `QAN-BL-INTEL-39`, `QAN-BL-INTEL-40`, `QAN-BL-INTEL-41`, `QAN-BL-IP-02`, `QAN-BL-ACE-02`, `QAN-BL-BRAND-02` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 8871–8904.
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01, paid check; local, not pushed):** To be judged in R4: ANDEEL opened a conversation 3 times in the life where Stage 7 did 12 and 8 times. Luna formed 4 intentions; every earlier full life since 2026-12-26 formed 7 to 14. Nothing was refused by the system. The cause is not known and nothing was tuned. About half of the replies end with a question, as in Stage 7. See `docs/final-roadmap/ANDEEL_R3_WP4B_FINAL_REPORT_AND_CLOSURE_RECOMMENDATION_v1.md`.
- **Also to be judged in R4 (Product Owner decision of 2027-01-01 ([text](final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md)), §5):** room for the person to speak; fewer needless questions and advice; dialect, form of address and preferences; knowledge that changes with circumstances and does not stay current after it ended; selective keeping; understanding that grows without repetition; topic names that grow with their meaning; the person told apart from others; real use of knowledge across conversations and channels. No cognitive work is open on these now.

### `QAN-BL-INTEL-45` — ANDEEL — Intelligent Knowledge Retention & Evolution: Low-Value Information Is Kept as Durable Personal Knowledge (K6 2/12, then 5/12, Now 7/12) — Blocks General Production Activation and Public Release

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Low-value information is still kept: 7 of 12 on the last development measure (NOT MET). The Product Owner decided on 2026-12-29: not closed or deferred automatically, and no new paid rounds to raise a percentage.
- **Remaining work:** Review the real effect in the integrated experience. A material fault is corrected in R3 or R4; otherwise the remaining improvement is proposed for Future Improvements with its evidence.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9371–9400.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-50` — ANDEEL — Proactive Intelligence: Luna Is Not Told Whether She Chose a Day or an Hour, and the Operational Limits Stay Reviewable From Real Experience

- **Owner:** `R4 — Final Integrated Real Experience` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Finding 1 is done (0311); the remaining limits are to be reviewed in the final experience.
- **Remaining work:** Review the limits
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9522–9547.
- **Status:** `DEFERRED — OWNED`
- **Priority for R4 (Product Owner decision of 2027-01-01 ([text](final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md)), §4):** natural initiative is a core part of ANDEEL, not a later improvement. R4 proves that ANDEEL opens a conversation when there is a real and useful reason, with no number, rate or fixed rule. Found in WP4-B: 3 openings in a life where Stage 7 made 12 and 8. A [free review](final-roadmap/ANDEEL_R3_WP4B_INITIATIVE_INSTRUCTION_REVIEW_v1.md) found the words about coming back the same in `v8` and `v10`, so no clear change explains it; several times Luna wrote "ask about it" only in the note that serves when the person writes first. Nothing was tuned.

## 5.R5 — Legal, Consent, Safety & Providers

### `QAN-BL-AI-01` — DeepSeek Real-User Enablement: Data Terms, Disclosure, Consent, Policy, In-App Report, Pseudonymous Identifier and Output Moderation

- **Owner:** `R5 — Legal, Consent, Safety & Providers` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Both brain providers refuse to run in a production process and accept synthetic data only. Disclosure texts are installed but the disclosure screen is not connected and asking is not started. There is no in-app reply report and no privacy policy.
- **Remaining work:** Provider data terms (OpenAI first); connect the disclosure screen; reply report and follow-up; the moderation decision; replace the lock with a reviewed route for real users. Decide whether DeepSeek stays selectable.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3459–3494.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VOICE-02` — Personal Voice Note Gate-Opening Conditions: the Open External Proof Conditions PC-S1 … PC-S7 and PC-D

- **Owner:** `R5 — Legal, Consent, Safety & Providers` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** The provider conditions for voice are formally unproven. Live recognition and speech were used and accepted in RECOVERY-01 Tasks 8–11.
- **Remaining work:** One qualification run with one budget: deletion, no-training and cache settings, batch configuration, speed and Arabic quality, and the four disabled pronunciation entries.
- **Carries:** `QAN-BL-VOICE-05` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 3857–3882.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-BRAND-01` — ANDEEL Brand Migration: Database-Versioned Consent and Disclosure Texts Still Name «قنديل» / QANDEEL (a Brand-Only Re-Version Would Ask Every Person Again)

- **Owner:** `R5 — Legal, Consent, Safety & Providers` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The code is renamed; the hosted cut-over is not done, and the cognitive consent text V1 still says the former name.
- **Remaining work:** Hosted cut-over; new cognitive consent text version
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9165–9193.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LEGAL-03` — Legal Classification of ANDEEL's Voice Services in Egypt (NTRA)

- **Owner:** `R5 — Legal, Consent, Safety & Providers` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Not examined. No exemption and no needed licence is known.
- **Remaining work:** A written legal answer that separates communication between people from speaking with an AI, for personal calls and for voice notes. No licence request and no outside contract without a separate approval.
- **Done when:** The answer is on file with its legal basis, and what it requires is done or owned.
- **Source:** Decision D-07 (2026-12-29). Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LEGAL-01` — Terms, Privacy Policy, Support and Contact, Version, and the Public Repository's Licence

- **Owner:** `R5 — Legal, Consent, Safety & Providers` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** "Support & About" holds sign-out only. The repository is public without a licence.
- **Remaining work:** Approved texts and their place in the app; support and contact; the version. The Product Owner decides the repository's visibility or licence.
- **Done when:** Texts approved, reachable in both languages, and the decision on the repository recorded.
- **Source:** Decision §1; W3-PDG-01; journey D-18; `SettingsSurface.tsx:669`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LEGAL-02` — Age Rule and Launch Countries

- **Owner:** `R5 — Legal, Consent, Safety & Providers` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No age check at sign-up and no decided list of countries.
- **Remaining work:** The rule and the list with outside advice; the check at sign-up and before Matching.
- **Done when:** The rule is enforced on the server, not only shown.
- **Source:** CW2-08; Matching definition. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-SAFE-02` — Six Safety Replies: Language, Independent Review and a Crisis Policy

- **Owner:** `R5 — Legal, Consent, Safety & Providers` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The fixed replies are in Egyptian colloquial, have no recorded independent review and name no help line.
- **Remaining work:** Reviewed words in simplified Modern Standard Arabic and English; a crisis policy by country.
- **Done when:** Approved, installed and tested; the review is on file.
- **Source:** `safety-response-gate.service.ts:9-45`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PRIV-08` — Installed Consent Is a Condition of Opening Production

- **Owner:** `R5 — Legal, Consent, Safety & Providers` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Nothing prevents opening the service with no consent text installed.
- **Remaining work:** A check that refuses to open while any required consent or disclosure text is missing.
- **Done when:** The refusal is proven on the production project.
- **Source:** `0235`; `0257:142-181`; Decision §5. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

## 5.R6 — Production Foundation

### `QAN-BL-PROD-04` — Remote Auth Verification Cost and Capacity (PR01-A01 / A-03 / A-04)

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Every guarded request still makes one remote GET /auth/v1/user with a 5 s timeout and no cache.
- **Remaining work:** Pick O1-O3, implement, measure auth capacity from the chosen region
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1273–1292.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LAUNCH-01` — Trusted Proxy / Edge / Origin Production Proof

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The API side is implemented (proxy modes, preflight, per-instance limits), but no hosting or edge provider is chosen, so none of the 11 real-deployment proofs exists.
- **Remaining work:** Choose hosting and edge, configure, collect the 11 proofs, including direct-origin refusal and the call WebSocket
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1321–1353.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LAUNCH-02` — Retired Login ID / Public ID Digest: Keyed (HMAC) Hardening Under Managed Key Custody (P-7)

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `MEDIUM` · **Release blocker:** yes
- **Present truth:** Retired Login ID/Public ID digests are unkeyed; no managed key exists.
- **Remaining work:** Keyed versioned digest, dual read, rotation law, key custody
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1354–1387.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LAUNCH-03` — Shared ID Sealing Key: Production Custody, Provisioning and Rotation

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `MEDIUM` · **Release blocker:** yes
- **Present truth:** Sealing with versioned keys works in code and fails closed without a key; no production key, custody or rotation runbook.
- **Remaining work:** Generate key in the secret store, write rotation/loss runbook, prove on the host
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1388–1414.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PROD-06` — Data API Unbounded `40001` Retry on PostgREST Before v16 (Core Conversation, Hypothesis, Shared Standing Context, Matching, Shared ID Rotation)

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Fixed in the repository by 0150 (PT409), not on the hosted database, whose last approved check was 0074 with an unverified PostgREST version.
- **Remaining work:** Decide with `QAN-BL-PROD-17` between upgrading the old hosted database (last approved at `0074`) and a fresh production project; then apply every migration through the latest, before the API, in one controlled window, and read the Data API version.
- **Carries:** `QAN-BL-PROD-15`, `QAN-BL-PROD-07` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 1753–1858.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PROD-08` — Introduction Photo Object Store: Hosted Supabase Storage Provisioning and Live Conformance

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The private S3 store adapter is built and proven only against rclone; no hosted bucket, keys or proof. Voice recordings use the same store, so this is not only about introduction photos.
- **Remaining work:** Create the bucket, keys and size limit; run prove-0162 and prove-0185 storage scenarios on the hosted endpoint
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1883–1924.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PROD-12` — Hosted Replay Pool Isolation & Monitoring Proofs

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Still needed, but smaller than written. The video is made on the phone, so there is no video-render or GPU load; the Replay Media Service, mixing worker and watchdog are still required for sound, availability and public upload. Nothing is hosted and the repository has no deployment files.
- **Remaining work:** Host a small CPU service separate from calls; prove isolation, range streaming and alerts
- **Carries:** `QAN-BL-PROD-11`, `QAN-BL-REPLAY-ERASE-01` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 4307–4334.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-16` — Superseded Post-response and Analysis Commands Stay `service_role`-Executable (the `0224` `v1` Surface, `0222`'s `v2` Coordinators Wrapped by `0226`): the Fence Is Advisory for Old Pods and Fixtures

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `MEDIUM` · **Release blocker:** yes
- **Present truth:** Superseded service commands are still executable by the service role; the item says they must not stay so at release.
- **Remaining work:** One forward migration to revoke or drop, and update the verifiers that pin them
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 5797–5826.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PROD-14` — Permanent Voice Messages: the Reply Archive Is Uncompressed WAV (48 KB/s) Kept Without a Time Limit — Storage Cost Not Audited

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Still true: each spoken reply is stored as uncompressed sound (48 KB a second, about 2.9 MB a minute) with no time limit; no cost measured.
- **Remaining work:** Compress (the codec already exists for calls) and set a retention rule
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 7999–8016.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PROD-16` — Production E-mail: Sign-up Code, Recovery and Notices

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Sign-up needs a code by e-mail; live delivery is not proven.
- **Remaining work:** Sender, domain, templates in ANDEEL's name, delivery proof.
- **Done when:** A new person receives the code in real mailboxes.
- **Source:** E2E register; journey A-09 – A-11. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PROD-17` — Production Project, Secrets, Backups With a Tested Restore, and Alerts

- **Owner:** `R6 — Production Foundation` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No hosting provider, region, secret store, backup or alert exists.
- **Remaining work:** A costed comparison for the Product Owner; then the project, its secrets, backups, one real restore, and alerts.
- **Done when:** A restore is performed from a real backup, and an alert reaches a person.
- **Source:** `infra/README.md`; Decision §10 R6. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

## 5.R7 — Data Rights & User Protection

### `QAN-BL-PRIV-01` — Export My Data Omits the Reader's Later Explicit Agreement with a Disagreed Understanding Item

- **Owner:** `R7 — Data Rights & User Protection` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The export omits the later agreement with a disputed understanding, notification preferences and mutes, and whom each memory is about. The live body is `0279` as edited by `0318`.
- **Remaining work:** One export correction covering all three, plus the proactive choice (`0308`).
- **Carries:** `QAN-BL-PRIV-02`, `QAN-BL-PRIV-03` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 2055–2080.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-NOTIF-04` — No Security / Sign-in / Account Event Source for Activity

- **Owner:** `R7 — Data Rights & User Protection` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** The critical SECURITY path exists, but nothing records a sign-in or account security event and nothing publishes one.
- **Remaining work:** Record password/email/new sign-in events, publish critical items, approved copy
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 2180–2198.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-02` — Post-Response Intelligence Ledger Content (`0029` Intent Span, `0033` Candidate Plan): Retention and Reuse After Forget / Do-Not-Rely

- **Owner:** `R7 — Data Rights & User Protection` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** The ledger still holds user-derived text for people served by the legacy chain. For consented people the dispatcher stops before those effects. 0237 purge covers the table on erasure.
- **Remaining work:** Decide retention; prove no old row is reused after a forget, or erase it with the forget
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1937–1991.
- **Status:** `VALIDATION — OPEN`

### `QAN-BL-PRIV-05` — Export My Data Omits the Reader's Shared, Public and Replay World Data

- **Owner:** `R7 — Data Rights & User Protection` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The live export still names shared, public and replay as notYetIncluded. Own unpublished public drafts and voice-recording metadata are already exported.
- **Remaining work:** Ownership rule per World; add Replay (own data, simplest), then Shared, then Public
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 2908–2987.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PROD-09` — No World Opens in Production Without an Automated Account-Deletion Coverage Check

- **Owner:** `R7 — Data Rights & User Protection` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No executable check on the hosted project exists; the coverage read function and the CI census are the only parts built.
- **Remaining work:** Fail-closed pre-opening check script, erasure timing on the hosted project, indexes for account columns if needed
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3326–3373.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-SAFE-01` — Report and Block: Worlds, Introductions, Replies and People

- **Owner:** `R7 — Data Rights & User Protection` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No table, route or screen exists.
- **Remaining work:** Report a person, an experience, a reply and an ANDEEL reply; block; what a blocked action looks like; handling and appeal.
- **Done when:** A report reaches its defined handling, and a block holds in every World and in Introductions.
- **Source:** CW2-08 §7–§14; journey G-16, G-17, H-12, I-13. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PRIV-07` — A Web Page to Request Account Deletion

- **Owner:** `R7 — Data Rights & User Protection` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** None exists; the stores require it.
- **Remaining work:** The page and its verified request, using the one deletion engine.
- **Done when:** A request made on the web deletes the account.
- **Source:** W3-PDG-01 closure. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PRIV-09` — Deleting a Call Deletes Its Recording and Its Transcript Together

- **Owner:** `R7 — Data Rights & User Protection` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No act deletes one call. Deleting a recording removes the sound and keeps the transcript in the conversation; the consent text describes that. Deleting a conversation removes everything formed in it, which is not this.
- **Remaining work:** One act that erases the recording and every word of the call, ANDEEL's included, wherever they are kept (search words, titles, the export, lists to publish from), and treats the Replays that rest on it by the approved deletion rules. What ANDEEL learned stays unless the person asks to forget it, and evidence then says its words were deleted. A separate act for the recording alone, if offered, keeps the transcript and is never shown as deleting the call. Consent words with R5; controls and confirmations with R11. Nothing is merely hidden.
- **Done when:** The words are proved gone from every store and reading, knowledge and forgetting still work, and both phones show it.
- **Source:** [Decision of 2027-01-01](final-roadmap/ANDEEL_R3_WP5_WP6_ACCEPTANCE_REPLAY_CONSENT_AND_INTRODUCTION_PO_DECISION_2027-01-01.md) §8; first decided in R11 on the same day.
- **Status:** `DEFERRED — OWNED`

## 5.R8a — Shared World Completion

### `QAN-BL-ACCT-01` — Account Deletion Across Connected Worlds — Explicit Connected-Worlds Deletion Blocker

- **Owner:** `R8a — Shared World Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Personal, Matching/Introductions and Personal Replay erasure exist; SHARED_STANDARD and PUBLIC are still covered=false, so any account with such rows answers BLOCKED and nothing is erased.
- **Remaining work:** Decide what stays for other members; erasure modules for Shared `STANDARD` (R8a) and Public (delivered inside R8b under this same item); registry coverage; proof on a real database.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 984–1169.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CW-05` — QANDEEL Conversational Output Cannot Be a Shared Semantic-Place Source

- **Owner:** `R8a — Shared World Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** By frozen design a Shared place cannot rest on ANDEEL output; it fails closed. The Product Owner decided the principle (D-04): members' words and positions, ANDEEL's evidence-based understanding, and ANDEEL's suggestions are three separate things. ANDEEL's words never become personal knowledge about a member, a position given to them, or a group decision they did not take. The map is not an archive of what people said: it shows ANDEEL's real understanding of the group, its topics, positions, relations and developments.
- **Remaining work:** Decide how this is shown, with the Product Owner in the R8a contract; then build it in R8a. Closing this item in a way that narrows ANDEEL's understanding or drops this ability is not allowed.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1584–1611.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CW-07` — Shared World Temporal Navigation

- **Owner:** `R8a — Shared World Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The Shared World has no timeline. It is part of the first release (D-03) and is not deferred because of its size.
- **Remaining work:** Decide the time rules for members who joined at different moments, then build it.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1632–1649.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-AI-08` — QANDEEL's Earlier Shared Replies Reach the Model Without the Person They Answered

- **Owner:** `R8a — Shared World Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Still true: the material read returns no reply-to link, so Luna sees her own earlier Shared reply without who it answered. The rendering that would show it exists but is experimental and unused; no code sets answersTurn.
- **Remaining work:** Expose the reply link in a new read version and render it, with PO approval of the model-visible copy; or accept on evidence
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3684–3715.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-NAV-03` — Shared / Public World Replay Surface

- **Owner:** `R8a — Shared World Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Replay serves the Personal World only (`0208:124-150`). The Shared World product definition calls Replay "a basic ability available inside the Shared World" (§21), and no decision removed it.
- **Binding rule ([amendment](canonical-authority/connected-worlds-v2/architecture/ANDEEL_SHARED_REPLAY_UNIFIED_CONSENT_AND_INTRODUCTION_EXCLUSION_CONTROLLED_AMENDMENT_v1.0.md) §1, 2027-01-01):** one informed consent from each other person concerned, before the Replay is available to its maker, for every declared use; never asked again inside its scope. Its §5 lists what the R8a contract still brings to the Product Owner.
- **Remaining work:** That consent and its request, the subject authority (carried from PRIV-06), then Shared Replay on the existing engine, COSMOS and timeline, without rebuilding them; the approver sets of `0104`–`0107` changed forward. ANDEEL's own knowledge of the app is updated when it opens. Replay of one's own Public experience is `QAN-BL-NAV-06`.
- **Carries:** `QAN-BL-PRIV-06` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 4173–4193.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-SHARED-02` — Shared World: Proven Social Understanding and Useful Participation

- **Owner:** `R8a — Shared World Completion` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No item owned this proof: `QAN-BL-SHARED-01` covers privacy and attribution only. The earlier acceptance of the social understanding was a known-risk decision on a former model and no longer stands. The present model has not been measured in a Shared World.
- **Remaining work:** Criteria and scenarios written into the R8a contract before any run: positions, viewpoints and relations between members; helping them understand each other and discuss a problem; taking no side, imposing no decision; staying silent when that is better; disagreement, missing knowledge and pressure to reveal something private. Synthetic or authorized people, on both phones.
- **Done when:** The five levels of evidence in Roadmap §8 are met and the Product Owner has accepted the capability in a record.
- **Source:** Decision of 2026-12-29, five core capabilities §2.02. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`
- **Binding directive (Product Owner decision of 2027-01-01 ([text](final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md)), §8):** R8a proves that this World uses ANDEEL's newest intelligence and the shared COSMOS engine ([Roadmap §4.1](../QANDEEL_PRODUCT_ROADMAP.md)): social understanding, people and their views told apart, relevant shared knowledge found again, shared understanding that grows and shows on the map, and the gains in map size, camera, movement and speed.

### `QAN-BL-SHARED-01` — Shared World Privacy and Attribution Qualification on the Selected Model

- **Owner:** `R8a — Shared World Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The protection runs, but every figure on record comes from an earlier model (for example 36 of 90 texts leaked). Those figures are history: neither a present measurement nor proof of readiness.
- **Remaining work:** After `QAN-BL-INTEL-44`: one joined measurement of permissions, unauthorised disclosure (plain and hinted, by dialect), attribution, withdrawal without a replacement, correction and forgetting, retrieval of relevant shared knowledge, over-blocking, and the never-run end-to-end proof with the actual reply. Confirm that an ended World still opens its history and that its approved knowledge stays reachable (condition of log 028); if not, the read-only map returns to R8a.
- **Done when:** The agreed criteria are met, or the Product Owner decides on the exact figures.
- **Source:** Decision §3.4; log 002, 010 (core), 011, 012, 013, 014, 015 (core), 016. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CW-09` — Shared Voice Notes

- **Owner:** `R8a — Shared World Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Shared Worlds are text only. Personal voice notes, calls and original audio are built.
- **Remaining work:** The Shared voice note with its consent, playback, deletion and place in the conversation, on the existing voice foundation.
- **Carries:** `QAN-BL-VOICE-01` (§6.1)
- **Done when:** Two people exchange voice notes in a Shared World on both phones; deletion and permission hold.
- **Source:** Journey G-06; S8B-07 record (CP3 not started); Decision §1. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CW-10` — A World's Own Mark, and Other Worlds Visible Without Revealing Them

- **Owner:** `R8a — Shared World Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Settings hold name, description and topic only. No code was found for the second.
- **Remaining work:** Both behaviours in the present visual language, with the unanimous-approval rule for the mark.
- **Done when:** Both are visible, and neither reveals another World's identity or size.
- **Source:** Shared World definition («العلامة أو الشكل المميز»; «يمكن رؤية أن هناك عوالم أخرى، دون رؤية حقيقتها»). Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-ACCT-04` — Account Photo

- **Owner:** `R8a — Shared World Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The name is built; the optional private photo is not.
- **Remaining work:** Add, change and remove; shown to accepted members only; never public by itself; in export and deletion.
- **Done when:** Works on both phones with the private media store.
- **Source:** P1 §2.5; `E2E-D-03`; `SettingsSurface.tsx:26`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

## 5.R8b — Public World & Replay Publishing Completion

### `QAN-BL-CW-04` — Public Lightweight Reactions Runtime (PG-07)

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Direction approved by the Product Owner on 2026-10-08; nothing is built. The vocabulary, counts and any ranking effect were left open.
- **Remaining work:** The Product Owner decides the vocabulary and display at the opening of R8b; then the runtime and the interface.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1555–1583.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PUB-REV-01` — Published Topic Revisions and Version-Continuous Public Discussion (PRE-LAUNCH BLOCKER)

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** A published topic still cannot be edited: publication state is immutable and no successor-version path was found.
- **Remaining work:** Controlled change of the publication core, version history, discussion continuity, re-anchored verifiers
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3820–3856.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-REPLAY-S9-01` — Stage 9 Must Complete Public Publishing and CW2-08 for Every Source, Integrate Replay Without Rebuilding It, and Close Only With No Replay Regression

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Public publication answers "not evaluated" for every source. The Public safety, moderation, entitlement and chosen-cluster parts do not exist. Replay's own side is ready.
- **Remaining work:** Obligations A-1 to A-12 of the archived entry and of Roadmap §6, including the caller for publishing, the resource limits, second-account viewing, withdrawal, deletion of published material, and the Replay no-regression gate.
- **Carries:** `QAN-BL-REPLAY-PUB-01`, `QAN-BL-REPLAY-LIM-01`, `QAN-BL-ACCT-03` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 5289–5376.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PUB-ERASE-01` — A Real Public World Publication Resting on a Deleted Conversation (a Published Replay's Public Experience) Is Held, Not Erased: the Product Behaviour Is Undecided (ISR-01 B-5) — Mandatory Before the Public World Launches

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** A real publication resting on a deleted conversation is held, not erased. Unreachable today because publishing is closed.
- **Remaining work:** Decide whether a publication goes with its conversation; implement it in the one erasure engine; give the owner a working way to remove a published topic completely (Public definition §21; a database function exists without a caller).
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 8121–8169.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-BRAND-04` — ANDEEL Brand Migration: the Public World Is Invoked Only by `@qandeel` (the Database Rule of `0147`); No `@andeel

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Public World recognises only the former mention token; the new one is absent.
- **Remaining work:** One migration plus the compose hint
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9220–9237.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PUB-EXP-01` — Public World: The Whole Experience Proven, With ANDEEL's Understanding of the Content

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No item owned this proof: the open items cover single functions, safety and publishing. No proof with real accounts on real phones exists.
- **Remaining work:** Criteria and scenarios written into the R8b contract before any run: share an experience, find others' experiences, discuss, with ANDEEL taking part and understanding the content; managing and withdrawing it; Replay publishing. Include weak, contradictory and off-topic content, and privacy attempts. Several accounts, on both phones.
- **Done when:** The five levels of evidence in Roadmap §8 are met and the Product Owner has accepted the capability in a record.
- **Source:** Decision of 2026-12-29, five core capabilities §2.03. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`
- **Binding directive (Product Owner decision of 2027-01-01 ([text](final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md)), §8):** R8b proves that this World uses ANDEEL's newest intelligence and the shared COSMOS engine ([Roadmap §4.1](../QANDEEL_PRODUCT_ROADMAP.md)): ideas, experiences and discussions understood; meaning between topics; topics that grow; search and discovery by meaning; the map showing it; gradual loading and a growing World, **with the limit of 400 topics in one region resolved**; popularity and views never the basis of the order of knowledge.

### `QAN-BL-PUB-LENS-01` — Public World Lenses: Now, New, Rising, Most Discussed, Most Viewed

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Nothing is built.
- **Remaining work:** A stated, non-manipulable rule for each lens; the interface.
- **Done when:** Each lens orders real publications by its stated rule.
- **Source:** Public World definition; S5-03B record ("exploration-lens ranking is NOT built"). Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PUB-VOICE-01` — Voice in the Public World: Voice Replies, and Publishing Real Voice or Part of a Call

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** Text only. Replying for eligible (Premium) members has no entitlement check yet.
- **Remaining work:** Voice reply, publishing a voice passage with the consent of everyone heard, the entitlement check with `QAN-BL-ECON-01`, and whether ANDEEL suggests a moment worth publishing.
- **Done when:** Both work end to end with withdrawal and deletion.
- **Source:** Public World definition ("voice reply is a basic ability"; "a chosen part of a call"). Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-NAV-06` — Replay of One's Own Public Experience

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Not built.
- **Remaining work:** The owner makes a Replay from their own published material, on the existing engine.
- **Done when:** Only the owner can make it; it follows withdrawal and deletion.
- **Source:** Public World definition §17–§18; split from `QAN-BL-NAV-03`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-NOTIF-06` — Notice of Something Worth Seeing in the Public World

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The preference and the decision exist; nothing produces the event.
- **Remaining work:** The producer, within the person's choice and ceilings.
- **Done when:** A real notice arrives, and none arrives when it is off.
- **Source:** Journey H-11; `activity-decision.ts:59,214`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PUB-LANG-01` — The Topic's Language in the Public World

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The earlier model wrote English names in 15 of 15 cases. The selected model was checked for schema only.
- **Remaining work:** A small check in Arabic, dialect and English; correct if it fails.
- **Done when:** Topic names follow the main language of the text.
- **Source:** Log 017; `brain-public-semantic-interpreter.ts:49`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-REPLAY-SEL-02` — A Safe Share Copy and Video of Selected Parts of a Replay

- **Owner:** `R8b — Public World & Replay Publishing Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Parts can be chosen and watched privately. Sharing them or making a video of them is refused by the server (`0342`), because the map and the conclusions are read from the whole conversation. This is a temporary protection, not a finished function.
- **Remaining work:** The share copy and its video, closed on the chosen parts in everything [the amendment](canonical-authority/connected-worlds-v2/architecture/ANDEEL_SHARED_REPLAY_UNIFIED_CONSENT_AND_INTRODUCTION_EXCLUSION_CONTROLLED_AMENDMENT_v1.0.md) §3 lists. A reply of ANDEEL not proved safe is left out whole; a copy not proved safe is refused. With R8a for Shared material. When it opens, ANDEEL's own knowledge of the app stops saying it is not possible.
- **Done when:** A proof per channel that nothing left out can be found in the finished file, on both phones, with the private Replay unchanged. Never moved after launch.
- **Source:** [Decision of 2027-01-01](final-roadmap/ANDEEL_R3_WP5_WP6_ACCEPTANCE_REPLAY_CONSENT_AND_INTRODUCTION_PO_DECISION_2027-01-01.md) §7; contract R3 V2 §5.3; split from `QAN-BL-REPLAY-SEL-01`.
- **Status:** `DEFERRED — OWNED`

## 5.R8c — Matching & Introductions Completion

### `QAN-BL-REPLAY-INTRO-01` — No Replay of an Introduction, During It or After It

- **Owner:** `R8c — Matching & Introductions Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Built in `S6-02` (`0155`) and kept by every later change: material of an Introduction is refused as a source of a Replay, before and after both accept. Permanent, no longer waiting for a contract.
- **Remaining work:** Keep it; rebuild nothing. Prove it again after the move to a Shared World in every way in: sources, readings, video, download, publishing, and direct requests to the server. No Replay control in an Introduction.
- **Done when:** Those refusals are proved on the final build, and new material of the resulting Shared World follows the one consent of `QAN-BL-NAV-03`.
- **Source:** [Decision of 2027-01-01](final-roadmap/ANDEEL_R3_WP5_WP6_ACCEPTANCE_REPLAY_CONSENT_AND_INTRODUCTION_PO_DECISION_2027-01-01.md) §6; [the amendment](canonical-authority/connected-worlds-v2/architecture/ANDEEL_SHARED_REPLAY_UNIFIED_CONSENT_AND_INTRODUCTION_EXCLUSION_CONTROLLED_AMENDMENT_v1.0.md) §2; `GATE-35`.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-MATCH-03` — Safe Compatibility Conclusion Production Capability, AI Cost Attribution and Evaluation

- **Owner:** `R8c — Matching & Introductions Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No producer of a compatibility conclusion exists: the readiness function always answers UNAVAILABLE, and there is no matching cost family or evaluation suite.
- **Remaining work:** Contract, model producer behind the router, cost family, synthetic evaluation, then a migration replacing the readiness answer
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 2674–2788.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-MATCH-04` — Understanding Readiness Before Real Matching

- **Owner:** `R8c — Matching & Introductions Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The unified understanding path now acquires, corrects and retrieves knowledge naturally, but no adequacy condition for eligibility exists and formal intelligence acceptance is NOT MET.
- **Remaining work:** Define and implement the adequacy condition; real-model verification on synthetic cases
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 2988–3047.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LAUNCH-05` — Introduction Photos on iOS: Device Cache Proof and Store Review of the Purpose Strings

- **Owner:** `R8c — Matching & Introductions Completion` · **Class:** 3 — Production & launch readiness · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The iOS photo-cache proof, the store review of the purpose strings, and the export's photo-folder save on physical phones are not done.
- **Remaining work:** One device session for all of them.
- **Carries:** `QAN-BL-LAUNCH-06` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 3150–3181.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-PROD-10` — A Photo Object Lost From the Private Store Blocks Its Owner's Export Bundle

- **Owner:** `R8c — Matching & Introductions Completion` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Latent: export answers 503 when a stored photo object is missing. No photo can exist while the introduction gates are closed.
- **Remaining work:** Detect, alert and retire the lost key
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3374–3404.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-MATCH-09` — Matching: Proven Quality of Fit, Reasons and Restraint

- **Owner:** `R8c — Matching & Introductions Completion` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No item owned the product proof: `QAN-BL-MATCH-03` builds the compatibility conclusion and `QAN-BL-MATCH-04` its readiness condition. Neither exists yet, so no matching quality has ever been measured.
- **Remaining work:** Criteria and scenarios written into the R8c contract before any run: tell fit from no fit reliably on people whose answer is agreed beforehand; reasons that are understandable and rest on knowledge; hold back when knowledge is insufficient; hard and conflicting cases; readiness, mutual consent and privacy; the whole introduction with ANDEEL's part in it (`QAN-BL-MATCH-08`). A working journey alone does not pass. No promise that a relationship succeeds.
- **Done when:** The five levels of evidence in Roadmap §8 are met and the Product Owner has accepted the capability in a record.
- **Source:** Decision of 2026-12-29, five core capabilities §2.04. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`
- **Binding directive (Product Owner decision of 2027-01-01 ([text](final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md)), §8):** R8c proves that fit is judged with ANDEEL's newest understanding of people, their goals and how their circumstances change, within what they allowed to be used; with reasons, and with no judgement when knowledge is not enough. Matching stays a service inside the Personal World and uses the shared COSMOS engine in the introduction's shared World.

### `QAN-BL-MATCH-08` — ANDEEL's Role in the Introduction, and the Step to a Shared World

- **Owner:** `R8c — Matching & Introductions Completion` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The introduction holds human messages only, and nothing proposes the move to a Shared World.
- **Remaining work:** ANDEEL welcomes, explains why each was suggested, offers questions and topics, and steps back; the producer of the transition; all inside each person's privacy.
- **Done when:** Two people go from match to Shared World with ANDEEL's help, and nothing private is revealed.
- **Source:** Matching definition §21 («كسر الجليد»…); S6-05 record ("human text only"); S6-06 record §236, §389. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

## 5.R9a — AI Economy & Cost Audit

### `QAN-BL-ECON-02` — Cost Audit on the Present Architecture, With Reviewed Provider Rates

- **Owner:** `R9a — AI Economy & Cost Audit` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No reviewed rates for the providers in use are registered in the cost ledger.
- **Remaining work:** Rates; the measured cost of text, voice, calls, knowledge, Replay and hosting for light, normal and heavy use; cache reuse. **Mandatory in R3 WP4-B, before launch ([decision](final-roadmap/ANDEEL_R3_WP3_COPY_APPROVAL_AND_OUTSTANDING_DECISIONS_PO_DECISION_2026-12-31.md) §2; measured growth and a proposed correction in the [WP4-B proposal](final-roadmap/ANDEEL_R3_WP4B_CONTRACT_PROPOSAL_v1.md) §3, [approved with amendments](final-roadmap/ANDEEL_R3_WP3_MERGE_WP2_INTEGRATION_AND_WP4B_AUTHORIZATION_PO_DECISION_2026-12-31.md) §4, being built locally since 2027-01-01):** after each exchange the background reading sends the whole conversation again (migration `0066`), so the cost of a long conversation grows roughly with the square of its length. WP4-B measures and corrects it with no limit on length, no summary that loses meaning or evidence and no second knowledge store, and compares quality, cost and speed before and after. The full audit stays in R9a. It includes what reminders add to the reading of a forgetting: those that arrived are read too, for up to 90 days ([decision](final-roadmap/ANDEEL_R3_WP5_WP6_FINAL_ACCEPTANCE_AND_COMBINED_PR_PO_DECISION_2027-01-01.md) §4).
- **Carries:** `QAN-BL-INTEL-23` (§6.1)
- **Done when:** A month of each use has a measured cost.
- **Source:** Decision §10 R9a. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`
- **Progress (R3 WP4-B, 2027-01-01; local, not pushed):** corrected and measured free. The analysis request no longer grows with the conversation (at 1,000 exchanges 221,951 to 14,737 tokens; the largest seen 16,429), the database read at 1,000 went from 7.5 to 1.5 seconds, and the reply's input at 200 exchanges costs about a sixth. The database time still grows (2.9 seconds at 1,650). What the real model does with it is in the paid check. Results: `docs/final-roadmap/ANDEEL_R3_WP4B_FREE_RESULTS_AND_PAID_CHECK_RECOMMENDATION_v1.md`.
- **Progress (R3 WP4-B, 2027-01-01, paid check; local, not pushed):** Real cost of text: USD 0.00205 a message in the life (0.00212 and 0.00214 in Stage 7, 0.0080 before it) and 0.0018 in the long conversation; 58% of the input reused. The extra look-back was never used in 168 messages. Database time was not measured apart; its growth is an obligation of R10. See `docs/final-roadmap/ANDEEL_R3_WP4B_FINAL_REPORT_AND_CLOSURE_RECOMMENDATION_v1.md`.

## 5.R9b — Plans, Credits & Payment

### `QAN-BL-INTEL-08` — Live-Call Analysis Admission Rations Funded Use by an Independent Per-User Calendar-Day Budget (`0191` `daily_attempt_budget` = 2000, UTC day, PARKED `DAILY_BUDGET_EXHAUSTED`) — Product Owner Rejection of Artificial Daily Rationing (Issue #421)

- **Owner:** `R9b — Plans, Credits & Payment` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Live-call analysis still carries a 2,000-a-day budget per user that parks work, which the PO rejected.
- **Remaining work:** Replace the independent daily count with the approved single balance and a separate abuse guard; the measured cost comes from `QAN-BL-ECON-02`.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 5421–5487.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-ECON-01` — Plans, Credits, Purchase, Use, Running Out and Restore

- **Owner:** `R9b — Plans, Credits & Payment` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Only an internal cost ledger exists.
- **Remaining work:** One monthly balance including Replay, reserve then settle, no charge for a failed job, store purchases, restore and refund. Prices follow the cost audit.
- **Done when:** Buying, using, running out, refunding and restoring agree with the ledger on both stores.
- **Source:** Decision §1 and §10 R9b; journey F-01 – F-06; the Credits decisions in Project Map §5. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

## 5.R10 — Capacity, Performance & Reliability

### `QAN-BL-PROD-05` — List / Fan-out Corrections and Unmeasured Payload / Semantic-Phase Sizes (PR01-D/M)

- **Owner:** `R10 — Capacity, Performance & Reliability` · **Class:** 3 — Production & launch readiness · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** List/fan-out optimisations and unmeasured payload sizes. No closing change was found; the individual hot spots were not re-measured, and part belongs to the LEGACY semantic chain.
- **Remaining work:** Re-census against the unified path, drop LEGACY-only parts, measure export size and history payload, fix what remains
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1293–1320.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-VOICE-07` — Live Call Launch Capacity Residue: an Instance Crash Loses an Uncommitted Utterance's Transcript; Cross-User First Audio Contention (#34 under SHIPPED) and the ≤ 2 s Live Focus P95 Target

- **Owner:** `R10 — Capacity, Performance & Reliability` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** A server crash can lose words not yet committed: the audio stays and nothing rebuilds the turn. This is a functional blocker by the GCR-01-A decision. The capacity half is `QAN-BL-CAP-01`.
- **Remaining work:** Rebuild the turn from the kept audio, and prove it by stopping a server during a call.
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 3977–4008.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-51` — ANDEEL — A Very Large Vault: the Reply's Read Nears Its Time Limit at 15,000 Items, and a Reflection Finds Four of Six Long Stories and Is Sent the Name of Every Open Part of the Person's Life

- **Owner:** `R10 — Capacity, Performance & Reliability` · **Class:** 4 — Required verification & acceptance · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** A person with more than about 5,000 knowledge items is not proven; the reply's read neared its limit at 15,000.
- **Remaining work:** One scale measurement of reading, supply and fenced writes, with any index correction. Part of **Knowledge World Scalability, Navigation & Live Understanding** (Roadmap §5).
- **Carries:** `QAN-BL-INTEL-20`, `QAN-BL-INTEL-21`, `QAN-BL-INTEL-43` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 9548–9568.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CAP-01` — Growth and Capacity Readiness (GCR-01): Proven Users and Simultaneous Calls

- **Owner:** `R10 — Capacity, Performance & Reliability` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The binding target is 1,000 people, including 1,000 simultaneous calls. The speech provider allowed about 12 replies a minute, enough for one call. On 2026-12-30 one real call met two refusals (429) and two of its six replies ended with the recovery line; the server also counted a reply's paused time as played, which shortened its wait (corrected locally in R3 WP1, 2026-12-30; the provider's capacity itself is unchanged). The sizing figures predate the present architecture. In the second real call (2026-12-30) the provider refused two requests again, and two replies ended with the recovery line. An internal defect had part in both: the server, slowed by those refusals, gave a reply's last segment up without ever asking for it. Corrected locally: it asks once before giving up; not yet tried in a real call ([closure](final-roadmap/ANDEEL_R3_WP1_CONDITIONAL_CLOSURE_v1.md)).
- **Remaining work:** First a costed capacity mechanism and operating limits for the Product Owner. Then provider capacity, measured load per person, isolation read from the database, and a proof that grows in steps. With several servers, a stopped reply must also be aborted at the provider by the server that holds the request (R3 WP3; today the others only end it in the database). The reminder schedule with many due at one round hour and several servers (R3 WP5 record §5.2). **The limit of 100 parts in one Replay** is temporary ([decision](final-roadmap/ANDEEL_R3_WP5_WP6_PROTECTION_LIMITS_AND_INTEGRATION_PO_DECISION_2027-01-01.md) §2): measure 1,000 parts and realistic sizes for request size, memory, the time to open, moving and playing, and the soundness of sound, map and video; then set the limit from the results, without needless restriction of what a person may choose. The limit of 200 waiting reminders is approved and looked at again only if use asks for it. Also measured here: the kept records of reminders that arrived, and the larger reading at a forgetting ([decision](final-roadmap/ANDEEL_R3_WP5_WP6_FINAL_ACCEPTANCE_AND_COMBINED_PR_PO_DECISION_2027-01-01.md) §4).
- **Carries:** `QAN-BL-VOICE-10`, `QAN-BL-PROD-13`, `QAN-BL-CI-07` (§6.1)
- **Done when:** The approved number is demonstrated, not estimated, within the GCR-01-A speed limits.
- **Source:** GCR-01 and GCR-01-A (Project Map §5); Decision §10 R10. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

## 5.R11 — Brand, Complete Product Experience & Store Readiness

### `QAN-BL-SEC-01` — Mobile Credential Backup & Hardware Security Hardening

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 2 — Mandatory safety, privacy & reliability · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** The Android auth database is still in Auto Backup scope: only voice drafts and the recording folder are excluded, and allowBackup is not set. iOS excludes only voice drafts and export files; no hardware proof.
- **Remaining work:** Choose allowBackup=false or an exact auth-db exclusion; matching iOS policy; check the generated native config; iPhone hardware check
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 525–550.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LANTERN-01` — Lantern Gateway Identity Moment v1 — Creative / Motion / Interaction Realization

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 1 — Mandatory functional completion · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Nothing is designed or built; code only leaves a place for it.
- **Remaining work:** Creative exploration, PO visual choice, motion, reduced motion, implementation, proof on both platforms
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 1170–1200.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-NOTIF-05` — Native Push Physical-Device Exit Gates (PD-01 … PD-09)

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Push transports exist and answer NOT_CONFIGURED without FCM/APNs credentials; no real-device delivery is proven.
- **Remaining work:** Provision Firebase and APNs; run PD-01 to PD-08 and the non-assistive part of PD-09 on real phones against the production API
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 2253–2285.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-LAUNCH-07` — A Distributed iOS Build Must Carry the Third-Party Notices of the Call's Echo Canceller (BSD-3-Clause webrtc-audio-processing, Apache-2.0 abseil-cpp)

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 3 — Production & launch readiness · **Severity:** `MEDIUM` · **Release blocker:** yes
- **Present truth:** No notices or licences screen exists in the app. The same duty very likely covers more than the entry names: bundled libopus (iOS), Concentus (Android) and the Estedad fonts.
- **Remaining work:** Inventory third-party components; one licences screen in Settings on both platforms; copy gate
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 7982–7998.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-BRAND-03` — ANDEEL Visual Brand Identity: Logo, Icon, Launch Art and Wordmarks Still Carry the Former Identity

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The app still ships the former brand assets.
- **Remaining work:** Replace icon, splash and in-app marks; check both platforms
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 9208–9219.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-DESIGN-01` — Final UI/UX and Visual Design Review of the Whole App

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** Not started, and not to start yet. The present look was approved piece by piece while functions were still changing; no review of the whole app exists.
- **Added by R3 WP5 (2027-01-01):** final designs owed for the list of waiting reminders with its confirmation and failures, a line under a reply that shows what was done, editing a reminder with a date and time control (or the decision to keep it by conversation), and asking for notification permission at the first reminder ([record](final-roadmap/ANDEEL_R3_WP5_REMINDERS_RECORD_v1.md) §4).
- **Added by R3 WP6 (2027-01-01; [record](final-roadmap/ANDEEL_R3_WP6_REPLAY_RECORD_v1.md) §4, [decision](final-roadmap/ANDEEL_R3_WP5_WP6_ACCEPTANCE_REPLAY_CONSENT_AND_INTRODUCTION_PO_DECISION_2027-01-01.md) §9):** final designs owed, function kept: the way from a topic to Replay; the cut's mark on the timeline (design, then build); overlapping speech on the timeline; reaching saved Replays (kept by the server, no screen: design, then build); the one consent for a Shared Replay, with its request, yes, no and states; deleting a call and its confirmation. **Temporary:** words for why a part has no video yet (`QAN-BL-REPLAY-SEL-02`). **Permanent:** no Replay control in an Introduction.
- **Remaining work:** After every function is stable and before R12: colours and visual identity; buttons and icons, their size and place; layout of each screen and moving between screens; type, motion and transitions; one ANDEEL Design System; professional visual alternatives prepared with AI. Reviewed with the Product Owner screen by screen, and each design approved before it is built.
- **Done when:** The Product Owner has approved every screen, the approved designs are built and checked on Android and iOS, and nothing approved has regressed in function, speed, ease of use or Replay.
- **Source:** Decision of 2026-12-29, final design review. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-OPS-01` — Forced Update, Maintenance Message and Remote Closing, Including Public Viewing

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** no
- **Present truth:** No version check, maintenance state, service-unavailable message or setting that closes Public viewing. Approved for the first release (D-06).
- **Remaining work:** The controls with approved words, coordinated with the production infrastructure (R6).
- **Done when:** Each is exercised on a signed build.
- **Source:** APP-OPS-01; journey A-04, A-05; `0091:173`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-OPS-02` — Crash Reports From Phones Without Private Content

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 3 — Production & launch readiness · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** None.
- **Remaining work:** A report with no message, audio, memory or name in it.
- **Done when:** A forced crash arrives and contains no private content.
- **Source:** APP-OPS-01 private-content boundary. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-STORE-01` — Signed Builds, Store Accounts, Listings, Privacy Answers and Web Links

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 3 — Production & launch readiness · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** No signing, store build, listing or web link.
- **Remaining work:** Both stores' test channels with a signed build; listings; privacy manifest and answers; web links.
- **Done when:** A signed build is installed from each store channel and updated once.
- **Source:** Journey K-16, K-08; `mobile-ci.yml:311`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-A11Y-02` — System Accessibility Settings: Bold Text and Reduce Transparency

- **Owner:** `R11 — Brand, Complete Product Experience & Store Readiness` · **Class:** 1 — Mandatory functional completion · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Contrast and reduced motion are read; these two are not.
- **Remaining work:** Honour both. TalkBack and VoiceOver testing stays ended by the Product Owner's decision of 2026-11-08.
- **Done when:** Both settings change the app on real phones.
- **Source:** W3-PDG-01 §165-189; `E2E-D-12`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

## 5.R12 — Final Integrated Product Acceptance & Launch

### `QAN-BL-ACT-01` — Every Approved Function Is Activated and Qualified, Not Only Merged

- **Owner:** `R12 — Final Integrated Product Acceptance & Launch` · **Class:** 4 — Required verification & acceptance · **Severity:** `HIGH` · **Release blocker:** yes
- **Present truth:** 45 of the 154 journey rows are built but closed by a gate: voice, Replay, Shared, Public and Introductions.
- **Remaining work:** Open each gate by a recorded decision when its own conditions hold, on the production project; no gate opens by itself. Meaning-based recall (`READING_EMBEDDINGS`) stays refused in production until its relevance rule is re-evaluated (archived `CTX-01`, limb b). Remove the temporary `QANDEEL_*` environment fallback before release (identity decision D-6).
- **Done when:** Every approved journey is used by an entitled person on the release build, and the five core capabilities, each already accepted in its own step (Roadmap §8), are proven together.
- **Source:** Decision §1; five core capabilities §4. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

## 5.E1 — Controlled Engineering Cleanup

After R11 and before R12 ([decision of 2026-12-30](final-roadmap/ANDEEL_R3_DIRECTION_AND_E1_POSTPONEMENT_PO_DECISION_2026-12-30.md)). "Parallel" below is the name of class 5, not the timing.

### `QAN-BL-CI-18` — The Expo Dependency Check Has Failed for Over Twelve Weeks

- **Owner:** `E1 — Controlled Engineering Cleanup` · **Class:** 5 — Parallel engineering improvement · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** An advisory that always fails informs nobody. **R2 WP4 (local, 2026-12-29):** the check fails only on a new difference; 12 are accepted until 2027-03-01 ([R2 WP3 and WP4 record](final-roadmap/ANDEEL_R2_WP3_WP4_RECORD_AND_WP5_PROPOSAL_v1.md)). Closes on the first green weekly run on `main`.
- **Remaining work:** Reconcile the versions or state the accepted difference.
- **Done when:** The check is green, or fails only on a new difference.
- **Source:** CI history (run 52321675337). Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CI-20` — The `0196` Verifier Failed Once on a File Readable Until the End of Its Source, and Passed on the Same Commit

- **Owner:** `E1 — Controlled Engineering Cleanup` · **Class:** 5 — Parallel engineering improvement · **Severity:** `LOW` · **Release blocker:** no
- **Present truth:** API CI run 53074055618 on `4e556be6` failed at one of 33 scenarios, V31r5 / V12 / V14 ("every successful read happened before E"); the one rerun on the same commit passed. **Cause not established.** A possible one: `server_read_transient_media_v1` checks the clock and then reports a later reading of it, so an allowed read can carry a time after E. The log kept neither time.
- **Remaining work:** Keep both times in the message, establish the cause, then correct the verifier or the function. If a read was really allowed after E, it is a privacy defect and its severity rises.
- **Done when:** The cause is established and what it asks for is corrected.
- **Source:** Product Owner decision of 2027-01-01 §2 ([text](final-roadmap/ANDEEL_R3_WP2_FINAL_MERGE_AND_WP4B_EXECUTION_PO_DECISION_2027-01-01.md)). Admitted by R3 WP4-B.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-CI-10` — Interrupted `forward-safety-contract` Mirrors in `%TEMP%` Hold Junctions to the Shared `node_modules`; Removing Them Naively Can Delete the Shared Tree

- **Owner:** `E1 — Controlled Engineering Cleanup` · **Class:** 5 — Parallel engineering improvement · **Severity:** `LOW` · **Release blocker:** no
- **Present truth:** Not changed by R2. An interrupted run leaves its copy of the repository on the computer, with links to the shared libraries. Its carrier `QAN-BL-CI-02` is closed, so it stands on its own.
- **Remaining work:** On interruption, remove the links first and then the copy; one safe clean-up of the copies already left. Until then, never delete such a folder in a way that follows links.
- **Done when:** An interrupted run leaves nothing, and the old copies are gone with the shared libraries intact. **Archive:** lines 5930–5947.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-MOB-03` — Conversation History Order on an Equal Timestamp: Two Exchanges Whose User Turns Share One `createdAt` Are Ordered by Their Random Id, Not by Write Order

- **Owner:** `E1 — Controlled Engineering Cleanup` · **Class:** 5 — Parallel engineering improvement · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Still true: ties on createdAt are broken by a random id on the phone and in paging. Rare; nothing lost.
- **Remaining work:** Add a stable write order to the read and use it on both sides
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 4194–4216.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-24` — ISR-01 Provider Refusal Classification Residue (`0260`): the LEGACY Semantic Chain Records a Consent Refusal as `PROVIDER_REJECTED`, and Live Attention Backs Off on It as `PROVIDER_FAILED

- **Owner:** `E1 — Controlled Engineering Cleanup` · **Class:** 5 — Parallel engineering improvement · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** The legacy half is superseded; the live-attention half still applies because live attention runs under the unified path.
- **Remaining work:** Narrow to live attention and fix or accept
- **Done when:** the exit condition of the archived entry is met. **Archive:** lines 8274–8297.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-INTEL-30` — ISR-01 Future Engineering Review of the Semantic Path (Verification Cost, Source-Text Contract Censuses, Retired-Chain Removal) — Non-Blocking

- **Owner:** `E1 — Controlled Engineering Cleanup` · **Class:** 5 — Parallel engineering improvement · **Severity:** `MEDIUM` · **Release blocker:** no
- **Present truth:** Retired chains are still in the build. They serve only a person for whom no consent text is installed.
- **Remaining work:** Staged removal of the older semantic chain, the question chain and the legacy hypothesis writers, after `QAN-BL-INTEL-53` proves nobody is served by them.
- **Carries:** `QAN-BL-QIR-01`, `QAN-BL-INTEL-03`, `QAN-BL-INTEL-15` (§6.1)
- **Done when:** the exit condition of the archived entry is met, and that of each carried item. **Archive:** lines 8688–8726.
- **Status:** `DEFERRED — OWNED`

### `QAN-BL-ENG-01` — The Previous Map Renderer Is Still in the Code

- **Owner:** `E1 — Controlled Engineering Cleanup` · **Class:** 5 — Parallel engineering improvement · **Severity:** `LOW` · **Release blocker:** no
- **Present truth:** No World draws it.
- **Remaining work:** Remove it when no caller is left.
- **Done when:** No caller, and Replay unchanged.
- **Source:** `QAN-BL-VIS-02`. Admitted by R1 (2026-12-29).
- **Status:** `DEFERRED — OWNED`

---

## 6. Merged and closed items

### 6.1 Merged (2026-12-29)

Each row keeps its own finding and exit condition. It is delivered with its carrier. A result measured as NOT MET stays
NOT MET.

| ID | Carried by | What must still be shown | Archive lines |
| --- | --- | --- | --- |
| `QAN-BL-VOICE-01` | `QAN-BL-CW-09` | Move remaining parts to named items: Shared Voice Notes (build or defer), the Arabic pronunciation evidence (VOICE-05), then tombstone the umbrella | 658–738 |
| `QAN-BL-PRIV-02` | `QAN-BL-PRIV-01` | Add a readable section | 2199–2225 |
| `QAN-BL-CI-01` | `QAN-BL-CI-04` | Watch; close if no driver-readiness failure recurs over an agreed period | 1415–1447 |
| `QAN-BL-PROD-07` | `QAN-BL-PROD-06` | Bounded, idempotent retry for the first-identity race and deadlocks | 1859–1882 |
| `QAN-BL-QIR-01` | `QAN-BL-INTEL-30` | Remove with the legacy question chain, or fix if it is ever revived | 1925–1936 |
| `QAN-BL-INTEL-03` | `QAN-BL-INTEL-30` | None on the adopted path; close with legacy retirement | 1992–2024 |
| `QAN-BL-PRIV-03` | `QAN-BL-PRIV-01` | Add a readable subject field | 2226–2252 |
| `QAN-BL-IP-02` | `QAN-BL-INTEL-32` | Check on the production model | 2319–2355 |
| `QAN-BL-ACE-02` | `QAN-BL-INTEL-32` | Quality acceptance on the production model | 2390–2445 |
| `QAN-BL-LAUNCH-06` | `QAN-BL-LAUNCH-05` | Run on a physical Android phone and an iPhone, plus refused and read-only places | 3405–3434 |
| `QAN-BL-ACCT-03` | `QAN-BL-REPLAY-S9-01` | Re-prove erasure with a real published Replay when Public publication opens; non-personal sources only if that feature is ever built | 3226–3325 |
| `QAN-BL-AI-05` | `QAN-BL-AI-04` | Measure Shared and Public fast replies on Luna; raise the budget if needed | 3577–3613 |
| `QAN-BL-VOICE-05` | `QAN-BL-VOICE-02` | Confirm Google cache-off and Speechmatics no-training settings; measure voice-note speed; decide live transcript and lexicon | 3950–3976 |
| `QAN-BL-INTEL-05` | `QAN-BL-INTEL-32` | Observe in the final experience | 4093–4111 |
| `QAN-BL-INTEL-06` | `QAN-BL-INTEL-32` | Device checks on Android and iPhone | 4112–4172 |
| `QAN-BL-PROD-11` | `QAN-BL-PROD-12` | Add a content-free receiver and an alert, or accept without it | 4217–4252 |
| `QAN-BL-PRIV-06` | `QAN-BL-NAV-03` | None for launch; only for Shared or non-personal Replay | 4253–4306 |
| `QAN-BL-VOICE-10` | `QAN-BL-CAP-01` | Obtain provider throughput and prove two and more simultaneous calls; confirm the hosted capacity framework | 4919–5031 |
| `QAN-BL-REPLAY-PUB-01` | `QAN-BL-REPLAY-S9-01` | Public side: open the gate, chosen cluster, viewing by a second person, withdrawal proof | 5070–5195 |
| `QAN-BL-REPLAY-LIM-01` | `QAN-BL-REPLAY-S9-01` | Compare limits with real exports | 5196–5223 |
| `QAN-BL-CI-06` | `QAN-BL-CI-04` | Decide one validation rule for iPhone Replay; stop repeating simulator runs that cannot pass | 5224–5288 |
| `QAN-BL-REPLAY-ERASE-01` | `QAN-BL-PROD-12` | Small correction of two sweeps when alerts are built | 5377–5420 |
| `QAN-BL-CI-07` | `QAN-BL-CAP-01` | Read lease ownership from the database in the proof; keep failure files; record the passing runs | 5488–5519 |
| `QAN-BL-INTEL-15` | `QAN-BL-INTEL-30` | None on the adopted path | 5772–5796 |
| `QAN-BL-INTEL-20` | `QAN-BL-INTEL-51` | Measure once at scale with INTEL-51 | 5827–5868 |
| `QAN-BL-PROD-13` | `QAN-BL-CAP-01` | Measure the present load per person; write workers x instances rule | 5869–5889 |
| `QAN-BL-VOICE-18` | `QAN-BL-VOICE-08` | Watch it once in the integrated Android call | 7851–7884 |
| `QAN-BL-VOICE-19` | `QAN-BL-VOICE-08` | Test calls on two more iPhone models | 7908–7941 |
| `QAN-BL-CI-13` | `QAN-BL-CI-12` | After the PO decision, make the check accept either order without weakening it | 8017–8064 |
| `QAN-BL-INTEL-21` | `QAN-BL-INTEL-51` | Re-measure at scale once | 8065–8120 |
| `QAN-BL-INTEL-23` | `QAN-BL-ECON-02` | Include in the cost audit | 8220–8245 |
| `QAN-BL-PROD-15` | `QAN-BL-PROD-06` | One line in the hosted deployment checklist and its proof | 8246–8273 |
| `QAN-BL-INTEL-29` | `QAN-BL-INTEL-32` | Judge its remaining points in the final acceptance | 8537–8687 |
| `QAN-BL-CI-15` | `QAN-BL-CI-12` | Use the same bounded wait for the first request; three passing runs | 9026–9041 |
| `QAN-BL-CI-16` | `QAN-BL-CI-12` | Make the hold follow the call, or re-run the step once when a resume is seen; three passing runs | 9042–9067 |
| `QAN-BL-INTEL-33` | `QAN-BL-INTEL-32` | Look for it in the final experience; fix only if seen | 8905–8928 |
| `QAN-BL-INTEL-34` | `QAN-BL-INTEL-32` | Look for it in the final experience; fix only if seen | 8929–8948 |
| `QAN-BL-INTEL-35` | `QAN-BL-INTEL-32` | Look for it in the final experience; fix only if seen | 8949–8968 |
| `QAN-BL-INTEL-36` | `QAN-BL-INTEL-32` | Look for it in the final experience; fix only if seen | 8969–8986 |
| `QAN-BL-INTEL-37` | `QAN-BL-INTEL-32` | Look for it in the final experience; fix only if seen | 8987–9007 |
| `QAN-BL-INTEL-39` | `QAN-BL-INTEL-32` | Decide whether the holdout is still wanted | 9091–9164 |
| `QAN-BL-BRAND-02` | `QAN-BL-INTEL-32` | Observe | 9194–9207 |
| `QAN-BL-INTEL-40` | `QAN-BL-INTEL-32` | None separate | 9238–9259 |
| `QAN-BL-INTEL-41` | `QAN-BL-INTEL-32` | None separate | 9260–9301 |
| `QAN-BL-INTEL-43` | `QAN-BL-INTEL-51` | Hosted and scale proof | 9326–9352 |

### 6.2 Closed by R1 and R2 (2026-12-29 and 2026-12-30)

- **`QAN-BL-CI-05`** — Completed by R2 WP1, merged as `af4412b0`: one teardown for all five spoken-turn proofs, with a check that fails when a row is left. **Archive:** lines 4708–4743. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-CI-08`** — Completed by R2 WP4, merged as `5f8a8f19`: API CI type-checks the operator scripts in use; 20 retired ones are marked. **Archive:** lines 5890–5911. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-CI-02`** — Completed by R2 WP4, merged as `5f8a8f19`: the cause was `npm run --silent`, not the network. The gate passes 35 of 35 on the computer where it failed. The item it carried, `QAN-BL-CI-10`, is open on its own (E1). **Archive:** lines 2025–2054. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-CI-03`** — Closed by the Product Owner on the evidence (2026-12-30): 25 of 25 completed Android start checks found in the last 60 runs passed. A new failure of that kind is a new item. **Archive:** lines 3764–3819. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-CI-19`** — Completed by R2: an identical merge is not repeated, the long path is split, and `main` requires `merge-gate`, read back from GitHub on 2026-12-30 ([closure record](final-roadmap/ANDEEL_R2_CLOSURE_RECORD_v1.md) §3). **Status:** `CLOSED — TOMBSTONE`
- **`OPEN-19`** — Closed by the Product Owner (D-01, 2026-12-29): the freeze record finds no first-release failure without a notice that nothing changed. ANDEEL stays truthful about whether an action was carried out. **Archive:** lines 508–524. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-IP-01`** — Closed by the Product Owner (D-01, 2026-12-29): CW2-04 §21 forbids Personal context in the Public World. The privacy of personal knowledge there is unchanged. **Archive:** lines 2286–2318. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-AI-02`** — Superseded. Every structured role and the reply go through one provider selection (`apps/api/src/model-router/brain-provider.ts`, `reply-router.factory.ts`), as the Product Owner's OpenAI Intelligence Adoption decided (2026-12-04). No per-adapter binding is left; the data-terms half stays in `QAN-BL-AI-01`. **Archive:** lines 3495–3520. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-AI-03`** — Superseded. The item concerns the price of a provider that is not selected. The live need, reviewed price rates for the providers in use, is `QAN-BL-ECON-02`. If that provider is ever selected again, its rate is part of the same item. **Archive:** lines 3521–3538. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-CI-09`** — Completed. The check reads both instants from the database clock (`database/verify-migration-0130.mjs:522-524`, commit `8fe87a81`), merged through PR #445 as `491785e4`. **Archive:** lines 5912–5929. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-INTEL-27`** — Completed. The exit condition is met: `verify-migration-0259` finishes in CI (7 min 22 s, run 51337441231) and API CI passed whole on `0d7fdc7a` (run 52505948308). **Archive:** lines 8434–8479. **Status:** `CLOSED — TOMBSTONE`

**Moved to the Future Improvements log** by the Product Owner (D-01, 2026-12-29). These are improvements of complete functions. What the
condition names is still required before launch.

- **`OPEN-06`** — Moved to the Future Improvements log, no. 023, by the Product Owner's decision D-01 (2026-12-29). What waits: a personal bookmark on a moment of the timeline. Condition: none. **Archive:** lines 455–474. **Status:** `CLOSED — TOMBSTONE`
- **`OPEN-08`** — Moved to the Future Improvements log, no. 024, by the Product Owner's decision D-01 (2026-12-29). What waits: a larger time step. Condition: none. **Archive:** lines 475–492. **Status:** `CLOSED — TOMBSTONE`
- **`OPEN-09`** — Moved to the Future Improvements log, no. 025, by the Product Owner's decision D-01 (2026-12-29). What waits: a jump from an item to its earlier version. Condition: none. **Archive:** lines 493–507. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-NAV-01`** — Moved to the Future Improvements log, no. 026, by the Product Owner's decision D-01 (2026-12-29). What waits: one timeline across conversations. Condition: none. **Archive:** lines 588–598. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-CTX-01`** — Moved to the Future Improvements log, no. 030, by the Product Owner's decision D-01 (2026-12-29). What waits: automatic rearrangement of the map around the present talk. Condition: only that. Live understanding during talks and calls stays in `QAN-BL-MOT-05` and `QAN-BL-INTEL-46`; limb (b) stays in `QAN-BL-ACT-01`. **Archive:** lines 780–869. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-CW-06`** — Moved to the Future Improvements log, no. 028, by the Product Owner's decision D-01 (2026-12-29). What waits: the read-only map of an ended shared world. Condition: access to the history and to the approved knowledge of an ended World stays: checked in `QAN-BL-SHARED-01`. **Archive:** lines 1612–1631. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-CW-08`** — Moved to the Future Improvements log, no. 029, by the Product Owner's decision D-01 (2026-12-29). What waits: a jump from a source to its message in the conversation. Condition: none; every source stays shown in full. **Archive:** lines 4335–4362. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-NAV-04`** — Moved to the Future Improvements log, no. 027, by the Product Owner's decision D-01 (2026-12-29). What waits: a full detail page for a topic. Condition: the present details must be enough: judged in R4 (`QAN-BL-INTEL-32`). **Archive:** lines 4524–4547. **Status:** `CLOSED — TOMBSTONE`
- **`QAN-BL-VOICE-20`** — Moved to the Future Improvements log, no. 031, by the Product Owner's decision D-01 (2026-12-29). What waits: catching whispers and extremely low speech. Condition: only that. Losing normal speech stays a defect, checked in `QAN-BL-VOICE-08`. **Archive:** lines 7942–7960. **Status:** `CLOSED — TOMBSTONE`

### 6.3 Earlier tombstones

66 items closed before 2026-12-29. Their disposition, closure task, PR and SHA are at these lines of the archive.

| ID | Archive lines |
| --- | --- |
| `QAN-BL-T12-01` | 6015–6023 |
| `QAN-BL-T12-02` | 6024–6032 |
| `QAN-BL-T12-03` | 6033–6040 |
| `QAN-BL-MOT-01` | 6041–6049 |
| `QAN-BL-MOT-02` | 6050–6057 |
| `QAN-BL-MOT-03` | 6058–6067 |
| `QAN-BL-MOT-04` | 6068–6077 |
| `QAN-BL-RSP-01` | 6078–6086 |
| `QAN-BL-RSP-02` | 6087–6095 |
| `QAN-BL-T12-04` | 551–567, 6096–6109 |
| `QAN-BL-T13-01` | 568–587, 6110–6124 |
| `QAN-BL-NAV-02` | 599–657, 6516–6545 |
| `QAN-BL-AUTH-01` | 739–779, 6194–6213 |
| `QAN-BL-CW-01` | 914–983, 6255–6274 |
| `QAN-BL-PROD-01` | 1201–1223, 6125–6139 |
| `QAN-BL-PROD-02` | 1224–1243, 6162–6193 |
| `QAN-BL-PROD-03` | 1244–1272, 6140–6161 |
| `QAN-BL-A11Y-01` | 2081–2107, 6234–6254 |
| `QAN-BL-NOTIF-01` | 2108–2141, 6214–6233 |
| `QAN-BL-CW-02` | 1448–1497, 6631–6682 |
| `QAN-BL-CW-03` | 1498–1554, 6306–6361 |
| `QAN-BL-MATCH-01` | 1650–1752, 6443–6461 |
| `QAN-BL-INTEL-01` | 5950–6014 |
| `QAN-BL-ACE-01` | 2356–2389, 6275–6305 |
| `QAN-BL-GOV-01` | 2446–2490, 6362–6391 |
| `QAN-BL-MATCH-02` | 2555–2673, 6392–6417 |
| `QAN-BL-PRIV-04` | 2789–2907, 6462–6481 |
| `QAN-BL-MATCH-05` | 3048–3093, 6418–6442 |
| `QAN-BL-MATCH-06` | 3094–3149, 6482–6495 |
| `QAN-BL-ACCT-02` | 3182–3225, 6496–6515 |
| `QAN-BL-AI-06` | 3614–3651, 6546–6569 |
| `QAN-BL-AI-07` | 3652–3683, 6570–6585 |
| `QAN-BL-AI-09` | 3716–3763, 6586–6630 |
| `QAN-BL-VOICE-06` | 6683–6711 |
| `QAN-BL-INTEL-04` | 6712–6757 |
| `QAN-BL-VOICE-09` | 4053–4092 |
| `QAN-BL-MOB-04` | 6758–6786 |
| `QAN-BL-MOB-05` | 6787–6818 |
| `QAN-BL-REPLAY-LIM-02` | 6819–6876 |
| `QAN-BL-VIS-03` | 6877–6939 |
| `QAN-BL-REPLAY-EXPORT-01` | 6940–6986 |
| `QAN-BL-VOICE-11` | 5661–5718 |
| `QAN-BL-INTEL-09` | 6987–7086 |
| `QAN-BL-INTEL-10` | 7087–7136 |
| `QAN-BL-INTEL-11` | 7137–7173 |
| `QAN-BL-INTEL-12` | 7174–7206 |
| `QAN-BL-INTEL-13` | 7207–7297 |
| `QAN-BL-INTEL-14` | 7298–7336 |
| `QAN-BL-INTEL-17` | 7337–7379 |
| `QAN-BL-INTEL-18` | 7380–7411 |
| `QAN-BL-INTEL-19` | 7412–7439 |
| `QAN-BL-CI-11` | 7525–7565 |
| `QAN-BL-VOICE-14` | 7566–7615 |
| `QAN-BL-VOICE-15` | 7616–7656 |
| `QAN-BL-VOICE-16` | 7657–7698 |
| `QAN-BL-VOICE-17` | 7809–7850 |
| `QAN-BL-INTEL-25` | 8298–8333 |
| `QAN-BL-VOICE-22` | 8334–8366 |
| `QAN-BL-INTEL-26` | 8367–8433 |
| `QAN-BL-INTEL-28` | 8501–8536 |
| `QAN-BL-MATCH-07` | 8727–8782 |
| `QAN-BL-CI-14` | 8783–8832 |
| `QAN-BL-CI-17` | 9068–9090 |
| `QAN-BL-INTEL-31` | 8833–8870 |
| `QAN-BL-INTEL-48` | 9462–9485 |
| `QAN-BL-INTEL-49` | 9486–9521 |

Two closures explain rules of this register, so their sentence stays here:

- `QAN-BL-T13-01`: This tombstone was recorded by `T-14 — Mobile Product Sign-In Gateway v1` under BG-08, because
  T-13 closed without reconciling its own inherited item.
- `QAN-BL-NAV-02` — Analysis Replay: closed by `S7-05`. Replay of the Shared World and of one's own Public experience are
  `QAN-BL-NAV-03` and `QAN-BL-NAV-06`.

---

## 7. Counts

Generated from the index; the governance check recomputes them.

- **Index:** 256 items.
- `DEFERRED — OWNED`: 122
- `VALIDATION — OPEN`: 3
- `OPEN — UNASSIGNED`: 0
- `MERGED — CARRIED`: 45
- `CLOSED — TOMBSTONE`: 86
- **Open release blockers:** 61
- **Next database migration:** `0343` (`0328` is on `main`, `0329` to `0332` and `0340` to `0342` are local)

---

## 8. What is deliberately not in this backlog

- **Current unresolved blockers** of an active task (BG-01).
- **Approved future improvements**: the Future Improvements log holds them.
- **Speculative features, and every anti-scope sentence** (BG-06).
- **Implementation design, estimates, order of work and progress notes.**
- **Already-closed work**, except as a tombstone.

---

## 9. Task lifecycle checklist (BG-05 at kickoff, BG-08 at closure)

### At kickoff (BG-05)
At the kickoff of any future task, Architecture:

1. reads the rules (§3), the whole index (§4) and the entries of the step being opened, with their archived lines;
2. lists every open item whose **Owner task** is that step;
3. for each one, includes it in the contract, re-owns it to one named open step, or leaves it with a recorded reason. A
   merged item is listed with its carrier;
4. reads the Future Improvements log only to avoid reopening a decision, never as authority to build.

### At closure (BG-08)

Before any task is declared CLOSED / FROZEN, Architecture:

1. reconciles every backlog item that task inherited — completed → `CLOSED — TOMBSTONE` with the
   closing task, PR and SHA and disposition; re-owned to one named task; or still deferred with a
   recorded reason;
2. admits every newly accepted cross-task deferral that qualifies under BG-06, with the complete
   schema of §2;
3. leaves every current blocker where it belongs — inside the active task, fixed (BG-01);
4. does not declare the task CLOSED / FROZEN while a qualifying cross-task residue exists only
   outside this document;
5. updates that task's own primary canonical document from its candidate/review banner to its final
   lifecycle state, in the same closing change (BG-09), leaving no successor task to do it.
6. re-owns every item still owned by the closing step to one open step: no item may stay with a closed one (BG-12);
7. recounts §7 and runs `npm run test:governance-registers-contract`.

### T-12 closure record

T-12 BG-08 reconciliation is complete on PR #220 against final implementation/validation evidence
head `02bff1b61c65c33a0d186da52dfa25d25baebe9e`: all ten inherited items are tombstoned, the one
qualifying new security residue is admitted as `QAN-BL-SEC-01`, and no T-12 Product, validation,
Architecture or Security blocker remains open in this register. The BG-08 commits after that head
are documentation-only governance records and do not alter Product/runtime code.

**Late BG-08 reconciliation.** One qualifying cross-task residue named by T-12 — the absent Product
mobile sign-in gateway — was recorded only in the task document and did not reach this register
before closure. It is admitted here as `QAN-BL-AUTH-01 — Mobile Product Sign-In Gateway`,
`OPEN — UNASSIGNED`, by `PRE-T13 — T-12 Documentation / Governance Reconciliation`, so that no
qualifying residue exists only in a task-local note. This is a register correction, not a lifecycle
change: T-12 stays `CLOSED / FROZEN`, no blocker is laundered (BG-01), no owner is invented (BG-02),
and no implementation is authorized (BG-07).

### T-14 closure record

T-14 BG-08 reconciliation covers two items.

`QAN-BL-AUTH-01` is the item T-14 opened by claiming: the contract names it, the task implements
exactly the Product entry it describes and nothing beside it, and the tombstone in §6 records the
disposition. `QAN-BL-T13-01` is a **late reconciliation of a predecessor**, in the same shape as the
`QAN-BL-AUTH-01` admission above: T-13 delivered restart, recovery and persistence and closed, but
left its own inherited item reading `DEFERRED — OWNED` here. T-14 records the tombstone rather than
leaving the register disagreeing with a closed task. That is a register correction, not a lifecycle
change — T-13 stays `CLOSED / FROZEN`, nothing about its semantics is reopened, and T-14 claims none
of its work.

`QAN-BL-SEC-01` remains `DEFERRED — OWNED` by `QAN-SEC-01 — Pre-release Mobile Credential Security`,
untouched: T-14 changed no auth persistence, no storage mechanism, no backup policy and no platform
credential model, and introduced no cryptography. No new item was admitted (BG-06), and no T-14
finding was moved here in order to close (BG-01).

### QAN-GOV-03 lifecycle reconciliation

Two closed tasks were still advertising a pre-closure banner. `docs/recovery-persistence-v1.md`
(T-13) and `docs/mobile-product-sign-in-gateway-v1.md` (T-14) both read
`CANDIDATE — awaiting independent review` long after each had been reviewed, accepted and merged —
T-13 by PR #223 at `5d9ba46efc6cf2d391096fcb3784bf2a5588ae15`, T-14 by PR #225 at
`615e586f42be39a300370dcf32ef018d40cfaa94`. `QAN-GOV-03` corrected both banners and added BG-09
above, which is the rule whose absence allowed the drift.

**This changes no lifecycle and reopens nothing.** Both tasks were already CLOSED / FROZEN; only the
documents disagreed with the register. No Product semantics, ownership, security disposition or
acceptance criterion was touched, no backlog item changed status, and no implementation is authorized
(BG-07).

**The record of what went wrong stays.** The three late reconciliations above — `QAN-BL-AUTH-01`
admitted after T-12 closed, `QAN-BL-T13-01` tombstoned by T-14 after T-13 closed, and these two stale
banners — are the evidence BG-09 exists for. They are deliberately not rewritten to read as though
each task closed cleanly. The pattern is the point: in every case a successor absorbed work its
predecessor owed, which is precisely what BG-09 now forbids.

A bounded read-only sweep for the exact phrase `CANDIDATE — awaiting independent review` found these
two documents and no others. Two near-variant banners were found, classified and deliberately left
alone: `docs/mobile-runtime-entry-preconditions-v1.md` (T-12P) reads
`CANDIDATE — awaiting independent Architecture + Security review`, and
`docs/living-analysis-map-runtime-v1.md` (T-04) reads `implemented, awaiting independent Architecture
review`. Neither task carries a CLOSED / FROZEN closure record in this register, so neither is an
established stale banner, and repairing either on inference would be exactly the opportunistic
history-editing BG-09 warns against. They are reported to Architecture rather than corrected here.

### I-04 closure record (Connected Worlds v2 — Shared World Lifecycle / Conversation Runtime)

The phase is closed. Its primary canonical record is `docs/shared-world-lifecycle-conversation-runtime-v1.md`. Implementation closure is not launch readiness. The full closure
record, with its inherited and admitted items, is at lines 12657–12712 of the archived register.

### I-05 closure record (Connected Worlds v2 — Public World Runtime)

The phase is closed. Its primary canonical record is `database/README.md`. Implementation closure is not launch readiness. The full closure
record, with its inherited and admitted items, is at lines 12742–12815 of the archived register.

### I-06 closure record (Connected Worlds v2 — Replay Runtime)

The phase is closed. Its primary canonical record is `docs/replay-runtime-v1.md`. Implementation closure is not launch readiness. The full closure
record, with its inherited and admitted items, is at lines 12816–12893 of the archived register.

### I-07 closure record (Connected Worlds v2 — Matching / Introductions Runtime)

The phase is closed. Its primary canonical record is `docs/matching-introduction-runtime-v1.md`. Implementation closure is not launch readiness. The full closure
record, with its inherited and admitted items, is at lines 12894–12921 of the archived register.

### Design tracks and later programmes

The BG-08 reconciliations of I-08B3.1-G (lines 12922–12950), P4 (lines 12951–12981) and every later task (section 7 of the archived
register, lines 9624–12475) are kept there unchanged.
