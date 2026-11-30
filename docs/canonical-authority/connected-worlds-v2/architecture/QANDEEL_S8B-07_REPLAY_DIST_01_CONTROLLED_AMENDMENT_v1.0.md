# QANDEEL — Connected Worlds v2
## S8B-07 CP2-B — `REPLAY-DIST-01` — Distribution of the Personal Replay Video (Save, Share Externally, Publish) — Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT DECISIONS APPROVED BY THE PRODUCT OWNER (D-1 … D-6 incl. D-1b; Q-1 …
Q-5; 2026-11-30) — CONTRACT AND PLAN FOR PO REVIEW — NOT EFFECTIVE — NOTHING IMPLEMENTED`. The text binds only after
two things: the Product Owner approves this final candidate, and the S8B-07 CP2-B pull request that implements it
(Draft PR #420) merges. Until then nothing below is in force.

**Task:** S8B-07 CP2-B. This is not a new task chain.

**Amends:**
- `CA-S8A05-A3` §3 and §6, for Replay videos only (§5 below). A-3 §1 names `REPLAY-DIST-01`; this document defines it.
- The I-06C source-half choice in `0105:580-590`, replaced forward (§3).
- The two I-06C seams' production answers, replaced forward and bound to the real gates (§8).
- `0198`'s statement that an alias "is not a historical fact at TC", for aliases written with the binding of §7.2 only.

**Does not amend:**
- CW2-02 §26 / CW2-05 §23 (the derivation law it applies);
- CW2-08 §19 and §22 (§8 keeps both);
- CW2-08A (no human review of private conversation content);
- the Public World's own rules, gates and runtime (§9);
- every other part of A-3.

**Sources:**
- the Product Owner's "S8B-07 CP2-B — FINAL PO PRODUCT DECISIONS" and "FINAL PO RESOLUTIONS Q-1 THROUGH Q-5";
- the "MANDATORY STAGE 9 CONTINUITY AND NON-REGRESSION ADDENDUM" (all 2026-11-30);
- the [S8B-07 record](../../../e2e/QANDEEL_S8B_07_ORIGINAL_AUDIO_REPLAY_RECORD_v1.md) §23.19 – §23.21.

---

# 1. Scope

This applies only to a Replay a person makes from their own Personal conversation:
- the manifest is `MY_WORLD`;
- the Session is the creator's;
- every selected unit's `user_id` is the creator.

Every other source stays refused exactly as it is today: a Shared World, an Introduction World, another person's unit,
or a unit with no owner.

# 2. Admissible material (D-1, D-1b, Q-5)

Within §1, everything inside the selected range is admissible: the person's words in their original voice, QANDEEL's
replies in QANDEEL's original voice, and the visual analysis.

The range is one of:
- the whole call (positions 1 … the sealed end);
- one contiguous part of whole messages (`resolve_personal_range_v1`, `0169`).

A person may make several independent Replays of different parts, each exported as its own video. One Replay never
joins disjoint parts (Q-5 = R-1). Nothing unselected is heard or seen (L-2).

The admissible content is the same for `DOWNLOAD`, `SHARE_EXTERNALLY` and `PUBLISH_TO_PUBLIC_WORLD`.

# 3. Authority (D-1, D-2)

The required approver set is the creator alone. It covers the person's words, QANDEEL's words and the analysis.

This applies CW2-02 §26 / CW2-05 §23: approvers are derived from the material actually included. It also applies A-3 §4:
"mention is not ownership". QANDEEL gives no independent approval, and a person mentioned in the material has no approval
right and no veto.

The I-06C source half (`derive_replay_distribution_required_approvers_v1`) is replaced forward with the same signature
and outputs. An `ASSISTANT` unit is admissible exactly when §1 holds for it. Everything else keeps today's refusal code.

# 4. Performing the action is the consent (D-1, D-5)

Saving, sharing or publishing is the person's consent, recorded in that action's own transaction. No disclosure
acknowledgement and no approval step is added.

The existing PUBLISH confirmation (R2 / G-1, Copy Gate CLOSED) is the act of publishing, not an added acknowledgement.
No text is added to it.

# 5. The A-3 exception for Replay videos (D-2)

A-3 §3 bars "analytical objects not shown to the user as text" from a Public package. A Replay video is excepted from
§3. It may carry the visual analysis of the person's own conversation as the Replay Player shows it to them. This holds
even when the analysis includes personal information or project names, in export, save, share and publish alike. A-3 §6
(the acknowledgement) does not apply to a Replay video.

The exception is bounded:
- The video is pixels and sound only. No evidence text, Memory, HIM, sealed provenance, confidence value or identifier is
  carried as data. The existing MP4 sanitizer is unchanged.
- The video shows what the person's own player shows, and nothing more.
- A-3 stays unchanged for every other Public package, including "Publish from QANDEEL".

# 6. One video (D-5)

QANDEEL delivers the same file, byte for byte, to all three destinations. It holds every historical topic name and the
whole visual analysis, with nothing removed per destination. I-06C keeps one package and one authorization per
destination, and their content is the same.

QANDEEL controls only the file it hands over. It claims no control over any re-encoding by an external app or service
after the hand-over.

# 7. Historical topic names (D-4, D-6, Q-1)

## 7.1 The rule

At every moment, in the player and in the video, a Thread shows the name that was actually known and shown at that
moment, from that moment on. The name is chosen in this order:
1. the newest **user alias** known at that moment (§7.2), else
2. the Thread's **grounding wording**, once the Thread is established, else
3. no name.

These rules hold throughout:
- no current name is projected backwards;
- no alias appears before the moment it became known;
- nothing is invented, guessed or improved after the fact;
- a topic with no known name at a moment is shown unnamed;
- the player and the video show the same name, because the video is drawn from the player's own scene.

## 7.2 When an alias became known: the minimal binding

The existing renaming function `set_conversation_thread_alias_v1` (`0198`) is kept: same signature, outputs, grants and
ledger. It is not rebuilt. It is replaced forward so that, in the same transaction and before writing the alias, it:
- first, before it reads or locks anything else, takes `FOR SHARE`, in ascending Session order, on every semantic clock of the caller (`session_semantic_clocks`,
  `0065`). A semantic commit in progress is waited for. No moment of any of the caller's Sessions can commit until the
  alias commits;
- records, for each of the caller's Sessions with a committed position, the position at that instant. This is the alias's
  **session bound**: an append-only child row of the alias, owner-scoped, carrying no content.

So, for a Replay of Session S at position p:
- **S has a bound:** the alias is known at p exactly when p > the bound;
- **S has no bound:** S had no committed position when the alias committed, so the alias precedes every moment of S.

The only boundary the lock does not cover is a Session created, with its first message committed, inside the alias
transaction's own commit window. It is declared, and verified by the analysis the plan requires, together with the lock
order against the semantic writers (clocks first, then the Thread, so a writer that holds its clock is never waited on
while it waits on the alias).

## 7.3 Existing data with no temporal evidence

An alias written before this binding has no bound. It is never shown in any Replay: its time cannot be proven, and the
moment falls back to the grounding wording or to no name.

No `0198` alias is hosted (migrations `0197` – `0200` are not hosted), so no production alias is affected. Only local
and development databases hold such rows. The grounding wording needs no new evidence: it comes from immutable
resolutions bounded by the establishing position (`0198:148-158`, `0066:354-355`).

## 7.4 Preview equals export

A name is a pure function of append-only, immutable evidence fixed when that evidence committed. The video is rendered
from the same scene the player shows, so the preview and the exported video carry the same names.

A source change between preview and export (a Thread erased, an account erased) is handled by the existing
source-availability rules. It never silently alters a name.

## 7.5 Compatibility with future intelligent naming (`INTEL-SEMANTIC-REVIEW-01`)

Every name source is a row of evidence with a moment at which it became known. The Replay reads one historical-name
function, which returns `{text, source}` for a Thread at a position. A future source (for example a QANDEEL-chosen title,
which `INTEL-SEMANTIC-REVIEW-01` owns) is added as one more source with its own known-at moment and its precedence:
- the Replay, its player, its video and its sanitizer are not rebuilt;
- the wire's closed `source` set gains one value;
- the drawing reads only the text.

N4 is not implemented in CP2-B.

# 8. Gates (D-3, Q-2)

The two I-06C seams are replaced forward. They are bound to the real gates and never to a caller's claim.

**Service availability** is the operator-controlled gates:
- `PERSONAL_REPLAY` (`0169`) for creation;
- `REPLAY_AUDIO_DISTRIBUTION` (`0183`) for export.

Each must be `ENABLED` with its launch requirements `SATISFIED` or `WAIVED_BY_AUTHORIZED_GOVERNANCE`. They stay two
distinct gates (CW2-08 §22). No migration opens either one.

**Individual entitlement** is the creator's own `MY_WORLD` Replay, finalized under the `PERSONAL_REPLAY` gate (its
launch evidence). No commercial entitlement system is invented, and no plan, credit or usage limit is added.

The dimensions:

| Dimension | `DOWNLOAD` / `SHARE_EXTERNALLY` | `PUBLISH_TO_PUBLIC_WORLD` |
|---|---|---|
| Analytical authority | `RESOLVED_EXACT_HUMAN_REQUIREMENT`, approvers = the creator, for a projection wholly the creator's `MY_WORLD`; otherwise `UNRESOLVED` as today | same |
| Feature / launch | the two gates above | the two gates above |
| Entitlement | `ENTITLED`, basis: individual eligibility as above; no commercial condition (D-3) | same |
| Moderation | `MODERATION_ALLOW`, basis: no Replay moderation is added (D-3) | `MODERATION_ALLOW`, basis: delegated to the shared Public publication seam, evaluated inside the same commit; its refusal rolls the whole publish back (§9) |
| Safety | `SAFETY_ALLOW`, basis: **policy** (Q-2) | `SAFETY_ALLOW`, basis: delegated to the shared Public path, as for moderation (§9) |

The Q-2 policy basis states the semantics exactly. Saving and sharing one's own Personal conversation needs no further
content-safety evaluation, so no runtime, model cost, acknowledgement or human review is added. **The basis does not claim
that any Safety evaluation took place, during the call or after it.**

Ownership, isolation, authorization, privacy and file security stay in full.

Every dimension's answer and basis is written into the authorization, as I-06C already does.

# 9. Public World publishing (Q-3)

PUBLISH uses the shared Public path and nothing else. The Replay bridge calls `publish_public_experience_v1`, and the
Public rules decide: the Public CW2-08 seam `resolve_public_publication_prerequisites_v1`, the audience gate,
continuing eligibility and serving.

Replay gets no exception from the Public World's rules and no publishing system of its own. Production publishing is not
opened.

What CP2-B makes ready on the Replay side:
- the upload;
- the attachment;
- the PUBLISH package;
- the serving rule, checked on every range;
- withdrawal and cleanup;
- the same file as the other destinations;
- G-2, the viewing surface and audience binding, within its own approved scope (`QAN-BL-REPLAY-PUB-01`);
- the availability hint, which says truthfully when Public publication is not open, and is never hidden.

Proving PUBLISHED and what follows it needs the Public CW2-08 seam to answer `CLEARED` without any function body being
replaced. Today it always answers `NOT_EVALUATED`. The exact part of the Public system that would make this provable is
the plan's `PUB-GATE` slice, which goes to the Product Owner for review before any implementation. It is not opened here.

Local engineering acceptance is never release authorization. An unproven publishing function is never recorded as PASS.

# 10. Account erasure (Q-4 = E-1, Replay-scoped)

The Replay erasure module covers every Replay-distribution row of the account:
- packages, prepare and reconciliation commands;
- required approvers, approvals and authorizations;
- delivery evidence;
- working copies;
- fingerprints;
- uploads in progress or stopped;
- public media objects, their keys (due at once in the erasure ledger) and their serving rights.

A published Replay video is withdrawn by the approved withdrawal path. Afterwards, no orphaned right or object remains,
and no other person's data is touched.

Files the person already saved on their phone or shared outside the app are not touched.

This removes the erasure block that Replay itself causes. It does not claim to close project-wide account erasure, which
stays with `QAN-BL-ACCT-01` / `QAN-BL-ACCT-03` and Stage 9.

# 11. Stage 9 continuity (the PO's mandatory addendum)

Stage 9 must integrate Replay without rebuilding it, and Stage 9 may not close while any approved Replay function has
regressed. The obligations, the closure gate and their owners are recorded in `QAN-BL-REPLAY-S9-01`. That item references
the existing items and duplicates none.

# 12. What does not change

Unchanged:
- COSMOS, the audio engine, the Video Writer, the MP4 sanitizer and the Replay Player;
- the proven CP2-B delivery services;
- CW2-08 §19 (nothing substitutes for a human's distribution consent);
- CW2-08A;
- live-call priority (INFRA-07-01);
- the physical-iPhone requirement before production.

No quality is lowered, and no test or timeout is weakened.
