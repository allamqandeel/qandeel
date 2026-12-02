# QANDEEL MAP-RECOVERY-01 — Living Knowledge Map & Historical Replay Fidelity: Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (MAP-RECOVERY-01, 2026-12-02) — IMPLEMENTED (mobile
only; no migration, no API change) — NOT MERGED — NOT EFFECTIVE`. It binds only when the MAP-RECOVERY-01 pull request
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

## 3. Not amended (recorded so no reader infers otherwise)

- **Topic relations** (`PART_OF` / `CONTAINS` / `RELATED`, `0210`) are not drawn on the map or in Replay: the canonical
  historical projection does not disclose them (only the server-only reader `server_read_thread_relations_v1` reads
  them at a position), and drawing them needs a disclosure through the projection plus a Product Owner decision on the
  accepted Personal rule "no free relations" (COSMOS's existing relation strand would be reused; no new artwork).
  Recorded as `QAN-BL-VIS-03`, OPEN for the Product Owner's decision.
- **Close-up framing** in Replay: an `APPROACH_TOPIC` frames one topic at MID, so other known topics may be outside the
  frame until the next framing shot. That is the accepted shot design; R-4 changes only when a shot happens.
- The live and historical projections, every migration, the API, Shared, Public, Replay distribution, audio and the
  export architecture are unchanged.
