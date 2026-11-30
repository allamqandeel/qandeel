# QANDEEL — Connected Worlds v2
## S8B-07 CP2-B — `REPLAY-DIST-01` — Distribution of the Personal Replay Video (Save, Share Externally, Publish) — Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT DECISIONS APPROVED BY THE PRODUCT OWNER (D-1 … D-6 incl. D-1b; Q-1 …
Q-5; N-1 … N-5; C-1; 2026-11-30) — IMPLEMENTED LOCALLY UNDER THE PO'S FINAL IMPLEMENTATION AUTHORIZATION (migration `0208`, the
API and the mobile app; local commits only, not pushed) — NOT MERGED — NOT EFFECTIVE`. Record §23.23.
The text binds only after two things: the Product Owner approves this final candidate, and the S8B-07 CP2-B pull request
that implements it (Draft PR #420) merges. Until then nothing below is in force.

**Task:** S8B-07 CP2-B. This is not a new task chain.

**Amends:**
- `CA-S8A05-A3` §3 and §6, for Replay videos only (§5 below). A-3 §1 names `REPLAY-DIST-01`; this document defines it.
- The I-06C source-half choice in `0105:580-590`, replaced forward (§3).
- The two I-06C seams' production answers, replaced forward and bound to the real gates (§8).
- `0198`'s statement that an alias "is not a historical fact at TC": in a Replay, an alias is shown only where §7.2's
  positive evidence proves it was known.

**Does not amend:**
- CW2-02 §26 / CW2-05 §23 (the derivation law it applies);
- CW2-08 §19 and §22 (§8 keeps both);
- CW2-08A (no human review of private conversation content);
- the Public World's own rules, gates and runtime (§9). The Public World's publication philosophy and the
  publisher-selected placement (N-2-C; extended by C-1 to every Public content type: directly written topics, "Publish
  from QANDEEL" topics and Replay videos) are recorded in the Public World's own amendment,
  [`PUB-SEL-01`](QANDEEL_S8B-07_PUBLIC_WORLD_USER_SELECTED_PUBLICATION_CONTROLLED_AMENDMENT_v1.0.md), not here;
- every other part of A-3.

**Sources:**
- the Product Owner's "S8B-07 CP2-B — FINAL PO PRODUCT DECISIONS", "FINAL PO RESOLUTIONS Q-1 THROUGH Q-5" and "FINAL PO
  RESOLUTIONS N-1 THROUGH N-5";
- the "MANDATORY STAGE 9 CONTINUITY AND NON-REGRESSION ADDENDUM" (all 2026-11-30);
- the [S8B-07 record](../../../e2e/QANDEEL_S8B_07_ORIGINAL_AUDIO_REPLAY_RECORD_v1.md) §23.19 – §23.22.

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

## 7.2 When an alias became known: positive evidence for every Session (corrected by N-1 … N-5 §6.1)

The earlier draft treated "this Session has no bound" as proof that the alias came first, and it left one window
uncovered: a Session created, with its first message committed, inside the alias transaction. Both are removed. An alias
is shown only on **positive evidence**, and the evidence is complete by construction.

The renaming function `set_conversation_thread_alias_v1` (`0198`) keeps its signature, outputs, grants, ledger and
refusal codes. It is replaced forward in `0208`, with one change to Session creation. There are three parts.

1. **The person's naming lock.** One transaction-scoped advisory lock per person, keyed by the person's id under a
   lock class declared for this purpose.
   - The alias function takes it **exclusively**, before it reads or locks anything else.
   - Creating a Session takes it **shared**.
   - Nothing else takes it. A semantic commit never touches it. Two Sessions of the same person never wait for each
     other, and nobody else is ever involved.
2. **The Session baseline, written by Session creation.** The existing clock-provisioning trigger
   (`provision_session_semantic_clock_v1`, `0065`) is replaced forward. Under the shared naming lock, it also records the
   person's highest committed alias id at that instant: `alias_high_water`, or none if there is no alias. This is an
   append-only, owner-scoped row with no content.
3. **The alias bound, written by the alias.** Under the exclusive naming lock, the alias function takes `FOR SHARE`, in
   ascending Session order, on every semantic clock of the caller (`session_semantic_clocks`, `0065`). It then records
   each Session's committed position, `known_after_sp` (none when the Session has no committed moment yet). This is an
   append-only child row of the alias, owner-scoped, with no content.

**Why every (alias, Session) pair has exactly one piece of evidence.** The naming lock orders every Session creation
against every alias of the same person:
- A Session created before the alias committed is visible to the alias's next statement under `READ COMMITTED`, so it
  receives a bound.
- A Session created after the alias committed sees the alias in its baseline.

A person's alias ids grow in commit order, because each alias is inserted and committed under the exclusive lock.

Because the clocks are held `FOR SHARE` until the alias commits:
- every moment of S at a position above its bound committed after the alias;
- every moment at or below the bound committed before the alias.

**The rule at Thread T, Session S, position p.** An alias e of T is known at p **only when** one of these holds:
- S has a baseline with `alias_high_water ≥ e.id`, so e was known before S began; or
- a bound (e, S) exists, and either it has no position or `p > known_after_sp`.

In every other case e is **not known at p**. A missing row is never read as evidence. The name is the newest alias known
at p; otherwise the grounding wording, once T is established; otherwise no name.

**Isolation.** The API calls the function under PostgreSQL's default `READ COMMITTED`; no caller overrides it. The
function refuses any other isolation level, so it can never miss a visible Session. A miss could in any case only leave a
moment unnamed. It could never show a name early.

**Cost and concurrency.**
- The lock is per person. Other people's conversations never wait.
- The same person's semantic commits wait at most for one alias transaction: one ledger row plus one bound per Session.
  This is measured at implementation.
- **Lock order:** the naming lock, then the clocks in ascending order.
  - Session creation takes only the shared naming lock, before its clock exists.
  - A semantic writer holds only its own clock.
- **No conversation transaction can become a deadlock victim.** The alias function runs with a `lock_timeout` below
  `deadlock_timeout`, set in the function's own `SET` clause. In any wait cycle, the rename gives way first with a
  retryable `55P03`. The API retries it a bounded number of times and then answers busy. The conversation's transaction
  proceeds.
- The implementation audits every transaction that inserts a Session for an earlier clock lock in that same
  transaction. A stress test proves there is no deadlock and no early name.

## 7.3 Evidence classes, and existing data

The historical-name function returns `{text, source, evidence}`, and the wire carries `{text, source}` only. `evidence`
is one of:
- `BASELINE`: the alias was known before the Session began.
- `BOUND`: the alias was known after a proven position in the Session.
- `GROUNDING_RESOLUTION`: the immutable resolution that established the Thread.
- `NONE`: no known name.

Existing data:
- **An alias written before `0208`, in a Session created after `0208`:** the baseline proves it is older than the Session.
  It is shown, with evidence `BASELINE`.
- **An alias written before `0208`, in a Session created before `0208`:** there is no bound and no baseline, so its time
  against that Session's moments cannot be proven. It is never shown. The moment falls back to the grounding wording, or
  to no name. This is the explicit "old name, no temporal evidence" class.
- **An alias written after `0208`, in a Session created before `0208`:** it has a bound, so it is shown after that bound.

No `0198` alias is hosted (`0197` – `0200` are not hosted), so no production row falls in the "no evidence" class. The
grounding wording needs no new evidence: it comes from immutable resolutions bounded by the establishing position
(`0198:148-158`, `0066:354-355`).

## 7.4 The player, the preview and the export carry the same names

A name is a pure function of append-only evidence fixed when that evidence committed. A rename after a Session has ended
gets a bound at the Session's sealed end, so it never appears anywhere in that Session's Replay. Renaming between preview
and export therefore changes nothing. The video is rendered from the same scene the player shows.

A source change between preview and export, such as a Thread or an account erased, is handled by the existing
source-availability rules. It never silently alters a name. The plan proves equality three ways:
- the same names in the player's frames, the preview's and the exported file's frames, by test;
- on HONOR (V-b);
- across a rename made between preview and export.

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
| Moderation | `MODERATION_ALLOW`, basis: no Replay moderation is added (D-3) | `MODERATION_ALLOW`, basis: delegated to the shared Public publication seam, evaluated inside the same commit; its refusal rolls the whole publish back (§9). That seam stays closed in CP2-B (N-1-B) |
| Safety | `SAFETY_ALLOW`, basis: **policy** (Q-2) | `SAFETY_ALLOW`, basis: delegated to the shared Public path, as for moderation (§9) |

The Q-2 policy basis states the semantics exactly. Saving and sharing one's own Personal conversation needs no further
content-safety evaluation, so no runtime, model cost, acknowledgement or human review is added. **The basis does not claim
that any Safety evaluation took place, during the call or after it.**

Ownership, isolation, authorization, privacy and file security stay in full.

Every dimension's answer and basis is written into the authorization, as I-06C already does.

# 9. Public World publishing (Q-3, N-1-B, N-2-C)

PUBLISH uses the shared Public path and nothing else. The Replay bridge calls `publish_public_experience_v1`, and the
Public rules decide: the Public CW2-08 seam `resolve_public_publication_prerequisites_v1`, the audience gate,
continuing eligibility and serving.

Replay gets no exception from the Public World's rules and no publishing system of its own. Production publishing is not
opened.

**N-1-B: no `PUB-GATE` in CP2-B.** CP2-B completes Replay's side and proves the real path as far as the closed Public gate.
It does this without bypassing the gate and without replacing any function body. It proves each of these:
1. the authorization is correct;
2. the PUBLISH package is prepared;
3. the file is intact: the same sha256 as the other destinations, sanitized and unaltered;
4. the upload and the attachment follow the approved lifecycle;
5. the path reaches the Public publication gate;
6. the gate refuses correctly while closed, and the publish transaction rolls back in full;
7. rollback and cleanup leave nothing behind: the attached object is withdrawn by the approved path and its key is
   erased (`DELETE → HEAD 404`), every row ends in a terminal state, and no row or file is orphaned.

**Moved to Stage 9 by the Product Owner (`QAN-BL-REPLAY-S9-01`), and never PASS before it is proven:**
- implementing `PUB-GATE`;
- `PUBLISHED` through the shared Public path;
- viewing the video from another account;
- withdrawal after a real publication;
- integration with Safety, moderation, entitlement and launch.

Publishing stays inside the product's scope. It is not an optional improvement.

**N-2-C: where a video is published.** The Public World is a world of topics, ideas and interests, not a social network of
people. The person chooses the idea cluster in which their Replay video is published, and other people discover and watch
it through that cluster. No profile page, no public list of a person's posts, no path into another person's Personal or
Shared World, no new channel of personal contact, and no disclosure beyond what the person chose to publish.

This is recorded in the Public World's own contract,
[`PUB-SEL-01`](QANDEEL_S8B-07_PUBLIC_WORLD_USER_SELECTED_PUBLICATION_CONTROLLED_AMENDMENT_v1.0.md). By the Product Owner's
C-1 (2026-11-30) it governs every Public content type alike, not Replay videos alone: the person chooses the visible idea
cluster, QANDEEL may suggest one, and QANDEEL's semantic engine may organize only inside the chosen cluster. Choosing the
cluster, listing the video in it, discovery and viewing are completed in Stage 9. CP2-B builds no placement, no profile surface and
no interim personal page.

**G-2, as re-scoped by N-1-B and N-2-C (`QAN-BL-REPLAY-PUB-01`):**
- **The Replay-side part, in CP2-B:** the serving rule, re-checked on every range and every 5 s while streaming;
  withdrawal stopping service at once; the audience binding to Public viewers (`REGISTERED`, through the existing I-05A
  gate). Proven as far as the closed gate.
- **The Public-side part, in Stage 9:** the publisher-chosen cluster, discovery inside it, viewing from another account,
  and withdrawal after a real publication.

G-2 and `QAN-BL-REPLAY-PUB-01` stay open until both parts meet their scope.

**Acceptance is split (AC-R3).**
- **AC-R3a, engineering acceptance in CP2-B:** saving and sharing are proven in full. Publishing is proven up to and
  including the correct refusal at the closed gate, with rollback and cleanup.
- **AC-R3b, integrated production acceptance in Stage 9:** `PUBLISHED`, viewing from another account through the chosen
  cluster, withdrawal after publication, and the Safety and moderation integration. It stays NOT TESTED until then.

AC-R3a is never reported as publishing being complete. Local engineering acceptance is never release authorization.

# 10. Account erasure (Q-4 = E-1, widened by N-3-B; Replay-scoped)

The Replay erasure module covers every Replay-distribution row of the account:
- packages, prepare and reconciliation commands;
- required approvers, approvals and authorizations;
- delivery evidence;
- working copies;
- fingerprints;
- uploads in progress or stopped;
- public media objects, their keys (due at once in the erasure ledger) and their serving rights.

**N-3-B: the Public-side rows that the Replay bridge itself created** are covered too. These are:
- the Experience that the bridge started for a Replay PUBLISH;
- that Experience's draft, review-ready and prepare commands;
- the publication, if one exists.

Making, saving, sharing or preparing to publish a video must not leave a lasting block on account erasure.

**The Public Identity.** It is analysed, not ignored:
- **Created by the Replay bridge and used by nothing else:** if, after the rows above are removed, no independent Public
  row depends on it, it is erased with them.
- **Used by any independent Public activity:** it is kept. This covers an identity that existed before the bridge, and
  one that was later used for a written topic, a discussion or a relation. It then belongs to `QAN-BL-ACCT-01`, and any
  remaining `BLOCKED` comes from that independent Public data, not from Replay.

The basis is each Experience's link to its Replay distribution package. If the existing link is not enough to prove that
a row was created by the bridge, `0208` records a Replay-owned provenance row at preparation.

Public tables are append-only. If removing a bridge-created row needs a change to the Public World's own erasure
contract beyond those rows, the implementation stops and reports it. Independent Public data and another person's data
are never touched.

A published Replay video is withdrawn by the approved withdrawal path. Afterwards, no orphaned right or object remains,
and no other person's data is touched.

Files the person already saved on their phone or shared outside the app are not touched.

This removes the erasure block that Replay itself causes. It does not claim project-wide account erasure is closed.
`QAN-BL-ACCT-01`, `QAN-BL-ACCT-03` and `ACCT-DEL-02` keep their approved scope and owners, and project-wide erasure stays
with Stage 9.

# 11. Stage 9 continuity (the PO's mandatory addendum; N-1 … N-5)

Stage 9 must integrate Replay without rebuilding it. Stage 9 may not close, and production launch may not be approved,
while any deferred Replay function is incomplete or any approved Replay function has regressed. The obligations, the
closure gate and their owners are recorded in `QAN-BL-REPLAY-S9-01`, which references the existing items and duplicates
none. N-1 … N-5 add or sharpen these obligations:
- `PUB-GATE`;
- proving a real publication;
- publication in a publisher-chosen idea cluster, with discovery and viewing there;
- no public personal pages, and no path into another person's worlds;
- completing account erasure;
- **unified Credits (N-4):** Replay joins the unified Credit balance in Stage 9. D-3 bars inventing commercial terms or
  usage limits in CP2-B; it does not cancel that decision. The real resource consumption and cost of every Replay stage
  stays measured. No price, quota or limit is set without the Product Owner, and no Credits are implemented now;
- Safety and moderation;
- live-call priority and operational isolation;
- the integrated regression set.

**`QANDEEL-REAL-EXPERIENCE-01` (N-5)** is the Product Owner's own real call with QANDEEL, followed by its Replay. It is a
mandatory product-acceptance milestone, not an engineering task. It comes after Replay is complete in its approved scope
and before production launch. It is not deferred past Stage 9 because public publishing is. It is registered in the
Project Map, and it is never PASS before it happens.

# 12. Live-call priority (N-1 … N-5 §6.2)

The existing rules are kept and stated case by case:
1. **Starting Replay, an export or an upload during a live call:** refused with `LIVE_CALL_ACTIVE`. Nothing is created.
2. **A new call during video production:** the call cancels the export (D-5). Every intermediate file is deleted, and
   nothing half-made is kept. The call is not delayed.
3. **A new call during an upload:** the call stops the upload. The heartbeat is refused, and the attempt ends
   `INTERRUPTED`. The partial object is cleaned up by the approved path, and no publish begins during the call. The call
   is not delayed.

Local proofs of these cases are engineering evidence of the affected behaviour only. A simulated or local call is never
counted as a real call. Real concurrent-call evidence and production isolation of the Replay pool remain mandatory before
launch (`QAN-BL-REPLAY-S9-01` A-8 / A-9).

# 13. What does not change

Unchanged:
- COSMOS, the audio engine, the Video Writer, the MP4 sanitizer and the Replay Player;
- the proven CP2-B delivery services;
- CW2-08 §19 (nothing substitutes for a human's distribution consent);
- CW2-08A;
- live-call priority (INFRA-07-01), stated in §12;
- the physical-iPhone requirement before production.

No quality is lowered, and no test or timeout is weakened.
