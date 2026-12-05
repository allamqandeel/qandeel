# QANDEEL LIVE-KNOWLEDGE-MOTION-01 — Living Knowledge Formation & Truthful Visual Motion: Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PROVISIONAL — PRODUCT OWNER AUTHORIZED FOR ISOLATED LOCAL IMPLEMENTATION
(Execution Contract v1.0, 2026-12-02) — IMPLEMENTED LOCALLY (mobile only) — INTEGRATED ON `main` `62cd3c7a`
(MAP-RECOVERY-01, PR #424, MERGED) — HONOR ALI-NX1 PROOF RUN ON THE PROVISIONAL CANDIDATE `eb9180bc` (2026-12-03) —
FINAL CORRECTION & COMPLETION AUTHORIZATION (Product Owner, 2026-12-03): D-MOTION-01 APPROVED, D-MOTION-02 APPROVED
(LIMITED), D-MOTION-03 DISPOSED — BOUNDED FINAL COMPLETION (Product Owner, 2026-12-03): FINAL CANDIDATE, the head of its pull
request — NOT MERGED — NOT EFFECTIVE`. It binds only when the LIVE-KNOWLEDGE-MOTION-01 pull request merges on the
Product Owner's explicit authorization (MAP-RECOVERY-01, on which it depends, merged as `62cd3c7a`). Until then every provision it names stays in force as written, and no tombstone is altered.

**Final Correction (2026-12-03).** The Product Owner's decisions are written into the clauses they change:
- **D-MOTION-01 (approved):** knowledge added to an existing topic is shown at the WORLD rung as positive growth, not as
  the correction's dimming (K-2 case 2, M-1 GROW, M-3).
- **D-MOTION-02 (approved, limited):** «all my topics now» (CURRENT) stays fresh while it is shown, with no motion (§4a).
- **D-MOTION-03:** the coordinated formation is sufficient; no independent Meaning Ignition is claimed (M-4).
- **K-1.2 relations:** the `0211` read carries no revision of its own; how a pair read at the same revision is treated
  is now stated (K-1.4).

**Task:** `LIVE-KNOWLEDGE-MOTION-01 — Living Knowledge Formation & Truthful Visual Motion`, backlog `QAN-BL-MOT-05`
(`HIGH`, production-release blocker), `RECOVERY-01` Task 4. **Implementation and evidence:** the
[LIVE-KNOWLEDGE-MOTION-01 record](../../../e2e/QANDEEL_LIVE_KNOWLEDGE_MOTION_01_RECORD_v1.md).

---

## 1. Principle

The live Personal map shows QANDEEL's understanding forming — only when, and only because, knowledge was committed — as a
short, local, interruptible resolve of exactly the marks that changed. Nothing here adds a migration, an API, a read, an
LLM call, a prompt, a threshold, a classifier, a guard, a second renderer, a second camera or a second engine. The
change is read from what the ONE projection cache already holds, and drawn by the ONE COSMOS stage. Shared, Public,
Replay and the «all my topics» (CURRENT) mode are given no motion; CURRENT is kept fresh (§4a).

## 2. The authority of a knowledge change (WP-1)

### K-1 — What counts as committed knowledge

1. A disclosure of the **open head** (`tc === liveHead`, not sealed) carries the server's revision
   (`HistoricalRevision.liveHead`, `HistoricalRevision.worldVersion`; T-03C: "authoritative inputs only … the open head
   evolves with them"). Two open-head disclosures of the same Session, read while the canonical state FOLLOWS the Live
   Head without a break (K-3), differ only because knowledge was committed between their revisions: a conversational
   unit (the Live Head) or a semantic event (the World Semantic Clock).
2. **This re-reads, and narrows, the premise of T-12 §8** ("the difference between two disclosures is a function of
   which `TC`s were asked for, which is the reader navigating"). Under `FOLLOW_LIVE` the `TC` is not reader-chosen: it is
   the Live Head. A difference between disclosures at DIFFERENT, reader-chosen positions remains navigation and is never
   read here (K-3.2). Every other part of T-12 §8 stands; the `QAN-BL-MOT-01` tombstone is not altered (§5).
3. The facts compared, per family, each only with its own last observation and only forward in revision order
   (`(liveHead, worldVersion)` lexicographic):
   - **WORLD:** the disclosed topics (with `establishedInSession` / `establishedSp`) and the `0210` / `0211` relations;
   - **THREAD:** the Thread↔Reading appearances (`bindingId`, `current`);
   - **ANALYTICAL_OBJECT:** each Reading's `versionAtTc` and `statusAtTc` (its words are not compared).
   A family's first sight is learned, not announced (a deeper rung read for the first time is a depth change).
4. **Relations at one revision (Final Correction, K-1.2).** A relation is written by `0210`
   (`server_record_thread_semantic_knowledge_v1`) after the canonical commit, at the conversational position it
   understood, and advances neither the Live Head nor the World Semantic Clock. The `0211` read
   (`server_read_thread_relations_v1`) returns the current pairs at the position, without the order of each pair's own
   record. So two open-head reads at the SAME `(liveHead, worldVersion)` can differ in their relations only because
   the second read is later, not because knowledge was committed between them. Therefore:
   - a pair or a kind first seen at a revision already observed is **learned silently** (no motion), and it is the
     baseline for the next revision;
   - a pair missing from such a read is **not a withdrawal** (a withdrawal is stated only at a later revision);
   - only a change between two DIFFERENT revisions animates.

   The residual limits are recorded, not hidden:
   - a relation that reaches no same-revision read first animates at the next commit, so it can play one commit late;
   - a relation understood in ANOTHER Session becomes visible at the next position (`0211`'s position law), and if both
     of its topics are already shown it is drawn as a new relationship there. That is truthful to the position law, but
     not to the order of its own record;
   - a withdrawal written at an already observed revision is stated at the next revision;
   - a relation whose write lands between two reads of one revision is first seen at that already observed revision, so
     it is learned silently and **does not animate at all** (HONOR: the §9 performance run, arrival 4; the
     [record](../../../e2e/QANDEEL_LIVE_KNOWLEDGE_MOTION_01_RECORD_v1.md) §11.8). Its later correction or withdrawal is
     still stated.

   **The minimum authoritative distinction** that would remove these limits is a commit order for relation changes:
   either the `0211` read returns each pair's latest record order, or the `0210` writer advances the World Semantic
   Clock. Both need a migration. **Neither is made or authorized here**; it is for the Product Owner.

   *Decided and amended by `CROSS-TOPIC-KNOWLEDGE-LINKS-01` (the Product Owner's D-CTKL-02, option S2, 2026-12-03; migration
   `0213`; binds only when its pull request merges; [amendment](QANDEEL_CROSS_TOPIC_KNOWLEDGE_LINKS_01_CONTROLLED_AMENDMENT_v1.0.md)
   C-2 and §3): the `0210` writer advances the World Semantic Clock and stamps each record with its disclosure anchor, so
   every relation change has its own revision; the four residual limits above are expected to fall, their withdrawal
   confirmed only by CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2's integrated evidence (the Product Owner's CP-1 Conditional
   Acceptance, 2026-12-03). The same-revision rule stays as written; it is expected never to be reached for relations.*

### K-2 — The eight cases (the contract's WP-1)

| # | Case | The change | Its treatment |
|---|---|---|---|
| 1 | A new topic | a topic new at a later revision, established in THIS Session | the topic RESOLVES |
| 2 | New knowledge in an existing topic | an appearance new at a later revision | the Reading RESOLVES from its host; at the WORLD rung the host GROWS (host indication only; D-MOTION-01) |
| 3 | A semantic correction | a Reading's version or status changed; an appearance stopped / became current | each appearance of that Reading REVISES; at the WORLD rung its host REVISES |
| 4 | A new relationship | a pair new in the relations | the strand RESOLVES |
| 5 | A relationship whose kind or direction changed | the same pair, another kind | the strand REVISES |
| 6 | A withdrawn relationship | the pair gone while BOTH topics are still disclosed | the strand is removed at once; both topics REVISE |
| 7 | Existing knowledge newly visible | a topic new to the read but NOT established in this Session, and the relations it brings | none (it appears with the stage) |
| 8 | A presentation-only update | nothing compared changed | none |

A topic or an appearance that DISAPPEARS (a refusal, a revoked authorization, a privacy deletion) is not a change of
knowledge: it is gone from the next drawing at once and is never animated. A relation whose topic left the read is not
a withdrawal. A rename changes no compared fact. A relation pair new to the read is a new relationship (case 4) only
when both of its topics were already shown, or one of them is established now (case 1); otherwise it arrives with
existing knowledge (case 7).

### K-3 — Continuity: what never produces motion

1. The owner observes only the held open-head disclosures at `(session, LH, depth)` for every depth, the plain read
   (never an inspected one), and fetches nothing for this.
2. **Any break in the live presence** starts the observation again from nothing, and nothing held at the break can ever
   become the next baseline: leaving `FOLLOW_LIVE` (a pin, a historical position), another Session, the app leaving the
   foreground (`IntegrationSessionRuntime.foreground`, the entry's ONE signal, now exposed; no second listener), a live
   delivery that failed (`liveDriver.getStatus().consecutiveFailures > 0`, which covers its recovery catch-up), and the
   owner's own creation (a mount, a restart, a return to the Map).
3. So these never produce motion: load, restart, reconnect, refresh, a duplicate or older revision, historical
   navigation, a revisit, a depth change, a pan (a projection request has no viewport), a rename, and a message that
   changed no compared fact.
4. **Known limitation (recorded, not hidden):** after a break, the first open-head read is a baseline. A change committed
   in the very first revision after a return is therefore shown without motion. This is the price of never playing a
   backlog.

## 3. The motion (WP-2 – WP-5)

### M-1 — Treatments

| Treatment | Look | Duration | Reduced Motion |
|---|---|---|---|
| RESOLVE (a mark forms) | opacity 0 → 1, scale 0.92 → 1 about its centre, ease-out cubic (the COSMOS settle's own curve); a Reading travels out from its host along its own tether, whose line fades in place without moving | 320 ms (`SETTLE_MS`) | opacity only, 140 ms (T-10 §7) |
| REVISE (what a mark states changed) | one pass: opacity `1 − 0.55·sin(πp)`, scale `1 − 0.05·sin(πp)`; returns exactly to rest | 420 ms | opacity only, 280 ms |
| GROW (a topic gained knowledge; D-MOTION-01) | one pass of the mark's OWN light: its own drawing is laid over itself once more at opacity `0.5·sin(πp)` (the stars are additive, so only that mark brightens); opacity, scale, position and colour stay at rest; returns exactly to rest | 420 ms | the same pass (it never moves or scales), 280 ms |

GROW adds no layer, halo, colour or count: the brightening is the mark's own material, at one fixed amount, whatever was
added. It is never used for a correction.

A strand (a relation) changes opacity only. A topic's name fades in with its forming topic (opacity only). Nothing
overshoots, repeats, pulses, loops, staggers or travels the camera: every item of one delivery begins on the same
frame. All motion is sub-second.

### M-2 — Where it is drawn

1. The stage records, for the marks it is asked to track, where each one's own drawing lands (`StageLayer.spans`); the
   stage's digest and everything it draws are unchanged.
2. The canvas prepares exactly the marks still playing in their own atlas draw and hairline paths, and resolves them on
   the UI thread from a motion clock that the existing frame callback advances only while an item plays. The camera's
   values are never read or written.
3. When the clock reaches the end of what was registered, the marks are handed back to their rung's shared drawing. A
   hairline in a path of its own ADDS where it runs along a hairline of the same set, which one shared path unites. So
   the rung at rest is exactly the rung drawn without motion (pixel-identical, proven).
4. An item already present when the canvas mounts is never played.

### M-3 — Depths (WP-3)

At the WORLD rung (FAR) a topic gives a host indication only, with no count and no intensity side channel:
- it **GROWS** once when knowledge was added to it (K-2 case 2);
- it **REVISES** once when what it holds was corrected or withdrawn (K-2 case 3), so a correction is never shown as
  growth, and growth is never shown as dimming. From the THREAD rung on (MID, NEAR, ANALYTICAL), the Reading itself resolves or
revises, drawn at each depth exactly as the stage already draws it.

### M-4 — Meaning Ignition (WP-5)

The formation of knowledge is expressed through the coordinated arrival above: a topic, its Readings and its relation
resolve together, on the frame they are committed. **Disposition (D-MOTION-03, Product Owner, 2026-12-03):** the coordinated formation is sufficient; A07 may be accepted
with this limitation preserved, and no independent Meaning Ignition is claimed. **A distinct significance trigger remains
unsupported.** Nothing
authoritative distinguishes a "significant" crystallization from any other committed change, and inventing one would
require a classification, which this contract forbids. This is reported as a limitation.

### M-5 — Bounds

The owner retains at most 24 items (`KNOWLEDGE_MOTION_RETAINED`), newest last; one treatment per mark (RESOLVE over
REVISE, a full REVISE over a host-only one, any REVISE over a GROW). Items are numbered from ONE process-wide sequence, so an owner re-created
over the same view continues it and a number the canvas already holds is never played again. The canvas has 32
playback slots. Nothing polls and nothing schedules a timer.

## 4a. «All my topics now» stays fresh (D-MOTION-02, limited)

1. While CURRENT is shown, the Personal Map re-reads it through its ONE controller (`currentWorld.refresh()`) when an
   authoritative open-head disclosure of the Session arrives whose knowledge (its topics, with their names, and its
   relations, with their kinds) differs from the last one seen. That includes a semantic revision that does not
   advance the Live Head. A disclosure already seen, or one with the same knowledge, reads nothing.
2. The controller keeps one read in flight. A refresh asked while it runs is coalesced into ONE further read when it
   lands, so the latest state is never lost and an older response never replaces a newer one.
3. While a read is pending, the last valid drawing stays; the camera, depth, selection and inspection are kept. A
   removal reaches the picture with the read that states it.
4. There is no polling, timer, endpoint, migration, cache, semantic authority or LLM call, and CURRENT has **no motion**
   (not authorized: motion in CURRENT, five depths in CURRENT, camera choreography, a redesign).

## 4. What stays unchanged

- **COSMOS D-5 / P8:** the COSMOS settle and camera keep precedence; the camera stays the person's (no auto-recenter, no
  auto-zoom).
- **P9:** its meaning (a membership transition distinct from viewport entry) is now computed for the Personal live map
  by K-1 – K-3. The old choreography (`motion/presence/DisclosureArrival`) is not reintroduced.
- **B-11:** the drift stays paused during a call; knowledge motion is not ambient.
- **CA-Z1, R-1 – R-6 of MAP-RECOVERY-01:** unchanged.
- **Replay:** keeps its own authority over historical motion.
- **Shared and Public:** unchanged (the canvas gives them no motion).
- **D2 and D3 (pending Product Owner dispositions):** the relation-kind copy is unchanged, and `QAN-BL-VIS-04` is not
  re-owned or closed.

## 5. Amended and not amended

| Provision | Disposition |
|---|---|
| T-12 §8 (`QAN-BL-MOT-01`) premise "the difference between two disclosures is navigation" | narrowed by K-1.2 for open-head disclosures under unbroken `FOLLOW_LIVE`; **the tombstone is not altered**, and no "Meaning Ignition cue" (a significance cue) ships |
| T-10 §8 deferral (M5) | answered for formation by K-1 – K-3; a distinct significance trigger stays unsupported (M-4) |
| T-10 §5 Q-timings (M3 ≤ 220 ms) | superseded for the COSMOS presentation by D-5; the resolve uses the COSMOS settle's 320 ms and the revision 420 ms (both sub-second) |
| T-10 §11 rejected patterns | all still refused: no breath, no ripple, no stagger, no repeat, no tether tension (the tether never moves), no camera arc |
| COSMOS P9 `newlyDisclosed` | computed (K-1 – K-3) for the Personal live map |
| `IntegrationSessionRuntime` | gains `foreground` (the entry's existing signal) |
