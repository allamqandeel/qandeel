# QANDEEL MAP-RECOVERY-01 — Living Knowledge Map & Historical Replay Fidelity: Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (MAP-RECOVERY-01, 2026-12-02; Final Correction &
Completion Authorization, 2026-12-02) — IMPLEMENTED (R-1 – R-4 mobile only; R-5 one forward migration 0211 and one
additive API read; R-6 mobile only) — NOT MERGED — NOT EFFECTIVE`. It binds only when the MAP-RECOVERY-01 pull request
merges on the Product Owner's explicit authorization. Until then the provisions it names stay in force as written.

**Task:** `MAP-RECOVERY-01 — Living Knowledge Map & Historical Replay Fidelity`, the third task of the Product Owner's
`RECOVERY-01` roadmap, with the `QANDEEL-REAL-EXPERIENCE-01` evidence (P13, P14 (iii), P15 and the Product Owner's
exported-video observation). **Implementation and evidence:** the
[MAP-RECOVERY-01 record](../../../e2e/QANDEEL_MAP_RECOVERY_01_RECORD_v1.md).

---

## 1. Principle

Restore what was accepted, correct what was demonstrated, reuse what exists. Every rule below is a correction inside an
existing owner (the Personal COSMOS owners, the ONE projection coordinator, the ONE alias seam, the ONE Replay camera
plan). There is no second camera, map, Replay engine, name registry or renderer, no new artwork, no new guard, no new
eligibility restriction and no change to disclosure, privacy, entitlement, inspection or chronology. Shared and Public
are unchanged.

## 2. Rules

### R-1 — A pinch toward a topic stays on that topic (M1; QRE-01 P13 C-4a, C-5)

Amends the COSMOS Production Integration Contract §18 (Personal target centring, ACCEPTED 2026-11-16) in one point: what
counts as "an identifiable, authorised element" under a pinch.
1. A pinch's target is, in order: (a) a body whose core covers the fingers (two cores: none, as before); (b) the topic
   whose drawn name is under the fingers (`labelBodyAt`, the same seam a tap already uses); (c) the one body whose
   drawn light covers the fingers (a Thread's nebula, a Reading's fibre; `lightReachOf`), nearest relative to its reach,
   an exact tie being none. It is measured at rest: the view hands the owner the released pinch already brought back to
   the rung's own scale about the fingers (`CosmosWorldView`, unchanged), so how far the fingers spread changes nothing.
2. Beyond every body's light the step stays exactly finger-anchored (CA-Z1). The §18.5 D row ("empty space, outside every
   78 px hit: no target invented") holds as "outside every body's drawn light".
3. The same rule serves the «all my topics» (CURRENT) mode, which had no centring (C-5), through the field owner's
   optional `centring` option. Shared and Public pass no option and are unchanged.
4. Unchanged: focal tracking, the Android one-finger update ignored, pan not competing with an active pinch,
   magnification presentation-only, one canonical step at release (`zoomSemanticStep`), double-tap, Back, Overview.

### R-2 — The map stays while QANDEEL keeps analysing (M2; QRE-01 P13 C-4b, P14 (iii))

1. While a rung's read for the viewpoint is on its way (a Live Head advance moved the viewpoint, or a newer revision
   dropped the open head), the rung keeps drawing the last disclosure it HELD for that Session at the same or an
   earlier position — never a later one (no hindsight), never once that read is refused or answered. Presentation only:
   nothing is inspected or acted on from a carried drawing.
2. A rung the viewpoint held and then lost is asked once more, on that loss. A read that ended without an answer is not
   retried here; nothing polls.
3. A Live Focus transition the live driver already delivers, at an unchanged Live Head while the map follows it,
   re-reads the held open-head disclosure of the viewpoint (QANDEEL's analysis of the latest message lands after the
   message). A sealed position is never re-read.
4. The camera, the inspected topic and the depth are not reset by any of these.

### R-3 — One propagation of a topic's name (M4; QRE-01 P15)

1. The name precedence is the server's (`USER_ALIAS > QANDEEL_NAME > GROUNDING_WORDING > NONE`, `0210`), never a client
   echo. QANDEEL's name is said as «اسم اقترحه قنديل» / "Suggested by QANDEEL" (INTEL-RECOVERY-01 D3, CLOSED copy).
2. A kept rename, in either Personal mode, re-reads every rung of the Session viewpoint and its inspected read, forgets
   every disclosure held at another position of that Session (a name is current, not positional), and re-reads the
   current world. A refused rename changes nothing.
3. The conversation title (the catalog, `0197`) and a topic's name (`0198`) stay distinct; one never renames the other.
4. Historical Replay is not read from the live cache and keeps each name as it stood at its moment (`0208` / `0210`).

### R-4 — The Replay camera shows a rename and a return (M5; the Product Owner's exported-video observation)

Amends the Replay camera plan (REPLAY-COSMOS-01, vocabulary PROPOSED under VG-CP2A) to `camera-plan/v1.1`, inside its
existing shot vocabulary:
1. A step that establishes no topic but RENAMES one (its name as the Replay disclosed it at that moment changed), or
   REOPENS one (its Session lifecycle at that moment became `ESTABLISHED_REOPENED`, `0070` / `0194`), is an
   `APPROACH_TOPIC` to that topic, unless the camera is already aimed at it or that step's connection is revealed on it.
2. Every other rule of the plan is unchanged: a shot never starts before its step's disclosure, the camera holds between
   shots, the app and the video share the ONE plan, and a seek draws what playing draws.
3. The Replay's live focus is not read (the S7-03 guard stays as written); the stage gains only the historical
   lifecycle fact it already decoded.

### R-5 — Established topic relations are shown (FIX-2; the Product Owner's D1, 2026-12-02; `QAN-BL-VIS-03`)

Amends the accepted Personal COSMOS rule "no free relations" in one point, narrowly: a relation is drawn only when it is
an ESTABLISHED relation of the canonical ledger (`conversation_thread_semantic_relations`, `0210`, unmodified).
1. **Source.** The kinds `PART_OF`, `CONTAINS` and `RELATED`; a `NOT_RELATED` record withdraws the pair. At a position the
   latest record per pair wins (`server_read_thread_relations_v1`, `0210`, which stays server-only). No second ledger, no
   inferred, scored, similar or LLM-made relation, and no new LLM call.
2. **Disclosure (`0211`, forward-only).** Two owner-scoped reads, `SECURITY DEFINER` over `auth.uid()`, executable by
   `authenticated` only: `get_my_thread_relations_v1(session, tc)` — with both NULL, the relations among the caller's own
   topics that have a committed Home (the current world, as `0199`); with both given, among the topics the historical
   projection discloses at that position, inheriting its authorization and position refusals (`get_session_historical_
   projection_v1`); and `read_my_replay_moment_analysis_v3` — the `v2` answer plus `thread_relations` among that
   analysis's topics at its TC, `null` whenever the analysis is not available. An endpoint the read did not disclose is
   never named; a relation becomes known at a position by the same rule as the reader (same Session: its committed SP;
   another Session: the commit instant).
3. **Wire.** The WORLD rung carries `relations: [{a, b, kind}]` (a < b, one record per pair, both endpoints disclosed, a
   closed kind); the API mapper and both mobile decoders refuse the whole answer otherwise. The projection's `v2` row
   shape is unchanged (the relations are their own read).
4. **Drawing.** The existing COSMOS strand (the same soft-wide / fine-bright stroke, in the first topic's dye) joins the
   two topics' Homes on every rung where both are drawn, with no focus needed and no re-layout, no new artwork, graph or
   hierarchy. The current map shows the relations as they are now; Replay shows them as known at each moment's
   analysis (never backwards). A focused or inspected topic states its relations as accessible names (screen-reader
   text, as S5-03C's; no new text is drawn) with the approved S5-03C words («علاقة مع {0}» / "Relation with {0}"), named
   by the other topic as served (its family word when unnamed). Shared and Public field worlds are unchanged.

### R-6 — The Replay camera frames a relation change (FIX-4; the Product Owner's D4, 2026-12-02)

Amends the Replay camera plan to `camera-plan/v1.2`, inside its existing shot vocabulary: a step at which a relation
between two drawn topics is understood, corrected (its kind changed) or withdrawn is a `REVEAL_CONNECTION` framing every
topic of those relations together, after that step's own topic or rename shot. Segments are sequential (a shot starts at
`max(its disclosure, the previous shot's end)`), so close-together events are delayed, never dropped; no timer, no
anticipation. Every R-4 rule (new topic, return, new knowledge, historical rename, closing overview) is unchanged.

## 3. Not amended (recorded so no reader infers otherwise)

- **Kind-specific relation words.** R-5 reuses the approved S5-03C words only; words that name the kind («جزء من» /
  "Part of", «يشمل» / "Includes") are a Copy Gate proposal in the record (§11), NOT implemented and not approved.
- **Close-up framing** in Replay: an `APPROACH_TOPIC` frames one topic at MID, so other known topics may be outside the
  frame until the next framing shot. That is the accepted shot design; R-4 changes only when a shot happens.
- The projection's own rows (`v1` / `v2`), every migration before `0211` (`0210` included), Shared, Public, Replay
  distribution, audio and the export architecture are unchanged. FIX-1 (the HONOR export) changed only a failure's
  diagnostic detail (record §12); FIX-3 (the rename row under the call box) is a layout correction (record §13).
- **The Replay world builds its stages once** (record §14, `3722fa42`): a performance correction found on the HONOR
  (a 295-moment Replay). It changes no rule: the same stages, refusals, timeline and camera plan.
