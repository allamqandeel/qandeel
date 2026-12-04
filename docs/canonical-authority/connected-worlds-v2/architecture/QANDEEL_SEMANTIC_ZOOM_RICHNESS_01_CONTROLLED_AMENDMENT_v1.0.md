# QANDEEL SEMANTIC-ZOOM-RICHNESS-01 — Semantic Zoom Richness: Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (SEMANTIC-ZOOM-RICHNESS-01 Final PO Visual Approval,
Controlled Contract Correction & CP-1 / CP-2 Execution Authorization, 2026-12-03) — NOT MERGED — NOT EFFECTIVE`.
It binds only when the SEMANTIC-ZOOM-RICHNESS-01 pull request merges on the Product Owner's explicit authorization.
Until then, the provisions it names stay in force as written.

**Amended in the same candidate (2026-12-04)** by the Product Owner's "SEMANTIC-ZOOM-RICHNESS-01 — Final PO Decisions,
Knowledge Bloom Presentation & Consolidated Correction Round": §4A Knowledge Bloom (KB-1 – KB-8), §4B the Session bloom
and the Formal Question (R-15), the Copy Gate CLOSED (§9, 8 rows approved), and R-4 / R-6 / H-8 aligned with them.
Amended again in the same candidate by the Product Owner's "Knowledge Bloom — Focused Visual Clarification"
(2026-12-04): §4A KB-9, a calm reading space.

**Task:** `SEMANTIC-ZOOM-RICHNESS-01` (`RECOVERY-01` Task 5). **Implementation and evidence:** the
[SEMANTIC-ZOOM-RICHNESS-01 record](../../../e2e/QANDEEL_SEMANTIC_ZOOM_RICHNESS_01_RECORD_v1.md).

**What this document replaces.** The P0 package §7.2 – §7.4 and the R1 refinement §6.1 (both outside the repository,
`E:/QANDEEL_REPORTS/SEMANTIC-ZOOM-RICHNESS-01/`). The Product Owner approved the R1 visual direction. In the same
directive (§5) the PO did **not** approve two R1 §6.1 defaults:
- the automatic withholding of an `UNRECORDED` / unpositioned statement;
- treating an ambiguous input as a confirmed user deletion.

§2 below is the mandatory controlled correction. It was written before any CP-1d code.

---

## 1. Principle

Every rule here is presentation over knowledge that already exists, read through an existing owner:
- the 0072 projection;
- the 0151 / 0152 reliance core;
- the Personal COSMOS owners;
- the one projection coordinator;
- the one label layer;
- the one Replay frame plan.

This task does not add:
- a second renderer, camera, motion engine, analytical engine or knowledge engine;
- any LLM in presentation;
- any head-seal, export, distribution or Replay gate.

Shared and Public are unchanged.

## 2. Historical statement presentation authority (H-1 – H-8; corrects R1 §6.1)

### H-1 — Five questions, answered separately

For every Reading a Replay moment discloses at its represented position TC, the moment read v4 (0212) answers five
questions. **No answer is derived from another.**

| # | Question | Source | Recorded as |
|---|---|---|---|
| Q1 | Did the Reading exist at TC? | The 0072 availability law (V1 at TC). A Reading not known at TC is not in the moment at all | presence in `readings` |
| Q2 | May the caller be shown it? | The caller owns the Replay, its Version and its MY_WORLD source session (the read's own owner checks), and the account is not erased (erasure removes every row) | the read answers, or refuses |
| Q3 | Did QANDEEL rely on it at TC? | The unchanged 0151 / 0152 core, applied to the inputs **available at TC** (H-3) | `relianceAtTc`: `RELIED` · `NOT_RELIED_REVIEW_PENDING` · `NOT_RELIED_NO_REMAINING_SUPPORT` · `UNKNOWN` |
| Q4 | Is the evidence record for TC available? | H-3 | `evidenceRecordAtTc`: `RECORDED` · `NONE_EXISTED` · `UNAVAILABLE_PRE_GATE` · `UNAVAILABLE_UNPOSITIONED` |
| Q5 | Does a genuine present-binding restriction apply? | H-4 | `presentRestriction`: `NONE` · `SUPPORT_WITHDRAWN_BY_YOU` |

`relianceAtTc = UNKNOWN` occurs exactly when `evidenceRecordAtTc` is one of the two `UNAVAILABLE_*` values.

The `PRE_GATE` / `UNPOSITIONED` split is **metadata only**. Both are presented identically (H-2).

### H-2 — Display (app Replay = video)

The five states the Product Owner named stay distinct. Each has its own row.

| State | Recorded answers | Field (depth 4 / 5) | Roots (depth 5) |
|---|---|---|---|
| Relied on, with evidence | `RELIED` · `RECORDED` · `NONE` | The statement | Its evidence at TC, supporting and challenging |
| No evidence existed | `RELIED` · `NONE_EXISTED` · `NONE` | The statement | No roots; the person's grounding words only |
| Evidence existed, records unavailable | `UNKNOWN` · `UNAVAILABLE_PRE_GATE` · `NONE` | The statement, with the qualification line «لا تتوفّر سجلات الأدلة لتلك اللحظة» in its own block | The participations recorded at TC, under the same qualification |
| Evidence known but not positioned | `UNKNOWN` · `UNAVAILABLE_UNPOSITIONED` · `NONE` | Identical to the row above | Identical to the row above |
| QANDEEL was not relying on it then | `NOT_RELIED_*` · any · any | **Mark only, no words.** Never shown as a supported conclusion | None |
| Not authorized now | any · any · `SUPPORT_WITHDRAWN_BY_YOU` | **Mark only, no words** | None |

Further rules:
- **Supported conclusions.** «يدعمه» and «يدعو لمراجعته» appear only under a `RELIED` Reading with `RECORDED` evidence. An
  `UNKNOWN` Reading's roots carry the qualification instead, so it is never presented as a supported conclusion.
- **Challenging evidence.** A challenging item only weakens a Reading. It is never shown as refuting it.
- **Not-relied states** show no words. Displaying them would need an explicit Product Owner authorization and an
  INTEL-TM-01 amendment. **Neither is made here.**
- **Materials.** A Material's own content is shown only:
  - at depth 5;
  - as a root of a Reading whose words are shown;
  - when the Material is not withdrawn by the person now (H-4).

  It is always labelled as QANDEEL's record of what was said (Material), never as a quote. Only Moment words
  (`committedText`) and grounding words are quotes.

### H-3 — The as-of-TC evidence computation (`replay_private.reading_evidence_at_v1`, 0212, no role)

1. **Inputs**, each taken from the 0072 law (`(session = S ∧ sp ≤ TC) ∨ world_version ≤ baseline(S)`):
   - the Reading's evidence participations available at TC: ATTACHED, minus DETACHED events available at TC;
   - each linked Material's status available at TC;
   - its expiry mapped to SP space (R-C5, `historical_memory_expiry_at_sp_v1`);
   - its immutable source and type.
2. **Taint from a 0151 withdrawal record.** It counts at TC only when the detached link's Material was WITHDRAWN at TC
   **and** the DETACHED event is available at TC. This reproduces the record's meaning from the event log, without a
   timestamp.
3. **Subject attribution.** It is immutable and written atomically with its Memory, except the 0152 legacy backfill. It
   is known at TC when its `created_at` is at or before the wall time of TC
   (`historical_session_position_wall_time_v1`, the R-C5 mapping already in 0072).
4. **`UNAVAILABLE_PRE_GATE`:** some linked Material available at TC has no attribution known at TC. The moment precedes
   the 0152 gate, so the core cannot be evaluated truthfully.
5. **`UNAVAILABLE_UNPOSITIONED`:** an input event that could change the verdict exists but is unavailable at TC. Such an
   event:
   - is a status event of a linked Material, or a participation event of the Reading;
   - has `world_version > baseline(S)`;
   - is not anchored in S;
   - has a `created_at` at or before the wall time of TC.

   Examples are a foreground Memory command and a 0151 detach, which are world-only. The wall-clock comparison
   classifies the *record* only. **It never makes an event available** (the 0072 law is unchanged).
6. **Otherwise**, the 0151 / 0152 core (`hypothesis_evidence_change_core_v1`'s rule, unchanged) is applied to the
   inputs at TC. NONE / REVIEW_PENDING / NO_REMAINING_SUPPORT map to `RELIED` / `NOT_RELIED_*`. `NONE_EXISTED` means no
   participation is available at TC and none was ever detached at TC.

### H-4 — The present-binding set (exact)

Investigated mutation authority:

| # | Cause | Actual writer (provenance) | Present-binding? |
|---|---|---|---|
| (a) | The person's withdrawal or deletion of a Material | Status `DELETED` / `DISABLED`. The **only** writers are the person's Memory commands: foreground FORGET / DISABLE (`server_finalize_memory_control_turn_v2`, recorded in `memory_control_commands`), background FORGET of the person's own words (`complete_post_response_personal_capture_v4`, `background_memory_commands`), and their equivalent copies (`memory_dispose_equivalent_v1`, disposition FORGOTTEN / DISABLED, recorded in `memory_equivalence_dispositions`). `server_mark_memory_deleted_v1` and `server_disable_memory_v1` are executable by no application role since 0152 | **Yes** |
| (b) | Access or ownership loss | No path exists. Ownership is fixed, and supersede inherits the owner | — (Q2) |
| (c) | Erasure | Account erasure only. It deletes every historical and canonical row. No per-session erasure exists | **Yes** (Q2: nothing remains) |
| (d) | Analytical correction | Status `SUPERSEDED` through the person's CORRECT (the old fact was the person's own, now corrected) | No. A later correction never auto-hides (G-1) |
| (e) | Supersession | `SUPERSEDED` through equivalent-copy retirement (CORRECTED / RECONFIRMED), and later Reading versions or statuses | No |
| (f) | Contest or review | `understanding_contests`, not a core input | No |
| (g) | Re-evaluation | The 0151 detach (reliance identical before and after, by design) and 0150 evidence attach | No |
| (h) | Re-attribution | **No runtime path exists.** Attribution is immutable; the only re-attribution was the 0152 migration-time backfill, which is pre-gate | No |
| — | Expiry | Clock lapse only. No writer sets `EXPIRED` | No |

**Result: no ambiguous case remains.** Every `DELETED` / `DISABLED` comes from a command of the person, and no analytical
path writes either status. Nothing is classified as a deletion by default.

One case is **model-mediated**: the background FORGET is the model-assisted interpretation of the person's words. It is
listed separately in the record (§5). The existing protective boundary is kept for it, the same one every present
surface applies.

**The binding restrictions (and nothing else):**
- **Material content.** A Material whose status is now `DELETED` or `DISABLED` is never shown: not its content, not as a
  root, not in the video.
- **Statement words.** A Reading with a `SUPPORTING` participation available at TC whose Material is now `DELETED` or
  `DISABLED` gets `presentRestriction = SUPPORT_WITHDRAWN_BY_YOU`: its words are not shown (H-2). The statement may
  restate the withdrawn fact. A **challenging** Material the person withdrew hides only that Material.

### H-5 — No new gates; consistency (G-2)

- **No new gates.** v4 is a read. It adds:
  - no head-seal, export, distribution or Replay gate;
  - no new eligibility restriction;
  - no change to the point digest, which v4 wraps from outside, as v2 / v3 do.
- **Consistency.** The analytical content of a moment is a pure function of:
  - the Replay Version;
  - the 0072 state at TC;
  - the present-binding set (H-4);
  - the renderer version;
  - the presentation settings (language, viewport, font scale).

  Two renders under equivalent inputs and authorization are equal in stage digest (E27). A change in the present-binding
  set is an authorization change, not a rewrite of history.

### H-6 — The in-app map (P-5) keeps the present axis

`get_session_historical_projection_v2` (0200 / 0210) gates words on reliance **now** (`CURRENT_TIMESTAMP`) at every
position. That is INTEL-TM-01 CC-2 as approved for COSMOS (§31.10.1).

This task does not change it. Applying H-2 to the in-app map at a past position would amend CC-2 for a present-tense
surface, so it is an open Product Owner item (record §9), not implemented. At the Live Head it would weaken the live gate,
because a world-only forget is not available inside the open session.

### H-7 — The authority gap, and its smallest resolution (INTEL-TM-01 CC-2, historical scope)

**The gap.** No existing authority permits showing a historical statement when reliance at TC is *unknown*:
- CC-2 (`understanding-projection.ts:125`): "a statement is shown exactly when QANDEEL may rely on it", in the present
  tense;
- COSMOS §31.9.2 / §31.10.1 apply the gate now;
- CW2-05 §9 ("later … correction … remains later") and the G-1 ruling place historical Replay on the as-of-TC axis, but
  say nothing about an unrecorded axis.

**The resolution (one clause; it binds with this amendment):**

> **CC-2-H.** On a historical surface (Replay and its video), "may rely on it" is read at the represented position TC.
> Where the evidence record for TC is unavailable, the statement QANDEEL held at TC is shown with the qualification that
> the records for that moment are unavailable, and never as a supported conclusion. Not-relied states at TC are never
> shown as words. Present surfaces are unchanged.

### H-8 — Copy (Copy Gate)

The rows below were proposed for the Copy Gate and are APPROVED (2026-12-04, §9). «لم يتّضح بعد», «من كلامك» and «لم تعد قائمة» are reviewed in the same
gate.

| Key | Arabic | English |
|---|---|---|
| records unavailable | «لا تتوفّر سجلات الأدلة لتلك اللحظة» | "Evidence records for that moment aren't available" |
| supports | «يدعمه» | "Supports it" |
| challenges | «يدعو لمراجعته» | "Challenges it" |

«لا يوجد دليل» is never used for missing records. A challenging observation only weakens a Reading.

## 3. The statement-path boundary (P-1 – P-5; directive §6)

| Path | Rule (proved in the record §6) |
|---|---|
| P-1 `GET /replay/:id/versions/:v/moments/:o/analysis` | Reads `read_my_replay_moment_analysis_v4` only. Words appear on the wire exactly per H-2 |
| P-1 legacy | `public` and `replay_private` `read_my_replay_moment_analysis_v1/v2/v3` lose `authenticated` EXECUTE (superseded by v4; supersession discipline). They stay owner-scoped definers, called only from v4 as their owner |
| P-2 Export video | Drawn on the device from P-1 data only |
| P-3 Video packages | Unchanged (no new distribution gate, directive §5). The finding that distribution does not revalidate present-binding state is attached to `QAN-BL-REPLAY-PUB-01` (record §6) |
| P-4 Replay, Version, moments | No Reading, evidence or Material text, verified |
| P-5 In-app historical map | Present axis (H-6). Unchanged |

Not changed, and recorded as a boundary fact:
- **Base tables.** The owner's `SELECT` on their own `hypotheses` and `memories` rows (0027 / 0026, RLS own-rows) gives a
  signed-in person their own current statements and Material text. The reliance gate is a presentation rule, not a
  confidentiality boundary against the owner. **No cross-user path exists.**
- **Projection V1.** `get_session_historical_projection_v1` (0072) stays granted to `authenticated` for the same reason:
  the owner's own historical rows, owner-scoped. Its revocation needs the 0072 verifier re-anchored and is listed as an
  optional hardening (record §9).

## 4. Statements on the Personal map (CP-1; R-1 – R-6)

**R-1 — Where words speak.**
- A Reading's statement is drawn from the Analytical Object rung on, never before it.
- It is drawn only where the one gate allows it:
  - the live map: the 0200 gate (`evidenceChange = NONE`);
  - a Replay moment: H-2.
- A Reading without words keeps its mark and its hit target; only the label is absent (V-07).
- One rule decides the words: `sceneWordsOf` (`cosmos/core/reading-words.ts`). The live map, the PEEK, the Replay and
  its export all read it, each over its own disclosure.

**R-2 — Faithful text (§4 visual condition).**
- A statement is shown whole, or as a clause-boundary excerpt that drops only a clause carrying no qualifier
  (negation, uncertainty, attribution), or not at all.
- No cut falls inside a clause, and no family word replaces meaning.
- The selected statement is always whole: never shortened, clipped, shrunk or left out. The records-unavailable
  qualification travels in the same label and is never separated from it.
- No LLM takes part in presentation.

**R-3 — One label path.**
- Every label passes through `placeLabels` and the one `LabelLayer`; the Replay frame draws the same placed labels
  (`paragraphOf`).
- Word labels wrap to their placed lines in a darker aura. The person's own words carry the quote colour; nothing else
  does.
- Placement order is the frozen weight order. Among word labels the order is stable by id, so who is kept never
  depends on arrival order (no flicker from unrelated updates).
- A word label that cannot be placed whole is left out, never cut. Non-word labels keep their frozen order.

**R-4 — Whole statements and leaders (AO).** At the Analytical Object rung:
- the selected Reading's statement is drawn whole and is never left out; a faint leader joins it to its mark wherever
  it stands off its own place (KB-4);
- the other Readings' statements are drawn as R-2 allows;
- the authority's Reading relations are drawn as faint filaments.

**R-5 — The person's words and what is not yet clear (SESSION grounding; AO).**
- Grounding words are quoted only from a committed `USER` moment, with the attribution «من كلامك» / "From your words".
  An `ASSISTANT` moment is never quoted.
- "Not yet clear" comes from an `OPEN` Gap only.
- A withheld Reading carries no evidence, no words and no gap of its own.

**R-6 — Evidence (SP).** At the Source Provenance rung:
- With a Reading selected, the rest of the world recedes and the selected Reading's evidence is drawn:
  - supporting: a filled mark on a solid root, with «يدعمه» / "Supports it";
  - challenging: an open ring on a dashed root, with «يدعو لمراجعته» / "Challenges it";
  - supporting items come first.
- Supporting and challenging are never told apart by colour alone (V-05).
- A challenging observation only weakens a Reading; no copy calls it false or refuted.
- A Material is never quoted, and one the disclosure does not carry (withdrawn, or unknown at TC) is never named.
- Where nothing is selected (a Replay moment), every Reading's evidence marks are drawn, and their words only where
  the label gate keeps them.

## 4A. Knowledge Bloom (the Product Owner's directive 2026-12-04, §5 – §7)

The smallest extension of the ONE label placement (`placeLabels`). The Personal world and its Replay use it; the Shared
and Public worlds keep the frozen placement, byte for byte. Nothing moves a mark or a hit: only words choose where they
stand, and a label that is not drawn is disclosed by focus or zoom.

**KB-1 — Order.** The frozen weights decide first (the selected statement, then the selected subject's title, then the
rest). Among equals:
1. words before ordinary names, so at the rungs that carry words a Reading's understanding is said before a topic's name
   (F-SZR-01);
2. a label laid at the last layout of the same rung (stability);
3. the stage's presentation rank (R-15: a Reading with a question first);
4. nearness to the visual focus;
5. id.

The order is a function of the inputs alone; no label is prioritised by how many Readings an object has.

**KB-2 — Candidates.** A label may stand at its own place, across its mark, or beside it (right, then left), each
adjacent to its mark. The slot it held last time is tried first.

**KB-3 — Occupancy.** No label is laid across the host's chrome: the current depth's title, the depth rail's dots, the
top controls and the register, as the host measures them (`labelReserved`; F-SZR-03). No label is laid across another
kept label. The selected statement and title, which are never left out, take the first candidate clear of both; else the
nearest clear row; else their own place. The depth rail stands at the right in both languages.

**KB-4 — Leaders.** A label laid away from its own place keeps its mark's glass point. A hairline in the label's own
colour, at low alpha, joins them. At its own place a label has no leader. KB-9 gives the leader its final look.

**KB-5 — Blocks.** A label that follows another (`after`: a Session question beneath the person's words) is laid
directly beneath it, in the same block. When the block does not fit, the lead is laid alone. The follower is never laid
without its lead.

**KB-6 — Density, stability and motion.**
- Disclosure is density-aware with no new fixed cap. The pre-existing per-rung name limit is unchanged.
- A small pan keeps a still-valid label in its slot.
- Placement runs once per settle, never per frame. No second motion engine and no "newly learned" animation are added.
  Reduced Motion is unchanged.
- The visual focus is a presentation signal (`BloomPlacement.focus`): the glass centre at the focal row live, and the
  frame's centre in a Replay. It is the interface Task 7's stage focus may drive. Task 7 is not implemented here.

**KB-7 — The register never covers the stage (F-SZR-02).** The register of objects with no place is ONE row that scrolls
sideways, one 44-point target high, whatever it holds. Its dots, their targets and their accessibility are unchanged. A
tap on a Reading's mark is the Reading's: the nearest hit within its reach, with ties going to the first in the stage's
order.

**KB-8 — Replay and export.** A Replay frame is laid out by the same placement, with no chrome reserved, the focus at the
frame's centre and no remembered slots, so a frame stays a function of its inputs. The app's frame and the export's
executor draw the same leaders.

**KB-9 — A calm reading space (the Product Owner's Knowledge Bloom clarification, 2026-12-04).** The cosmic identity is
kept: no star, filament, relation, position or geometry moves, and no renderer, card or per-frame effect is added.
- **Quieter place.** Words prefer the first candidate (KB-2) clear of every other luminous mark of their rung (its tap
  reach × 1.6) over an earlier one across a bright core. A place held last time is kept whatever now lies beneath it,
  so a small camera move never makes words jump (KB-6). Names keep their places.
- **Soft veil.** Behind each word label lies the R1 dust veil (R1 §4): a rounded rect in `rgba(3, 4, 12, α)` under a
  normal blur of sigma 12, grown by half a sigma so that the haze keeps most of its alpha under the glyphs. Its edges
  fade into the sky. α is:
  - 0.34 over quiet sky;
  - 0.50 over a luminous mark;
  - 0.60 for the selected statement, which also gets 4 pt more room and words of at least 13 pt.

  A name has a veil only over a luminous mark (its own core included, at its plain reach), at 0.50. The focused title
  has at least 0.34.
- **Leader.** Two strokes: a dark under-stroke (3.2 pt, `rgba(2, 3, 10, 0.5)`), then a core in the label's colour
  (1.2 pt at 0.72). It reads over dark sky and over a bright core alike. It starts 7 pt clear of its mark, so it never
  dims the mark it names. A leader shorter than 4 pt after that is not drawn.
- **One description, three surfaces.** `bloomUnderlayOf` describes a rung's veils and leaders once per layout.
  - The live LabelLayer draws them on one static canvas, sized to their bounds. It moves with the words on the UI thread
    and is never redrawn per frame.
  - The Replay frame and the export's executor draw the same description, held to raw-frame parity.

## 4B. The Session bloom and the Formal Question (directive 2026-12-04 §10; R1 §3.1)

**R-15 — At the Session rung, one bloom per Reading mark.**
- The person's own words that grounded the Reading: quoted, attributed «من كلامك» / "From your words", in the quote
  colour. They are shown whole in at most two lines, or not shown; a cut inside a quotation would misquote.
- Directly beneath, in the same block: the Formal Question QANDEEL asked about that Reading in this conversation,
  «سأل قنديل: …» / "QANDEEL asked: …", whole or not shown.
  - The question is the existing question's own text (`questions` + `questionAppearances`), the first asked.
  - Nothing is generated, paraphrased or numbered.
- A Reading with a question is laid first (KB-1 rank).
- No statement is said at the Session rung (R-1).
- A withheld Reading has neither.
- **Source.** The Session rung's own read withholds the Analytical Object (the depth law). Its bloom therefore uses the
  same position's Analytical Object read, which the map already holds (`rungWordsOf`). These are the sources R1 named.
  Nothing more is read or disclosed.
- The PEEK of a Reading carries the same question line.

## 5. The PEEK (CP-1c; R-7)

**R-7 — The PEEK carries the inspected Reading's words** from the same disclosure, by the same `sceneWordsOf`:
- its statement (the 0200 gate, unchanged);
- the person's own words (quoted, attributed);
- what is not yet clear;
- at the Source Provenance rung, each evidence item with its role word.

A withheld Reading shows the approved INTEL-TM-01 line and nothing else.

## 6. «Go to this place» across a knowledge change (`QAN-BL-NAV-05`; R-8)

**R-8 — The freshness race.**
- While a committed knowledge change rebuilds the scene under the open PEEK, «اذهب إلى هذا المكان» stays offered for
  the SAME inspected object.
- A tap made while the context is not fresh is held. It is carried out once, by the same T-04 `directJump`, on the
  first fresh context in which that object still has its one place.
- The hold is dropped when:
  - the person inspects another subject;
  - or the object is no longer placed once on the fresh context.
- A dropped hold is never replayed later. A tap on a fresh context is immediate, as before.
- Nothing else in T-04 changes. A stale-context inspection of another subject is still `REJECTED`.

## 7. CURRENT access (CP-2; R-9 – R-12; P0 §8.2 – §8.4, D-5 / D-5a)

**R-9 — E-A: a topic opens inside its conversation's analysis.**
- «فتح المحادثة الأصلية» / "Open where it began" (the approved label) and every E-B choice land in the analysis, at
  the topic's authoritative position, with the topic inspected and framed:
  - from the topic's own act: where it began;
  - from an E-B choice: its latest position in that conversation.
- **In this conversation:**
  - the position is committed through the frozen kernel act (`COMMIT_MOMENT`);
  - then, on the first fresh context at that position, T-04's `directJump` inspects and frames the topic, or
    `inspectObject` where it cannot be located once;
  - the landing is carried out once;
  - it is dropped if the person moves to another position first, or if the kernel refuses the commit.
- **In another conversation:**
  - The ONE switching seam carries the landing (`ConversationSwitchTarget` OPEN `land`).
  - The runtime holds it in an app-level one-shot inbox, keyed by the Session.
  - The opened analysis takes it and does the above. Its first depth is then the analysis, not the Conversation.
  - The runtime does not commit a landing's position itself.
  - A switch that fails drops the landing, so nothing rides a later opening.
  - A switch the app declines (a message being sent, a call up) is said in the approved catalog words «أكمل الإجراء
    الحالي أولًا.» and moves nothing.

**R-10 — D-5a: Back restores the CURRENT context.**
- In an analysis entered from the CURRENT world, Back first dismisses the open PEEK (its own step, unchanged).
- Then Back restores that CURRENT context: the position, the zoom, and the focused topic if it is still served,
  otherwise the whole world. This happens once.
- With nothing to restore, Back is exactly as before.
- It rides the ONE Analysis Back handler's sheet step. The W1A-pinned Back body is unchanged.

**R-11 — E-B: the topic's conversations.**
- Under the focused CURRENT topic, the conversations in which it grew are listed, newest first by wall time
  (`latestAt` desc, `sessionId` asc).
- The list is read in pages of 50 with keyset pagination: a page, never a cap. «المزيد» / "More" continues with the
  served cursor exactly.
- Owner-scoped: `get_my_thread_conversations_v1` (0212, `authenticated` only, `auth.uid()`).
- The client refuses a page that is not one (too many rows, a row twice, out of order, a malformed row, a continuation
  that is not the key of a full page's last row) as UNAVAILABLE. It never shows a shorter list.
- The open conversation is marked «الحالية».
- A conversation with no analysis to land in opens as any conversation does (its Conversation screen).
- A page that cannot be read says so in the catalog's approved words, with «try again».
- Row words reuse the closed Slice B catalog rows: the title «المحادثات», each conversation's title else its opening
  words, and the time.

**R-12 — Not in this task.** There is no E-C. There is no `QAN-BL-VIS-05` or F3 / K-1.4 work; that is Task 6's work
package.

## 8. Motion, Replay and export (R-13 – R-14)

**R-13 — No second engine.**
- Words are stage labels on the one existing path. No animation API is added.
- LIVE-KNOWLEDGE-MOTION-01's engine, and its D-9 families for existing marks, are unchanged.
- Historical navigation animates no words.

**R-14 — Replay and export statements.**
- Each Replay moment's words come from that moment's own five reads (its Materials included), under the reliance AT TC
  the read answered (H-2), through the same `personalStageWords`.
- The app Replay and the on-device export render the same stages (one `replayMomentScenes`), so they say the same
  words (G-2).
- A moment with no words is byte-identical to before (the frozen digest).
- P-3, the video packages, is unchanged (§3).

## 9. Copy Gate (CP-1 / CP-2) — CLOSED, 8 rows APPROVED by the Product Owner (2026-12-04)

| Key | Arabic | English |
|---|---|---|
| `readingWords.supportsIt` | «يدعمه» | "Supports it" |
| `readingWords.challengesIt` | «يدعو لمراجعته» | "Challenges it" |
| `readingWords.notYetClear` | «لم يتّضح بعد» | "Not yet clear" |
| `readingWords.fromYourWords` | «من كلامك» | "From your words" |
| `readingWords.noLongerCurrent` | «لم تعد قائمة» | "No longer current" |
| `readingWords.recordsUnavailable` | «لا تتوفّر سجلات الأدلة لتلك اللحظة» | "Evidence records for that moment aren't available" |
| `conversationsMore` | «المزيد» | "More" |
| `readingWords.qandeelAsked` | «سأل قنديل» | "QANDEEL asked" |

The gate's status in code: `CLOSED - 8 rows APPROVED by the Product Owner, 2026-12-04`. «سأل قنديل» is the Session
phrase R1 named (R-15). No other copy was added in this round.

The tests in `semantic-zoom-copy-gate.test.ts` guard these rules:
- "challenges" never says false or refuted;
- records-unavailable never claims deletion;
- the role words stay short.

E-B adds no other copy; it reuses the closed Slice B catalog rows. The Formal Question is said with the approved
«سأل قنديل» (R-15).
