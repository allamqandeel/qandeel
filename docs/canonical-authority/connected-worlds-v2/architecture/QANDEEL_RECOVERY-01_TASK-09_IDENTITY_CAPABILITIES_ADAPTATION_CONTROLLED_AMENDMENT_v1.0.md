# QANDEEL RECOVERY-01 Task 9 — Identity, Capability Awareness & Personal Adaptation: Controlled Amendment v1.0

**Status (v1.2):** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (Implementation Directive v1.0, Corrective &
Completion Directive v1.1 and Final Targeted Correction & Acceptance Directive v1.2, 2026-12-07) — v1.2 IMPLEMENTED ON ONE
BRANCH — TARGETED PAID VALIDATION RUN — FINAL CLOSURE PREPARATION DONE — COPY GATE OPEN — NOT MERGED — NOT EFFECTIVE`. §7
records the v1.2 changes and §8 the closure preparation; each binds over the earlier sections where it says so; §6 is kept as
the v1.1 text and §1 – §5 as the v1.0 text.

**v1.1 status (history):** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (Implementation Directive v1.0 and Corrective &
Completion Directive v1.1, 2026-12-07) — v1.1 IMPLEMENTED ON ONE BRANCH — PAID VALIDATION RUN — COPY GATE OPEN — NOT MERGED —
NOT EFFECTIVE`.

**v1.0 status (history):** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (RECOVERY-01 Task 9 Implementation Directive v1.0,
2026-12-07) — IMPLEMENTED ON ONE BRANCH — COPY GATE OPEN — PAID VALIDATION PLANNED, NOT RUN — NOT MERGED — NOT EFFECTIVE`.
It binds only when the Task 9 pull request merges on the Product Owner's explicit authorization. Until then, the provisions
it names stay in force as written.

**Task:** `RECOVERY-01` Task 9, "Identity, Capability Awareness & Personal Adaptation". **Implementation and evidence:**
the [Task 9 implementation record](../../../e2e/QANDEEL_RECOVERY_01_TASK_09_IDENTITY_CAPABILITIES_ADAPTATION_IMPLEMENTATION_RECORD_v1.md).
**Migration:** `0233`.

---

## 1. What this amendment adds or changes

| Provision | Was | Now |
|---|---|---|
| The Personal guidance (ACE-01 Text v2 → the Behavioral Runtime's text guidance, today Text v5; IP-IMP-01 WP4; S8B-04 / Task 8 TM-04; S8B-05 call guidance) | The Behavioral Runtime's text guidance, unchanged, was the whole Personal guidance (a voice note adds TM-04; a spoken call reply adds TM-02 + TM-04). | The text guidance is followed, unchanged, by **QANDEEL's self-knowledge** (§2): ID-T9-01 … 05 (ID-T9-06 on a call), then the capability knowledge `<qandeel_capabilities>` with this person's availability now. On a Safety GUIDED turn: ID-T9-01, ID-T9-03 and the knowledge only; the humour suspension stays last. TM-04 / TM-02 still follow the whole text guidance. Shared and Public guidance are **unchanged**. |
| The Personal reply output | Visible text (plus the speech channel, Task 8). | The reply may end with **intent markers**: at most one `[[act:KIND …]]` and up to four `[[pref:FIELD=VALUE]]` (§3). One parser removes them before anything else sees the reply; they never reach the visible or spoken text, the stored conversation, Memory, knowledge, analysis or Replay. |
| IP-IMP-01 R-1 ("a durable request phrased outside the closed grammar … wider phrasing needs a Product decision, never inference") | Only the closed deterministic grammar could change a standing preference from the conversation. | **Decided by this directive:** the main brain recognises an explicit standing request semantically, in the same generation (no regex, no classifier, no extra call), and writes `[[pref:…]]`. It is applied through the **one** write core `interaction_preference_private.apply_v1` (`0153`), version-checked, with the IP-IMP-01 precedence unchanged. The closed grammar (CA-1, APPROVED) stays as the exact, provider-free path for its exact forms; both reach the same core (record §4.6, decision D-T9-3). |
| Capability truth | No authority told the brain what it can do for this person. | `read_my_qandeel_capability_availability_v1` (`0233`) composes the **existing** launch gates, unchanged (0138, 0142, 0167, 0169, 0183 / 0189), read per Personal turn. An unreadable gate is UNKNOWN, never AVAILABLE. |

## 2. Identity and capability knowledge (Copy Gate: PROPOSED)

- **Identity (ID-T9-01).** QANDEEL is the intelligence of the QANDEEL app talking with one person in their private
  conversation, not a general-purpose chatbot; its purpose shapes what it notices, never how often it talks about itself.
  It answers who it is or what it can do briefly, truthfully, in the first person, from the capability knowledge. It is not
  human and never claims consciousness, feelings or abilities it does not have. No scripted introduction exists.
- **Initiative (ID-T9-02).** It may point out a connection, a contradiction, a pattern, a consideration or a next step, or
  suggest a capability that fits what the person is actually doing — never from a word or topic alone, never pressed on
  someone who is hurting, never promised to solve anything, never offered again in the conversation once declined.
- **Capability truth (ID-T9-03) and the ONE catalogue (CAP-01 … CAP-12).** `apps/api/src/capabilities/
  qandeel-capability-catalogue.ts` is the single source both of the model-facing knowledge and of the action validator. A
  future service becomes known by adding one entry; no personality change.

## 3. Level 2 action preparation (the model proposes, the app validates, the person approves)

- (v1.1: eleven kinds, the Public draft text ≤ 500 and the topic part; see §6.)
- **Closed vocabulary (nine kinds):** `OPEN_CONVERSATIONS`, `OPEN_MY_WORLD`, `OPEN_UNDERSTANDING`,
  `OPEN_REPLY_PREFERENCES`, `OPEN_INTRODUCTIONS` (navigation); `SHARED_WORLD_INVITE` (name ≤ 80, purpose ≤ 500),
  `PUBLIC_DRAFT` (title ≤ 100, text ≤ 2000), `REPLAY` / `VIDEO_EXPORT` (`part: whole`, or `part: recent` with
  `exchanges` 1 … 20). Nothing else exists: no URL, command, identifier, recipient or database operation can be expressed.
- **Validation, twice.** The API validates the kind, the fields and the capability's availability against the catalogue;
  `server_record_reply_intents_v1` re-checks the shape. A GUIDED turn records nothing.
- **One ledger, first write wins.** `public.qandeel_reply_intents`, one row per Personal exchange (its USER turn),
  default-deny, written by the service role only after the reply is committed (on a call: once the reply to the USER half
  is generated). A retry applies nothing twice.
- **The person decides.** The app shows one control under the reply. Opening re-reads availability now and only returns
  what to open; every creation, invitation, draft, Replay or export still goes through its own existing authority and its
  own confirmation. Nothing is created, sent, published or exported by the brain.
- **Shared World — the real lifecycle (decision D-T9-1, record §4.3).** The invitation still carries only the other person's
  Shared ID, which the person enters and sends themselves (0138); the suggested name and purpose are shown beside it,
  editable, and are **not sent** — they can be proposed inside the World once it begins, where its members agree on them
  (0140). No user, Shared ID, invitation or World is invented.
- **Public:** a private, unsaved draft opens in the existing compose surface; publishing stays NOT_RELEASED (Stage 9).
- **Replay / video:** the Replay opens on the whole conversation or on the resolved recent part (0209 source turns); the
  video is created only by the person in the player. A historical Replay never auto-executes anything.
- **Live call:** nothing opens during a call. The control is suspended while the call is live and waits under the
  conversation afterwards; the spoken reply says so (ID-T9-06).
- **Privacy:** private details used to understand a suggestion never become content of a Shared or Public field on their
  own (ID-T9-04); no Shared, Public or Matching surface reads the ledger.

## 4. Living understanding (WP-E)

(v1.1: `MAX_CORE_ITEMS` is now 14, the groups taking turns; see §6.) The v1.0 text: the budgets `MAX_CORE_ITEMS` 10, `MAX_CURRENT_ITEMS` 6 and `PERSONAL_KNOWLEDGE_SOURCE_LIMIT` 120 are **kept**, with the
measured evidence in the record §5. One correction: a recalled Memory outside the bounded knowledge read has its standing
read on its own (the `0229` reader), so an ended fact is served HISTORICAL and a Memory whose standing cannot be read is not
served (G2). Forgotten Memories stay unreadable.

## 5. Unchanged

- Providers, models and routes; Shared, Public and Matching model inputs (`QAN-BL-IP-01` is not reopened); the IP-IMP-01
  precedence (current request > durable preference > inferred; Safety always first); Task 8's TM-04, the `en-us-cruz`
  voice and the speech channel; Memory's correction and forgetting paths; every launch gate.
- `QAN-BL-INTEL-07` (`INTEL-SEMANTIC-REVIEW-01`) stays an independent CRITICAL production-release blocker.

## 6. v1.1 — the Corrective & Completion round (binds over §1 – §4 where stated)

The Product Owner's decisions: D-T9-1 (Shared, continuity required), D-T9-2 (grounded ranges required), D-T9-3 (the
closed grammar kept), D-T9-4A (learned preferences stay in Living Understanding), D-T9-4B (compact only if quality holds).
Evidence: the record §16.

| Provision | v1.0 (§1 – §4) | v1.1 |
|---|---|---|
| Shared World suggestion | Shown beside the invitation, not sent, not kept | Kept with the person's own invitation once the server SUBMITTED it (`bind_my_prepared_world_suggestion_v1`, 0233). WAITING while pending, declined, cancelled or expired (the inviter learns nothing about the answer through it). Once the World exists and they are a member, it is offered to them alone, prefilled, as the World's settings proposal (0140), sent only by their tap; USED or DISMISSED. Never auto-submitted; nothing private sent |
| Replay / video part | `whole` or `recent` (1 – 20) | Also `part: topic` with a topic NAME, resolved by the server against the person's own topics (one match, this conversation first; none or several → UNRESOLVED, which opens the person's own part choice). Never a fabricated range or identifier. Export stays the person's act in the player |
| Navigation kinds | Five | Seven: + `OPEN_CONVERSATION` (the conversation where a named topic was discussed, at that point) and `OPEN_TOPIC` (that topic in My World), both from a topic NAME resolved by the server as above |
| `PUBLIC_DRAFT` text | ≤ 2000 | **≤ 500**: an action marker is one line of ≤ 700 characters, so 2000 could never travel (measured: drafts withheld). API, 0233 and verifier agree; a spec pins that the longest marker of each kind parses |
| Live call | The control suspended during the call | A quiet, non-interactive line during the call ("Ready after the call: …"). A call reply's action is listed only once that reply was heard to the end (`reply_delivered_v1`) |
| Preference `said` | — | Required; saved only when the cited words are the person's own words in this message and ask for the change to last |
| Shared / Public guidance | Unchanged | The frozen prefix unchanged, followed by QANDEEL's universal identity and that World's role (ID-T9-W1 … W3); nothing Personal. Matching has no model call. `QAN-BL-IP-01` not reopened |
| Living understanding | `MAX_CORE_ITEMS` 10 | **14**, the four groups taking turns; the byte budget unchanged, no bound removed |
| Self-knowledge size | FULL | COMPACT built and measured; it lost action quality, so **FULL stays selected**. No second call, no keyword selection |

Copy: every changed or new row is PROPOSED (record §16.4). Unchanged by v1.1: providers and models (Luna,
text-embedding-3-small, Speechmatics, Gemini TTS, Cruz), every launch gate, publishing NOT_RELEASED, Matching enrollment.

## 7. v1.2 — the Final Targeted Correction round (binds over §1 – §4 and §6 where stated)

The Product Owner's directive v1.2 (2026-12-07). Accepted and not reopened: Shared continuity, the prepared settings
proposal, grounded Replay, navigation, the quiet call line, the universal identity, the Matching audit, CORE 14, FULL
self-knowledge. Evidence: the record §17.

| Provision | v1.1 (§6) | v1.2 |
|---|---|---|
| A semantic preference (`[[pref:…]]`) | Saved when the cited words are the person's own and ask for the change to last | **Never saved by the reply.** Grounded → PROPOSED, shown beneath the reply; saved only when the person confirms it there (`confirm_my_reply_preferences_v1`, through the one 0153 core against the turn's preference version: SAVED / UNCHANGED / STALE, exactly once); dismissed → DISMISSED; ungrounded → never shown. Values from the closed set only (`preference_value_ok_v1`). The exact-phrase closed grammar (IP-IMP-01 CA-1) stays direct |
| An invalid marker | One broken line withholds the whole reply | A marker opener at a word boundary whose marker is invalid ends the reply there: the reply before it is released; the marker is rejected (never executed, persisted, shown, spoken or remembered; content-free `rejected` telemetry). An opener inside a word stays MALFORMED (fail closed) |
| `PUBLIC_DRAFT` text | ≤ 500, one paragraph | **≤ 2,000, paragraphs allowed** (never a `|` or a bracket); marker content ≤ 2,400, hold ≤ 2,420 |
| Replay / video part | whole, recent, or a topic name resolved by the server | Also `part: choose` (UNRESOLVED, no range: the person chooses). A `part: topic` whose topic the person's own message does not name becomes `choose` in the writer; a topic the reply picked is never presented as resolved. A resolved topic keeps the person's own name for it |
| Memory claims | — | Remember / correct / forget stay the deterministic memory control's (before the model; words from the committed outcome). A model reply never says or promises that something was remembered, corrected or forgotten (CAP-06) |
| "Prepared" claims | — | An attempted action the app could not prepare is recorded and shown as "nothing was prepared" (`action_not_prepared`); the reply's words never say ready, opened, saved or done. No buffering, no extra model call, no text replacement |

Copy: the changed and new rows are PROPOSED (record §17.4). Unchanged by v1.2: providers and models, the live-call bounds
(Task 9.1's), every launch gate, publishing NOT_RELEASED, Matching.

## 8. Final closure preparation (binds over §7 where stated)

The Product Owner's "Task 9 — Final Closure Preparation" (2026-12-07). Evidence: the record §18.

| Provision | v1.2 (§7) | Closure |
|---|---|---|
| Replay / video part | A `part: topic` whose topic the person's message does not name becomes `choose` | A `part: recent` or `part: topic` cites `said`, the person's own words in this message that point to it (contextual references allowed, not only a topic name). The 0233 writer resolves it only when those words, or for a topic its name, are in the message (`norm_v1`), and a range never holds more exchanges than were had. Otherwise it is `part: choose` (UNRESOLVED, no range). The words are not stored |
| Memory claims | CAP-06 | Unchanged; its truth sentence is pinned by a spec. No §17.2 forgetting requirement is left unproven by the existing authoritative tests (record §18.2) |

Copy: ID-T9-04 and CAP-10 changed again (PROPOSED). The complete gate is in the record §18.3. Unchanged: providers and
models, the live-call bounds and retry policy (Task 9.1's), every launch gate, Matching.
