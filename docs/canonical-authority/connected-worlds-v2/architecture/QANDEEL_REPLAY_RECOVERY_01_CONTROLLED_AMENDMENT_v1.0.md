# QANDEEL — Connected Worlds v2
## REPLAY-RECOVERY-01 — Source-First Personal Replay — Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT DECISIONS APPROVED BY THE PRODUCT OWNER (D-01 … D-10 and the
Architectural Clarification, 2026-12-01; the FINAL DECISIONS of §7, 2026-12-01) — IMPLEMENTED (migration `0209`, the API
and the mobile app) — NOT MERGED — NOT EFFECTIVE`. It binds only when the REPLAY-RECOVERY-01 pull request merges on the
Product Owner's explicit authorization.
Until then nothing below is in force.

**Task:** `REPLAY-RECOVERY-01`, the first task of the Product Owner's `RECOVERY-01` roadmap (2026-12-01). Its record is
[`QANDEEL_REPLAY_RECOVERY_01_RECORD_v1.md`](../../../e2e/QANDEEL_REPLAY_RECOVERY_01_RECORD_v1.md).

**Sources:** the Product Owner's REPLAY-RECOVERY-01 brief and its binding decisions D-01 … D-10 (2026-12-01); the
Product Owner's Architectural Clarification (2026-12-01; six permanent principles); the `QANDEEL-REAL-EXPERIENCE-01`
investigation's Replay restriction census R-01 … R-28 (outside the repository,
`E:/QANDEEL_REPORTS/QANDEEL-REAL-EXPERIENCE-01/investigation/streams/A-replay-restriction-census.md`).

**Scope:** a Replay a person makes from their own Personal conversation (`MY_WORLD`). Shared and Public Replay are not
amended.

---

# 1. The principle

> **Any existing conversation content that the user is legitimately entitled to access must be eligible for Replay
> selection, regardless of analytical completion or the current conversation head.**

Replay is built for the user, not for the convenience of its internal engine. "Sealed", "open head", "Conversation Unit",
"draft" and "preview" are internal concepts. None of them decides what a person may replay.

# 2. Rules

**RR-1 — Source first (D-04).** The selectable content is the conversation as its creator saw it: every message they
sent and every reply QANDEEL gave, typed or spoken, analysed or not, in the order they saw it. A call is one block, in its
own turn order. Whether QANDEEL's analysis reached a message never decides whether it can be selected.

**RR-2 — Exact selection.** The person chooses the whole conversation, one call, a part of either (its first and last
message, chosen in either order) or one message. The Replay is exactly that choice. It is never extended or shortened,
and QANDEEL's reply is never appended to a selection that ends on the person's message. The unit is the whole message:
nothing is cut inside a message (Semantic Cut Safety, kept).

**RR-3 — No final-message and no open-head condition (D-02, D-03).** The latest message can be replayed at once.
Nothing waits for the conversation to continue, for a later message, or for an analytical event.

**RR-4 — Two coverages, kept apart.** Conversation coverage is what was said. Analytical coverage is what QANDEEL had
understood. Each moment states its analysis honestly:
- `OWN` — its own sealed analysis;
- `HELD` — the latest sealed analysis before it, never the open head and never hindsight;
- `ABSENT` — no analysis exists to show; the message plays with an empty stage, and the composite says the saved
  analysis is incomplete. Nothing is fabricated.

An analytical failure never removes content. The message count and the duration come from the source, never from the
analysed subset. A held moment never moves; newly committed analysis enters only a Replay the person opens again.

**RR-5 — One act, no draft (D-05, D-07, D-10).** Replay → Entire or Part → watch. Opening creates, previews and
finalizes the Replay in one transaction under the `PERSONAL_REPLAY` gate. No draft is required, and a failure leaves
nothing behind. Opening the same unchanged source again answers the Replay already opened. The player starts playing as
soon as its moments are ready.

**RR-6 — A stable entry (D-06).** The entry is drawn as soon as the conversation shows a message, whatever its analysis.
The capability hint has three outcomes:
- open: the entry is drawn;
- closed: the gate is a genuine authorization condition, and only it takes the entry away;
- unreadable (a network error, a timeout, a server error, a malformed answer): never a loss of entitlement. The last
  valid state is kept, and the hint is read again on its own after 2, 5, 15, 30 and 60 seconds, then whenever the
  conversation moves on or the menu opens. No app restart is needed.

**RR-7 — The actual experience (D-08).** Original voices play as recorded, never replaced by synthesis or a transcript.
A spoken message whose recording can no longer be read (after the 30-day retention) is still part of the Replay: it is
shown by its words, as the conversation shows them, with the approved RA-03 beside it ("Text transcribed from the audio,
not the original audio"), and no audio is made for it (final decision 2, §7).
Historical topic names appear as they stood at each moment (`0208`, kept). Overlapping speech in a call is played and
shown: a later turn's window may start before an earlier one ends, and the presentation follows the latest-started
window. Overlap never refuses a recording.

**RR-8 — Video for every Replay (D-08, D-09; final decision 3).** Every Replay that can be viewed can be made into a
video, saved and shared through the existing path, whatever its analysis states, up to the approved 10 000 written
messages. That includes a Replay of written messages alone, and a message whose recording is gone: their sound is the
silence of their reading time. For the creator's own material the creator alone approves (`REPLAY-DIST-01`, kept).

**RR-9 — One engine (Architectural Clarification 1–4).** The step-by-step commands (create draft, revise, prepare
preview, finalize, reopen for revision) are retired. No application role can call them, so no fallback exists. They are
not dropped: the open act runs the same frozen engine, and every Replay they made stays readable, playable, exportable and
shareable through the same reads. A Replay made before this amendment is shown exactly as the server keeps it. No data is
migrated. A Replay left at preview before this amendment stays as stored and viewable by its id, and a video can be made
from it without making it again: the one prepare act of the video finalizes its current version first, through the same
frozen engine, under the `PERSONAL_REPLAY` gate, in the same transaction (final decision 3). No retired command is
restored. A draft that never had a version has nothing to view.

# 3. What stays

These are genuine protections and are unchanged:
- owner isolation (`auth.uid()` on every read and act);
- the `PERSONAL_REPLAY` launch gate;
- whole messages, contiguity, every digest and the truth currency of every bound fact;
- the original recording's readability, its 30-day retention and the account erasure;
- the transient media bounds and the render contract versions;
- the distribution gates and rights of `REPLAY-DIST-01`;
- the I-06D availability and the no-hindsight invariant.

# 4. Product-facing bounds that remain

Each is reported here so that none hides behind a technical explanation (brief §13, §25). The record gives the evidence.

| Id | What the person meets | Why it remains | Disposition |
|---|---|---|---|
| B-1 | A call still in progress cannot be replayed until it ends: its recording is stored only then. The phone shows the general "This isn't available right now." A recording no longer kept (after the 30-day retention) refuses nothing: the message is shown by its words with RA-03 (RR-7). | The recording of a call in progress does not exist yet. | Approved limit (§7). `QAN-BL-REPLAY-LIM-02` tombstoned. |
| B-2 | A pause longer than 3 seconds inside a recording is presented as 1.5 seconds, with the true elapsed time declared. In call 2 of `QANDEEL-REAL-EXPERIENCE-01`, ten pauses were shortened: 25.9 s of a 919.2 s recording. Every spoken second still plays. | The Product Owner confirmed this S8B-07 presentation rule as written (D-05.1; S8B-07 record, G-6). It limits nothing that can be selected. | Kept. Reported so that the Replay's length is not mistaken for the recording's. |
| B-3 | A video of more than 10 000 written messages is refused. | A request-size guard on one server call, in three layers. At the shortest pace it is over four hours of written messages. | Approved limit (§7). |
| B-4 | None. A long call's audio is cut into parts of at most 20 minutes. | Internal segmentation only. There is no duration cap. | Kept as internal. |
| B-5 | The distribution limits of `QAN-BL-REPLAY-LIM-01`. | Recorded there for review before production. | Unchanged. |
| B-6 | The conversation's Replay list read returns the newest 100, newest first. No saved Replay is deleted, and an older one stays readable by its id. No surface reads the list today. | Approved limit (§7). | Corrected (final decision 1). |
| B-7 | None. A Replay left at preview before this amendment, like the one saved during `QANDEEL-REAL-EXPERIENCE-01`, is viewable by its id and exportable: the video's prepare act finalizes it through the one engine (RR-9). No surface lists earlier Replays, before or after this amendment. | — | Corrected (final decision 3). |
| B-8 | The 30-day recording retention. After it the original voice is gone; the message stays, by its words (RR-7). | The approved retention of the original recordings. | Approved limit (§7). |

# 5. Supersession

Each provision below is replaced at its source by the rule named. The older text stays in its document as written, and
this table is the binding pointer.

| Authority | Provision | Now |
|---|---|---|
| Replay Product Definition v1 | §9 – §11: selection over the analysed conversation | RR-1, RR-2 |
| Replay Product Definition v1 | §14: a preview stage before any export | RR-5. The player is the preview: a Replay is watched before anything is saved or shared. |
| Replay Product Definition v1 | §16: Replay during a live conversation deferred | Narrowed. A conversation that is still open is replayable (RR-3). Replaying a call while it is in progress, and voice commands such as "replay the last five minutes", stay deferred (B-1). |
| CW2-05 | §10 – §15: selection, anchors and coverage over Conversation Units | RR-1, RR-2, RR-4. Semantic Cut Safety (§12) and chronological order (§13) are kept. |
| CW2-05 | §19 – §21: the `DRAFT` → `PREVIEW_READY` → `FINALIZED` lifecycle as user stages | RR-5, RR-9. The three states remain internal records of the one act. |
| `docs/replay-runtime-v1.md` | §5: a selection resolved over units | RR-1, RR-2 (`0209`, the selection resolver) |
| `docs/replay-runtime-v1.md` | §19: a projection point must be sealed (`REPLAY_ANALYTICAL_PROJECTION_OPEN_HEAD`) | RR-4 (`0209`, the projection builder) |
| `docs/replay-runtime-v1.md` | §26: preview as a separate command | RR-5. The source-change refusals are kept inside the act. |
| `docs/replay-runtime-v1.md` | §64: the S7-01 Personal wrapper's five commands | RR-9 (`0209` §7b). The gate is kept. |
| I-06A – I-06C (`0100` – `0103`) | unit-keyed manifest items; the sealed-point refusal | RR-1, RR-4. A unit manifest is unchanged, and a source-first manifest says so (`personal_source_basis = 'SOURCE_TURNS'`). |
| S7-01 record | §8: the refusal words `MOMENT_NOT_SEALED` and `ANALYSIS_UNAVAILABLE` at preview | RR-4. No surface says them any more; the governed rows are kept as history. |
| S7-02 record | the hint read; the open-head sentence; the count from committed units; Save before preview | RR-6, RR-3, RR-4, RR-5 |
| S7-04 record | the saved draft, preview, finalize and reopen journey in the player | RR-5, RR-9 |
| S8B-07 CP1-B (`0195`) | the original-audio resolver keyed to a unit | RR-1, RR-7. Every other check of the resolver is kept. |
| S8B-07 `0202` / `REPLAY-DIST-01` §2, §8 (`0207`, `0208`) | availability and the required approvers for unit sources only | RR-8 |
| S8B-07 CP2-A (mobile presentation clock) | a call's windows in rising order, or the whole recording refused | RR-7 |
| S8B-01 voice amendment, VA-8 R-4 (`0195`: "nothing is reclassified as text") | an expired or deleted recording refuses a new version | Narrowed (final decision 2). A spoken message whose recording can no longer be read enters a new Replay as `ORIGINAL_TEXT`, said so by `voice_unavailable` and RA-03; an `ORIGINAL_AUDIO` item still needs a readable recording, and the `0195` resolver keeps every check. A recording not yet stored (a call in progress) still refuses. |
| S8B-07 CP2-B `0207` (the video hint and prepare act) | a video only for a finalized version | RR-8, RR-9 (final decision 3): the current version of a Replay left at `PREVIEW_READY` is offered, and prepare finalizes it first. |
| `0169` `list_my_conversation_replays_v1` | the oldest 100 | The newest 100, newest first (final decision 1). |

# 6. Does not amend

- Shared and Public Replay, and the Public World's own rules (`PUB-SEL-01`);
- the derivation law of CW2-02 §26 / CW2-05 §23, CW2-08 and CW2-08A;
- the rights and gates of `REPLAY-DIST-01`;
- the live call, the semantic pipeline and their open items: `QAN-BL-INTEL-05`, `QAN-BL-INTEL-07`,
  `QAN-BL-INTEL-08`, `QAN-BL-AI-01` and `QAN-BL-VOICE-10`;
- the map, voice, identity and preference recovery tasks that follow in `RECOVERY-01`.

Nothing here authorizes a deployment, a hosting change or an opened gate.
