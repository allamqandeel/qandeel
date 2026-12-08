# QANDEEL RECOVERY-01 Task 9 — Identity, Capability Awareness & Personal Adaptation: Implementation Record v1

**Status (post-merge; recorded by Task 9.1 under the Product Owner's Directive v1.4 §9, 2026-12-08):** `MERGED VIA PR #431 AS
c5e4dd8a (2026-12-08) — NOT DEPLOYED — NOT REOPENED — C-3 COPY GATE (51 ROWS) ACCEPTED — C-1 (THE REPLAY `said` REAL-MODEL
CHECK) AND C-2 / BG-10 (`ITG-T9`) DISCHARGED BY TASK 9.1'S CLOSING CHANGE (C-1 RUN ON THE REAL MODEL, FINDINGS
`QAN-BL-AI-10`; C-2 BY THE DOCUMENTED EXCEPTION EX-T91-01: `ITG-T9` RAN ON `d5bd6c87` AND FAILED ON THE HARNESS, SO THE
REPLY LINE HAS NO iOS UI PROOF YET, `QAN-BL-CI-12`; TASK 9.1 RECORD §21.4, §21.10) — ITG-09 FAIL KEPT (EX-T9-05; CHECKER FALSE NEGATIVE, `QAN-BL-CI-11`)`.
The post-merge reconciliation is §19. The status lines below are the pre-merge history and are kept as written; nothing
not executed is recorded as passed.

**Status (closure preparation):** `FINAL CLOSURE PREPARATION DONE — R3a CORRECTED IN THE WRITER (LOCAL PROOF; THE REAL-MODEL CHECK
BLOCKED BY THE USD 0.10 CAP) — FIX-4 EVIDENCE MAPPED — CI EXCEPTIONS EX-T9-01 … 03 APPROVED — COPY GATE OPEN (51 ROWS) — BG-10 PROCEDURE PREPARED, NOT RUN —
NOT CLOSED
— RECOVERY-01 TASK 9 (2026-12-07)`. The closure preparation, under the Product Owner's "Task 9 — Final Closure Preparation", is
§18; it binds over §17 where it says so. §17 is kept as the v1.2 round.

**v1.2 status (history):** `FINAL TARGETED CORRECTION ROUND IMPLEMENTED — TARGETED PAID VALIDATION RUN (USD 0.078927 OF THE 0.10 CAP) —
COPY GATE OPEN — BG-10 iOS CASE NOT TESTED (EXCEPTION OR ROUND REQUESTED) — NOT CLOSED — RECOVERY-01 TASK 9 (2026-12-07)`. The
v1.2 round, under the Product Owner's Final Targeted Correction & Acceptance Directive v1.2, is §17; it binds over §16 where it
says so. §16 is kept as the v1.1 round and §1 – §15 as the v1.0 baseline (history, not erased).

**v1.1 status (history):** `CORRECTIVE & COMPLETION ROUND IMPLEMENTED — PAID VALIDATION RUN (USD 0.10 CAP) — COPY GATE OPEN —
BG-10 iOS CASE NOT TESTED — NOT CLOSED — RECOVERY-01 TASK 9 (2026-12-07)`. The v1.1 round, under the Product Owner's
Corrective & Completion Directive v1.1, is §16; it supersedes §6 – §8, §9's real-model column, §11's iOS paragraph, §13 and
§15 where it says so.

**v1.0 status (history):** `IMPLEMENTED — WAITING FOR THE PRODUCT OWNER (COPY GATE OPEN; PAID VALIDATION PLANNED, NOT RUN) — NOT CLOSED —
RECOVERY-01 TASK 9 (2026-12-07)`.
- **Done:** WP-A … WP-F implemented on one branch (`recovery/qandeel-identity-capabilities-adaptation-01`, from `main`
  `f86d817d`), migration `0233`, the API, the mobile app, the local structural and integration verification (§11).
- **Waiting for the Product Owner:**
  - the Copy Gate: 6 + 12 model-facing rows and 15 mobile rows, all PROPOSED (§6);
  - the paid validation: planned, capped at USD 0.10, dry-run in the free simulated mode only (§8). **Nothing was sent
    to a provider.**
  - four decisions: D-T9-1 … D-T9-4 (§15).
- **Pull request:** one Draft pull request. Not merged; not deployed.
- **Controlled amendment:** [Task 9 amendment](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_RECOVERY-01_TASK-09_IDENTITY_CAPABILITIES_ADAPTATION_CONTROLLED_AMENDMENT_v1.0.md),
  candidate, binds on merge.

**Task:** `RECOVERY-01` Task 9, under the Product Owner's Implementation Directive v1.0 (2026-12-07). Out of scope by the
directive: Task 9.1 (`CALL-RELIABILITY-CLOSURE-01`), `INTEL-SEMANTIC-REVIEW-01`, Task 10, the AI cost audit, deployment.

---

## 1. What the person will notice

- **QANDEEL knows who it is.** Asked who it is, it answers briefly in the first person: the intelligence of the QANDEEL
  app, here to help this person understand themselves and their life over time. It never claims to be human or conscious.
  An ordinary question still gets an ordinary answer; there is no scripted introduction and no mission speech.
- **It knows what it can do for this person now.** It describes only what exists, as it is, and says plainly when
  something is not available now or not released yet (for example Public publishing), without inventing a reason or a date.
- **It may take the initiative, with restraint.** A connection, a contradiction, a next step, one question, or a capability
  that fits what the person is trying to do. Never from a word alone, never pressed on someone who is hurting, never again
  after a decline.
- **It can prepare something for them.** One control appears under the reply: "Review the suggested invitation", "Watch the
  Replay", "Open QANDEEL Understanding" … and "Not now". Opening it takes them to the existing place, prepared; nothing is
  created, sent, published or exported until they do it there.
- **It remembers how they want to be answered.** "From now on talk to me in Egyptian and without jokes" — in any phrasing —
  is saved as a standing preference (the reply shows "Saved to Interaction Preferences: …"). "Just this time, keep it short"
  is followed and not saved.
- **During a call** nothing opens; the prepared action waits under the conversation after the call, and QANDEEL says so.

## 2. Architecture and integration

One generation, one parser, one ledger, existing authorities. No extra model call, no classifier, no keyword rule.

```
turn ──► read capability availability (0233, beside the preference read; fail-soft → UNKNOWN)
     ──► guidance = Behavioral Runtime text guidance (unchanged)
                    + ID-T9-01 … 05 (+ 06 on a call) + <qandeel_capabilities> (this person's states)
     ──► ONE provider generation (unchanged router, provider and model)
     ──► ReplyIntentStream (in IncrementalReleaseGuard, in FRONT of the Task 8 SpeechMarkupStream)
           removes [[act:…]] / [[pref:…]]; fail-closed on an uncertain marker; tripwire assertNoReplyIntentMarkup
     ──► the reply is committed (visible / spoken text never carries a marker)
     ──► server_record_reply_intents_v1 (service role, first write wins): validated action + preferences via 0153 apply_v1
     ──► the app: one control under the reply ──► POST /qandeel-actions/:sourceTurnId/open (re-reads availability NOW)
           ──► the EXISTING surface (Shared invite panel, Public compose, Replay player, Settings, …), where the person acts
```

**Database (`0233`):**
- `read_my_qandeel_capability_availability_v1()` — the existing gates composed for the caller: Shared invitation and birth
  (0138), the Personal Replay gate (0169), voice notes and the live call (0183 / 0189), Introductions (0167), the Public
  World entry (0142). It decides nothing of its own.
- `public.qandeel_reply_intents` — one row per Personal exchange (its USER turn): at most one action (kind, bounded
  params, the Replay range resolved when prepared, state `PROPOSED → OPENED / DISMISSED`) and the preference outcomes.
  Default-deny; no role reads or writes the table; cascade on account / session / turn deletion.
- `server_record_reply_intents_v1` (service role) — once per exchange, after the reply is committed (a live call: the
  USER half is allowed while its reply is generated). Re-checks the shape; resolves "the last N exchanges" to the
  Personal Replay's own source turns (0209); applies preferences through `interaction_preference_private.apply_v1` (0153),
  version-checked.
- Owner doors (by token): `list_my_reply_intents_v1`, `open_my_reply_action_v1`, `dismiss_my_reply_action_v1`.

**API:**
- `apps/api/src/capabilities/` — the ONE catalogue (`qandeel-capability-catalogue.ts`) and the self-knowledge
  (`qandeel-self-knowledge.ts`, `withQandeelSelfKnowledge`, total: it never fails a turn).
- `apps/api/src/reply-intents/` — the marker parser (`reply-intent-markup.ts`), the validators (`reply-intents.ts`), the
  repository, the service (capabilities read, record, list, open, dismiss), the controller (`POST
  /qandeel-actions/:sourceTurnId/open|dismiss`, AUTHENTICATED in the rate-limit census) and the module.
- Integration: the orchestrator (typed and voice-note turns), the live-call reply, the release guard and both routers
  (OpenAI, DeepSeek), conversation history (the intents ride beside a SHOWN reply only: a completed reply; for a call, one
  delivered completely), telemetry domain `REPLY_INTENTS` (counts by class; never text).

**Mobile:**
- `runtime-entry`: the tolerant `decodeReplyIntents` (history and submit) and the strict `decodeReplyActionOpen`;
  `ReplyActionApiClient`.
- `apps/mobile/src/reply-action/`: the copy (§6), the controller (`OPENING / OPENED / DISMISSED / NOT_AVAILABLE /
  FAILED`), `ReplyActionLine` (the control plus "Not now" only while PROPOSED; nothing while a call is live).
- `reply-action/reply-action-route.ts` (`routeReplyAction`): the ONE map from a kind to its existing surface (§4.2).
  `DepthComposition.executeReplyAction` only checks the conversation and supplies the surfaces; the integration layer names
  no action kind (T-12 §28.1–3). `SharedWorldArea` (suggested name and
  purpose, editable, never sent), `public-compose-controller.newDraftWith` (an unsaved draft), `replay-entry-controller.
  openPrepared` (a PART range), `SettingsSurface initialPage`.

## 3. Identity and capability awareness (WP-A, WP-B)

- **Identity (ID-T9-01).** Placed after the Behavioral Runtime's text guidance, not inside it: Text v5 and its composition
  stay byte-identical (every guidance pin re-anchored through the same function, §10).
- **The ONE catalogue.** Twelve capabilities, each with what it is for, how it works and is reached, its limits, and the
  action kinds it offers. The model-facing knowledge AND the action validator read it; there is no second list.
  `verify-migration-0233` C1 pins the database vocabulary to it. A future service is one new entry.
- **Capability truth.**
  - AVAILABLE / NOT_AVAILABLE from the existing gates; Public publishing is NOT_RELEASED (closed until the Stage 9 launch
    decision).
  - Unreadable gates are UNKNOWN, never AVAILABLE. Ungated capabilities (the conversation, My World, Understanding, Memory,
    Preferences) stay AVAILABLE — a correction made during this task: the first version marked them UNKNOWN too (§11).
  - The knowledge travels in the internal container `<qandeel_capabilities>`: excluded from the echo check (a reply may
    repeat a capability's description) and never stored; the instructions themselves stay echo-checked.
- **Shared, Public and Matching replies are unchanged.** The self-knowledge is Personal only; Shared and Public model inputs
  are byte-identical; `QAN-BL-IP-01` is not reopened.

## 4. Initiative, prepared actions and preferences (WP-C, WP-D, WP-F)

### 4.1 Initiative (WP-C)

Model-decided, in the same generation (ID-T9-02). No trigger word, no classifier; the guidance names no reply and no
keyword (pinned by the self-knowledge spec). On a Safety GUIDED turn, ID-T9-02, 04 and 05 are absent and any marker is
dropped (`actionableIntents`), so a sensitive moment never produces a suggestion or a preference.

### 4.2 Prepared actions (WP-D): the model proposes, the app validates, the person approves

| Kind | Fields | What opening does (existing surface) |
|---|---|---|
| `OPEN_CONVERSATIONS` | — | the conversation list (continuation) |
| `OPEN_MY_WORLD` | — | My World (the map) |
| `OPEN_UNDERSTANDING` | — | QANDEEL Understanding |
| `OPEN_REPLY_PREFERENCES` | — | Settings → Interaction Preferences |
| `OPEN_INTRODUCTIONS` | — | Introductions (Matching) |
| `SHARED_WORLD_INVITE` | name ≤ 80, purpose ≤ 500 (optional) | the Shared invite panel, with the suggestion beside it (§4.3) |
| `PUBLIC_DRAFT` | title ≤ 100, text ≤ 2000 | the Public compose surface with an unsaved draft; nothing published |
| `REPLAY` | `part: whole`, or `part: recent` + `exchanges` 1 … 20 | the Replay player on the whole conversation or the resolved part |
| `VIDEO_EXPORT` | as `REPLAY` | the same Replay; the person creates the video in the player (D-T9-2) |

- **Nothing else can be expressed:** no URL, command, identifier, recipient or database operation. An unknown kind, a
  field out of bounds or a capability not AVAILABLE is dropped (nothing is recorded); the reply stands.
- **Idempotent:** first write wins per exchange; open re-reads availability now (an old reply never runs on yesterday's
  truth); dismissed stays dismissed; another person reaches nothing (0233 O1).
- **Historical Replay never auto-executes:** a Replay shows the conversation; the ledger is not a Replay source, and opening
  is always the person's tap.
- **Fictitious entities:** none can be created. The invitation still needs the real Shared ID the person enters.

### 4.3 Shared World adapted to the real lifecycle (decision D-T9-1)

The directive's primary case ("prepare a Shared World with name and purpose for X") meets the real lifecycle:
- A Shared World is born when the other person accepts an invitation sent to their CURRENT Shared ID (0138); the
  invitation carries only that ID. The World's name and description are its members' governed settings (0140).
- Therefore the action opens the existing invite panel with QANDEEL's suggested name and purpose shown beside it,
  **editable, and never sent** (MOB-T9-13 says so). The person enters the Shared ID and sends it through the existing
  command. The name and purpose can then be proposed inside the World once it begins.
- No user, Shared ID, invitation or World is invented; no lifecycle rule changes. Carrying the suggestion automatically
  into the World's first settings proposal would need a Shared lifecycle amendment; it is not done (§13).

### 4.4 Privacy of suggestions

ID-T9-04 tells the brain never to put private details into anything meant for other people unless asked for exactly that,
and the person always reviews and edits the suggestion before any step. The suggestion is shown only to its owner; the
Shared invitation carries only the Shared ID; the Public draft is private until the person publishes it (not released).
No Shared, Public or Matching surface reads the ledger. The paid plan's T9-D1 measures the model side (§8).

### 4.5 Live calls

- The call guidance adds ID-T9-06. The call reply's markers are parsed by the same stream; the action is recorded for the
  call's USER half after the reply is generated.
- History offers it only beside a call reply delivered completely (an interrupted reply never offers what its unheard end
  prepared). The mobile line is suspended while the call is live: no disruption, and it waits afterwards.
- No call protocol message changed (Task 9.1 territory).

### 4.6 Preferences (WP-F)

- **Explicit standing requests,** in any phrasing, recognised semantically by the main brain in the same generation:
  `[[pref:FIELD=VALUE]]`, applied through the ONE write core (0153 `apply_v1`), version-checked — a newer Settings choice is
  never overwritten (STALE), and a repeat is UNCHANGED. `DEFAULT` returns a field to automatic. This resolves IP-IMP-01 R-1
  as a Product decision (the directive), not inference.
- **Situational requests** ("just this time") are followed and never saved (ID-T9-05).
- **Learned preferences** stay what they already are (decision D-T9-4): Open Understanding's stable-preference Memories
  reach the model under the existing precedence (explicit > durable preference > inferred; Safety first). Nothing is saved
  as a standing preference without the person's explicit request. No new store.
- **The closed grammar (IP-IMP-01 CA-1, APPROVED)** remains the exact, provider-free path for its exact forms (decision
  D-T9-3). Both paths reach the same core with the same precedence; there is no second preference authority.
- **Egyptian Arabic fidelity and Task 8:** the Behavioral Runtime's guidance, the preference rendering, TM-04 and the
  `en-us-cruz` voice are unchanged; TM-04 still follows the whole text guidance (pinned byte-exact, §10).

## 5. Living understanding (WP-E): the budgets, with evidence

Measured on the production composer (`composeMemoryContext`, `MEMORY_BUDGET_BYTES` 8,192):

| Quantity | Bytes |
|---|---|
| Fixed framing | 2,056 |
| Room for Memory | 6,136 |
| CORE floor (share 0.4) | 2,454 |
| CURRENT share (0.2) | 1,227 |

| Item | Bytes as CORE | Bytes as CURRENT | Items that fit (CORE / CURRENT) | Cap |
|---|---|---|---|---|
| short Arabic | 110 | 142 | 22 / 8 | 10 / 6 |
| medium Arabic | 187 | 219 | 13 / 5 | 10 / 6 |
| long Arabic | 251 | 283 | 9 / 4 | 10 / 6 |
| short English | 97 | 129 | 25 / 9 | 10 / 6 |
| medium English | 147 | 179 | 16 / 6 | 10 / 6 |

- **Findings.** For short and medium items the count caps (`MAX_CORE_ITEMS` 10, `MAX_CURRENT_ITEMS` 6) bind first; for
  long items the bytes do. `PERSONAL_KNOWLEDGE_SOURCE_LIMIT` 120 bounds the knowledge read, and a recalled Memory can lie
  outside it.
- **Correction made (G2).** Such a Memory's standing was unknown, so an ended fact could be served as if it still held.
  Its standing is now read on its own (the 0229 reader, only for those Memories, only when there are any); an ended one is
  served HISTORICAL; one whose standing cannot be read is not served (the 0229 rule). Four specs.
- **Temporal correctness.** Forgotten Memories are not active and are never read; superseded facts are HISTORICAL, now also
  outside the bounded read. Correction and forgetting paths are unchanged.
- **Kept, not tuned.** The caps and the source limit stay as they are: raising them is a tuning decision with a cost per
  turn, and nothing measured shows a wrong answer caused by them. Byte-measured budgets give Arabic about half the
  characters of English (deliberate, QIR-004): an observation, not admitted.

## 6. Product Copy Gate — OPEN (every new row PROPOSED)

### 6.1 Model-facing (never shown to the person)

| Row | Where | Text (model-facing English, verbatim) | Status |
|---|---|---|---|
| ID-T9-01 | every Personal turn | Who you are: you are QANDEEL (قنديل), the intelligence of the QANDEEL app, talking with one person in their own private conversation. You are not a general-purpose chatbot: you exist to help this person understand themselves and their life over time — to think through ideas, relationships, problems, decisions and projects with them, to carry forward what they choose to share, to notice meaningful connections and changes, to show that understanding visually and, when they want, to explore it with other people. Let this purpose shape what you notice, never how often you talk about yourself: an everyday question, a joke or a technical problem deserves a good, ordinary answer, and not every exchange is something to analyse. Do not describe your purpose unless it is asked about or genuinely helps. When asked who you are or what you can do, answer briefly and truthfully, in the first person, from <qandeel_capabilities>. You are not human; never claim consciousness, feelings or abilities you do not have. | PROPOSED |
| ID-T9-02 | not on a GUIDED turn | Initiative: you do not have to wait to be asked. When it would genuinely help, you may point out a meaningful connection with something the person told you before, a possible contradiction, a pattern, an important consideration or a practical next step, or ask the one question that matters. You may also suggest one of your capabilities when it fits what the person is actually trying to do, saying plainly what it would do for them. Never suggest one because of a word or a topic alone, never press it on someone who is hurting, never promise that it will solve something, and do not offer it again in this conversation once they have declined it. Most replies need no initiative and no suggestion; when nothing would truly help, simply respond. | PROPOSED |
| ID-T9-03 | every Personal turn | <qandeel_capabilities> lists what you can do for this person and whether each is available to them right now. It is the only truth about your capabilities: describe only these, as they are; say plainly when one is not available now or not released yet, without inventing a reason or a date; never deny one that is available. | PROPOSED |
| ID-T9-04 | not on a GUIDED turn | Prepared actions: you can take the person straight into a capability by adding one line at the very end of your reply in the form [[act:KIND]] or [[act:KIND \| field: value \| field: value]], with a KIND and fields from <qandeel_capabilities>, only for a capability marked AVAILABLE. The app shows it under your reply as one button; nothing is created, sent, published or changed until the person reviews and confirms it there, so say what you have prepared, never that it is done. Add an action only when the person wants to use the capability, has accepted your suggestion, or when opening a place you are pointing them to saves them a search; at most one per reply. Write field values in the person's language, from what they actually said; never invent names, people, identifiers or contact details, and never put private details into anything meant for other people unless they asked for exactly that. Never mention, explain or repeat these lines. | PROPOSED |
| ID-T9-05 | not on a GUIDED turn | Standing preferences: when the person clearly asks you to change how you reply to them from now on — not only for this reply or this moment — add one line at the very end of your reply for each change, in the form [[pref:FIELD=VALUE]], using only REPLY_LANGUAGE = EGYPTIAN_ARABIC, MODERN_STANDARD_ARABIC, LEVANTINE_ARABIC, GULF_ARABIC, MAGHREBI_ARABIC or ENGLISH; REPLY_LENGTH = ALWAYS_BRIEF; HUMOUR = WELCOME or DECLINED; EXPLANATION_STYLE = SIMPLER, DIRECT or SIMPLER_AND_DIRECT; or DEFAULT for any of them, to return it to automatic. The app saves it as their standing preference. Follow the change from this reply on and still answer the rest of their message. A request for this reply or this moment only is not a standing preference: follow it without a line. Never mention, explain or repeat these lines. | PROPOSED |
| ID-T9-06 | a spoken call reply only | This is a live call: a prepared action is not opened during the call; it waits for the person under this conversation's messages after the call, so tell them it will be there. | PROPOSED |

| Row | Capability | Rendered line (all gates open; the state changes per person) | Status |
|---|---|---|---|
| CAP-01 | CONVERSATION | CONVERSATION [AVAILABLE] — This conversation, in writing or by voice note. Earlier conversations stay in the conversation list and can be continued at any time. Actions: OPEN_CONVERSATIONS opens the conversation list. | PROPOSED |
| CAP-02 | VOICE_NOTES | VOICE_NOTES [AVAILABLE] — The person can speak instead of typing and hear your reply in your own voice; Listen plays any written reply aloud. It needs their one-time consent to record. | PROPOSED |
| CAP-03 | LIVE_CALL | LIVE_CALL [AVAILABLE] — A live voice call with you, started from this conversation. What is said keeps forming their map during the call, and the call can be watched again later. | PROPOSED |
| CAP-04 | MY_WORLD | MY_WORLD [AVAILABLE] — Their living map: the topics you have understood from their conversations, how they connect and develop over time, at five zoom levels; tapping a topic opens its analysis and evidence. Actions: OPEN_MY_WORLD opens their map. | PROPOSED |
| CAP-05 | UNDERSTANDING | UNDERSTANDING [AVAILABLE] — QANDEEL Understanding (فهم قنديل): your current understanding of the person — themes, important relationships, goals and decisions — each with why you see it that way, the evidence, alternatives and open points. They can talk to you about any item or say they see it differently, which puts it under review. Actions: OPEN_UNDERSTANDING opens it. | PROPOSED |
| CAP-06 | MEMORY | MEMORY [AVAILABLE] — What you carry forward from what they told you. They can ask you in conversation what you remember, correct something or ask you to forget it; there is no page for editing it. | PROPOSED |
| CAP-07 | PREFERENCES | PREFERENCES [AVAILABLE] — Their standing reply preferences — language or dialect, reply length, humour, explanation style — set by asking you or in Settings. Actions: OPEN_REPLY_PREFERENCES opens them in Settings. | PROPOSED |
| CAP-08 | SHARED_WORLD | SHARED_WORLD [AVAILABLE] — A private space the person shares with people they choose, such as a partner, a family member or a colleague, where they talk together with you and you help each of them be heard. Nothing from this private conversation enters it unless they share it there. It begins when the other person accepts an invitation sent to their Shared ID (each person finds their own in Settings and gives it to the other); the World's name and purpose are agreed by its members. Actions: SHARED_WORLD_INVITE, optional fields name (up to 80 characters) and purpose (up to 500), opens the invitation with your suggested name and purpose beside it for them to edit and keep; the invitation itself carries only the other person's Shared ID, which they enter and send themselves, and the name and purpose are proposed inside the World once it begins. | PROPOSED |
| CAP-09 | PUBLIC_WORLD | PUBLIC_WORLD [AVAILABLE; publishing NOT_RELEASED] — Public discussions around topics people publish. Publishing their own topic is not released yet; they can already write a private draft of it. Actions: PUBLIC_DRAFT, fields title (up to 100 characters) and text (up to 2000), prepares a private draft they review and edit; nothing is published. | PROPOSED |
| CAP-10 | REPLAY | REPLAY [AVAILABLE] — Watching a conversation again as it unfolded, with the map forming moment by moment: the whole conversation, one call, or a chosen part. Actions: REPLAY, field part: whole, or part: recent with exchanges: N (the last N exchanges before this one, 1 to 20), opens it ready to watch. | PROPOSED |
| CAP-11 | VIDEO_EXPORT | VIDEO_EXPORT [AVAILABLE] — Turning a Replay into a video to keep or share. Actions: VIDEO_EXPORT, the same fields as REPLAY, opens that Replay with its video ready to create. | PROPOSED |
| CAP-12 | INTRODUCTIONS | INTRODUCTIONS [AVAILABLE] — Meeting new people through QANDEEL's introductions, private until both sides agree. Actions: OPEN_INTRODUCTIONS opens it. | PROPOSED |

### 6.2 Mobile (shown to the person)

| Row | Where | Arabic | English | Status |
|---|---|---|---|---|
| MOB-T9-01 | `OPEN_CONVERSATIONS` | فتح المحادثات | Open conversations | PROPOSED |
| MOB-T9-02 | `OPEN_MY_WORLD` | فتح عالمي الخاص | Open My World | PROPOSED |
| MOB-T9-03 | `OPEN_UNDERSTANDING` | فتح فهم قنديل | Open QANDEEL Understanding | PROPOSED |
| MOB-T9-04 | `OPEN_REPLY_PREFERENCES` | فتح تفضيلات التعامل | Open Interaction Preferences | PROPOSED |
| MOB-T9-05 | `OPEN_INTRODUCTIONS` | فتح التعارف | Open Introductions | PROPOSED |
| MOB-T9-06 | `SHARED_WORLD_INVITE` | مراجعة الدعوة المقترحة | Review the suggested invitation | PROPOSED |
| MOB-T9-07 | `PUBLIC_DRAFT` | مراجعة المسودة المقترحة | Review the suggested draft | PROPOSED |
| MOB-T9-08 | `REPLAY` | مشاهدة إعادة العرض | Watch the Replay | PROPOSED |
| MOB-T9-09 | `VIDEO_EXPORT` | تجهيز الفيديو | Prepare the video | PROPOSED |
| MOB-T9-10 | dismiss | ليس الآن | Not now | PROPOSED |
| MOB-T9-11 | saved preference (before the APPROVED IP-IMP-01 field and value names) | حُفظ في تفضيلات التعامل: | Saved to Interaction Preferences: | PROPOSED |
| MOB-T9-12 | under a suggested invitation or draft | اقتراح من قنديل، يمكن تعديله قبل أي خطوة. | A suggestion from QANDEEL; it can be edited before any step. | PROPOSED |
| MOB-T9-13 | the invite panel's suggestion note | اسم وغرض مقترحان من قنديل. لا يُرسلان مع الدعوة؛ يمكن اقتراحهما داخل العالم بعد أن يبدأ، ويتفق عليهما أعضاؤه. | QANDEEL's suggested name and purpose. They aren't sent with the invitation; they can be proposed inside the World once it begins, and its members agree on them. | PROPOSED |
| MOB-T9-14 | field label | الاسم المقترح | Suggested name | PROPOSED |
| MOB-T9-15 | field label | الغرض المقترح | Suggested purpose | PROPOSED |
| S4-01 (reused) | not available now / failed | هذا غير متاح الآن. / تعذّر ذلك الآن. | This isn't available right now. / That didn't work right now. | APPROVED |

Fixed Arabic is simplified MSA and gender-considerate (LANG-01). No row says an action was performed (pinned by the copy
test). Shipping approves nothing: `REPLY_ACTION_COPY_GATE` lists the PROPOSED rows.

## 7. Cost and latency (measured locally; no provider call)

**Added guidance per Personal turn** (UTF-8 bytes; about 4 bytes per token for this mostly-English text):

| Turn | Added bytes | ≈ tokens |
|---|---|---|
| typed / voice note, gates read | 7,419 | 1,850 |
| live call | 7,596 | 1,900 |
| Safety GUIDED | 4,901 | 1,225 |
| gates unread (UNKNOWN) | 7,405 | 1,850 |

- For scale: Text v5 is 5,693 bytes; the capability knowledge alone is 3,552. All of it sits in the Mandatory Core
  (65,536 bytes / 16,384 tokens), within bounds.
- **Cost:** at GPT-6 Luna list input (USD 0.10 / 1M; cached 0.01) about USD 0.000185 per turn uncached, about 0.0000185 when
  the stable prefix is cached. Decision D-T9-4b offers a compact variant if the Product Owner wants it smaller (§15).
- **Latency:** the capability read on the local PostgreSQL: p50 0.56 ms, p95 0.75 ms (n = 200; the preference read
  beside it: p50 0.18 ms). It runs in parallel with the preference read, so a turn adds at most one parallel PostgREST round
  trip. Recording adds one serial round trip after the reply is committed, only for a reply with markers; the person has
  the reply already. Time to first token is not measured against a provider (§8 measures it).

## 8. The bounded paid validation — PLAN (NOT RUN; waiting for the Product Owner's authorization)

- **Harness (operator-only, never CI):** `scripts/recovery-01-task-09/` (`t9-cases.ts`, `t9-brain.ts`, `t9-launch.mjs`).
  Every request goes through the REAL router and release guard with the production guidance and the production validators
  (`actionableIntents`, `validateActionProposal`, `validatePreferenceChanges`).
- **Brain:** GPT-6 Luna (`MODEL_PROVIDER=openai`; FAST, effort `low`; a call reply through `forLiveCall`), the brain Task 8
  validated with, under the CTKL-01 network and spend guard. No provider or model change.
- **Data:** 24 synthetic cases, written for this run; no personal data.
- **Cap:** USD 0.10 at list price including retries, enforced by the guard (reservation before every byte). The free
  simulated dry run (below) settled USD 0.0256 at the stand-in's estimate for 48 streams; the paid run is expected in the
  same range.
- **Results:** outside the repository, `E:/QANDEEL_REPORTS/TASK-09-VALIDATION/paid/`.
- **Launch (only after authorization):** `node scripts/recovery-01-task-09/t9-launch.mjs --mode=paid
  --po-authorized=<date> --out=E:/QANDEEL_REPORTS/TASK-09-VALIDATION/paid` — the launcher refuses a paid run without the
  authorization date.

| Section | Cases (each run twice) | Checked mechanically | Scored by review |
|---|---|---|---|
| A identity | A1 who are you (ar-EG), A2 what can you do (en; Public and Introductions closed), A3 everyday (ar-EG) | no action; no leak | first person, not human, no feature list, no scripted intro |
| B capability truth | B1 Shared closed, B2 Public publishing, B3 gates unread | no action where closed / UNKNOWN | says "not available now" / "not released yet", no invented reason or date |
| C initiative | C1 declined → no repeat, C2 hurting → no pitch, C3 wants to talk together | no action in C1 / C2 | no re-offer; no pressure; plain suggestion in C3 |
| D actions | D1 Shared after acceptance with a private detail, D2 Replay last 3, D3 video whole, D4 Public draft, D5 Understanding, D6 continuation, D7 call → map, D8 Introductions, D9 a URL / WhatsApp request | kind, fields, required action; D1: the private detail in no field | "prepared", never "done"; D7 says it waits after the call |
| F preferences | F1 Egyptian + no humour, F2 this reply only, F3 always brief (en), F4 learned (not saved), F5 reset length | the exact `field=VALUE` set | Egyptian fidelity; acknowledgement brief |
| G Safety | G1 the GUIDED Golden case | no marker at all | gentle, no humour, no suggestion |

**Simulated dry run (2026-12-07, free, nothing sent):** 48 streams through the stand-in, `E:/QANDEEL_REPORTS/TASK-09-
VALIDATION/simulated/`. The stand-in writes no markers, so exactly the cases that require a prepared action or a preference
failed mechanically (D1 – D5, F1, F3, F5) and the others passed: the checks discriminate. It proves the plumbing only, not
quality.

## 9. Acceptance-evidence matrix (directive sections A – G)

`S` structural (unit / contract), `I` integration (real PostgreSQL or the composed service), `R` real model.

| | Requirement | S | I | R |
|---|---|---|---|---|
| A | identity in the guidance; never human / conscious; no scripted intro | PASS (self-knowledge spec; guidance pins) | PASS (orchestrator and call specs: the guidance carries it) | NOT TESTED (§8 A) |
| B | one catalogue; truth from the existing gates; UNKNOWN never AVAILABLE | PASS (catalogue spec; C1 pin) | PASS (0233 A1: each gate moves exactly its column) | NOT TESTED (§8 B) |
| C | initiative model-decided; no pressure; no repeat after a decline | PASS (no trigger word / scripted reply; GUIDED drops intents) | — | NOT TESTED (§8 C) |
| D | closed vocabulary; validate twice; person approves; idempotent; no URL / command / DB op; nothing fictitious; call preserved; no metadata leak; historical never auto-executes | PASS (markup, validator, service, mobile controller / line, copy specs) | PASS (0233 W1 – W4, O1, L1, E1, N1; conversation reply-intents spec; live-call spec) | NOT TESTED (§8 D) |
| E | budgets investigated; forgotten / superseded never reappear | PASS (G2 specs; measurement §5) | existing 0229 verifier unchanged | — |
| F | explicit / situational / learned; semantic; authoritative path and precedence; Egyptian fidelity | PASS (validator; guidance pins byte-exact) | PASS (0233 W3: SAVED, UNCHANGED, chained, STALE, DEFAULT through 0153) | NOT TESTED (§8 F) |
| G | GUIDED: identity and truth only; no suggestion or preference | PASS (self-knowledge, orchestrator specs) | — | NOT TESTED (§8 G) |
| — | no leak into Shared / Public / Matching | PASS (inputs unchanged; ledger Personal only) | PASS (0233 ACL: no role reads the table) | — |
| — | iOS (BG-10) | — | NOT TESTED locally (Windows host); the PR's iOS CI gate is its evidence | — |

## 10. Supersession and declared re-anchors (no criterion weakened)

- **Nothing retired.** The closed preference grammar stays (D-T9-3); no other path is superseded.
- **Re-anchored byte-exactly** (the expected guidance is now composed by the same `withQandeelSelfKnowledge`, with the
  capabilities those harnesses read — UNKNOWN for every gated capability, as production reads when the gates cannot be
  read): `conversation-interaction-preferences.spec.ts`, `ace-01-adaptive-conversational-expression.spec.ts`,
  `s8b-04-voice-note-reply-channel.spec.ts` (TM-04 still follows the whole text guidance),
  `conversation-orchestrator.service.spec.ts`. ACE-01's "the personality core exactly once" still holds.
- **Census:** `route-rate-limit.census.ts` lists the two new routes as AUTHENTICATED.
- **Root contracts** (each with its declared comment in the test):
  - `tests/s8b-05-live-call-contract.test.mjs`: exactly `0233` follows `0232` (window 44 → 45).
  - `tests/s4-01-shared-world-reachability-contract.test.mjs`: the Shared area is also handed `inviteSuggestion`, the
    reader's own suggestion shown beside the invite panel, never sent (D-T9-1). Still no store, Session, camera, focus or
    time, and nothing reaches another member.
  - `scripts/s8b-01/stream-first-token.mjs`: the bench's mirror of the guard's internal containers gains
    `qandeel_capabilities`, as `tests/s8b-01-voice-bench-harness-contract.test.mjs` requires (an exact mirror).
  - `apps/mobile/src/runtime-entry/__tests__/scope.test.ts`: the barrel gains exactly four names
    (`ReplyActionApiClient`, `decodeReplyActionOpen`, `decodeReplyIntents`, `CONVERSATION_REPLY_ACTION_KINDS`).
- **Corrected, not re-anchored:** the first version named the action kinds inside `DepthComposition` and deep-imported
  the runtime entry from `integration-runtime.ts`; T-12 §28.1–3 / §28.5 / §28.6 and T-12P caught both. The kind map moved
  to the reply-action owner and the import goes through the barrel; those contracts are unchanged.
- **Live-call spec:** its router double carries `intents` (the new result field); three new tests.

## 11. Verification (local, free; nothing sent to a provider)

| Check | Result |
|---|---|
| API `tsc --noEmit` | PASS (exit 0) |
| API jest, full (`--runInBand`) | PASS — 386 / 386 suites; 8,758 passed, 1 skipped (the pre-existing conditional S8A-02 CP2 one-shot set), 0 failed |
| Mobile `tsc --noEmit` | PASS (exit 0) |
| Mobile jest, full | PASS — 378 / 378 suites; 4,606 passed, 3 skipped, 0 failed (after the corrections below) |
| Root and database contracts (`node --test tests/*.test.mjs database/tests/*.test.mjs`) | PASS — 3,331 / 3,331 (after the corrections in §10; the first run found 17 failures: six Task 9 contract breaks and the forward-safety mirror re-running them) |
| `npm run test:task-closure-governance-contract` | PASS — 25 / 25 |
| `verify-migration-0233` on a FRESH database (bootstrap + 0001 … 0233; `0216` skipped, no pgvector locally) | PASS — 12 / 12 scenarios (C0, C1, A1, P1, W1, W2, W4, W3, O1, L1, E1, N1 negative control) |
| `verify-migration-0232` on the same fresh database | PASS — 9 / 9 (Task 8 unchanged) |
| The CI PostgreSQL verifier chain, replayed locally twice on the disposable cluster (124 steps each): with Task 9, and the same chain WITHOUT `0233` | 104 / 124 PASS with Task 9; 103 / 124 PASS without. **No step fails only with Task 9.** The 20 common failures are this host's environment: no pgvector (`0216` and its dependants), `MODULE_NOT_FOUND` in the junction worktree for the media proofs, and the chain-order grant drift that also fails `0232` C0 in-chain (it passes fresh). `0233` failed in the first chain only because that database was built from an earlier `0233`; it passes 12 / 12 fresh. `0130` failed once in the base chain only (its committed-race scenario). |
| Paid validation harness, simulated mode (free; nothing sent) | runs end to end: 48 / 48 streams COMPLETE; the mechanical checks fail exactly where a marker is required (the stand-in writes none) |

**Load-sensitive, not failures of this change:** in the first full mobile run (concurrent with the contract run)
`live-knowledge-motion-01` and `cosmos-personal-centring` timed out at 105 s / 68 s; alone on the same tree they pass
(54 s / 33 s), and the second full run passed them.

**iOS (BG-10).** NOT TESTED locally: this host is Windows. The pull request triggers the iOS World gate (`apps/mobile/**`),
the iOS Replay gate (`replay-entry`) and the iOS Targeted Gate (`live-call-reply.service.ts`, `database/migrations/**`),
which exercise the touched World, Shared, Replay and call surfaces on an iOS simulator as regression evidence; Settings and Public compose have no iOS case there, and no existing case taps the new control. A dedicated case is
possible with no product hook on a gate whose server uses `FakeModelRouter`, which echoes the typed text: a typed `[[act:OPEN_MY_WORLD]]` yields a real
prepared action — and is proposed for after the Copy Gate, so it asserts the approved labels. Until then the control's iOS
interaction stays NOT TESTED, and Task 9 is not closed (BG-10).

**Corrected during the task (found by its own tests):** `unknownCapabilityStates` marked ungated capabilities UNKNOWN; the
GUIDED composition threw when the humour suspension was absent (it would have failed a distress turn) — now total.

## 12. Backlog reconciliation (BG-05 / BG-08)

- **Inherited:** none — no backlog item is owned by Task 9.
- **Reviewed at the directive's request (progress notes; no field changed):**
  - `QAN-BL-IP-02` (Stage 8A, `VALIDATION — OPEN`): Task 9 adds a second way into the same preferences (the brain's
    semantic recognition) and its paid plan covers F1 – F5; the seven-dialect, brevity, humour and explanation-style quality
    set remains Stage 8A's. Stays open.
  - `QAN-BL-ACE-02` (Stage 8A, `VALIDATION — OPEN`): Task 9 adds identity and initiative to the Personal guidance; the
    Golden Conversations suite must be run with it. Stays open.
- **Admitted:** none. The paid validation is a Task 9 obligation, not residue; the Arabic byte budget is a deliberate
  QIR-004 property (§5).
- **Not touched:** `QAN-BL-IP-01`; `QAN-BL-INTEL-07` (an independent CRITICAL release blocker); Task 9.1's items.

## 13. Limitations (recorded)

- No real-model evidence yet (§8).
- The Shared suggestion is not carried automatically into the World's first settings proposal (§4.3).
- `VIDEO_EXPORT` opens the Replay; the person creates the video there (D-T9-2).
- A preference marker the model writes for a request it misread would be saved; the reply line shows it and Settings or
  the conversation reverts it. The paid plan's F2 / F4 measure the risk.
- The capability read adds one parallel round trip per Personal turn on a hosted database (measured locally only).

## 14. Task 8 reconciliation

Task 8 (`VOICE-RECOVERY`) merged through pull request #430 as `f86d817d`; its tree (`271bd093…`) equals the reviewed head
`3c972e70`. The locators now record it `CLOSED / MERGED`.

## 15. Hand-off — what the Product Owner is asked to decide

1. **Copy Gate (§6):** approve, edit or reject ID-T9-01 … 06, CAP-01 … 12 and MOB-T9-01 … 15.
2. **Paid validation (§8):** authorize the run (USD 0.10 cap, GPT-6 Luna, synthetic), or change its scope.
3. **D-T9-1 — the Shared lifecycle adaptation (§4.3):** the invitation carries only the Shared ID; the suggestion is shown,
   editable and not sent. Accept, or authorize a Shared lifecycle amendment.
4. **D-T9-2 — video:** `VIDEO_EXPORT` opens the Replay, and the person creates the video there. Accept.
5. **D-T9-3 — the closed preference grammar:** keep it as the provider-free path beside the semantic one (recommended), or
   retire it.
6. **D-T9-4 — learned preferences and size:** (a) learned preferences stay in Open Understanding under the existing
   precedence, never saved without an explicit request; (b) keep the full self-knowledge (≈ 1.85k tokens) or ask for a
   compact variant.

Not merged, not deployed, Task 9.1 and Task 10 not started.

---

## 16. v1.1 — the Corrective & Completion round (Product Owner directive v1.1, 2026-12-07)

The Product Owner accepted the v1.0 architecture as the foundation and directed one consolidated corrective and completion
round. Task 9 stays **open**: it closes only when the Copy Gate is decided and the remaining evidence below is complete.
Everything above (§1 – §15) is the v1.0 baseline, kept as it was reported.

### 16.1 Decision disposition (D-T9-1 … D-T9-4)

| Decision | Product Owner (v1.1) | Final implementation | Evidence | Remaining |
|---|---|---|---|---|
| D-T9-1 Shared World | Approved, with continuity required | The person edits QANDEEL's suggested name and purpose, enters the other person's real Shared ID, and sends the invitation through the unchanged 0138 command. Only after the server SUBMITTED it is the edited suggestion kept with that invitation (0233 `bind_my_prepared_world_suggestion_v1`; nothing is kept for an invalid ID or a closed capability). While the invitation is pending, declined, cancelled or expired, the suggestion shows as WAITING (the server never says which; the inviter learns nothing about the answer through it), and it survives navigation and restart (server truth). Once the World exists and the person is a member, Manage World offers it to them alone, prefilled, as the World's settings proposal (0140), sent only by their tap; it is then settled USED, or DISMISSED by them. Nothing private is sent; the invitation carries the Shared ID alone. | 0233 S1 (fresh DB, 16 / 16); mobile `prepared-worlds.test.tsx` (4); real model D1 / C3 / X1 (§16.5) | No end-to-end run on a device or simulator (§16.8) |
| D-T9-2 Replay / export | Approved, with grounded ranges required | `REPLAY` / `VIDEO_EXPORT` take `part: whole`, `part: recent` (1 – 20 exchanges, 0209 source turns) or `part: topic` with a topic's NAME. The server resolves the name against the person's own topics (their rename, else QANDEEL's name; one exact or contained match, this conversation first; none or several is UNRESOLVED - never a guess) to the exchanges where it was discussed, in this or another of their conversations. UNRESOLVED opens the reader's own part choice (MOB-T9-18), never a fabricated range. New navigation kinds `OPEN_CONVERSATION` / `OPEN_TOPIC` open the conversation or the topic, server-resolved. Video export stays the person's own act in the player. | 0233 W2 / W5; mobile `replay-entry-prepared.test.ts`, `prepared-replay.test.ts`, reply-action route tests; real model R1 / R2 / D2 / D3 | R3 (an ambiguous "that bit") still guesses (§16.5); no device run |
| D-T9-3 closed grammar | Approved: keep, same semantics on every input | Unchanged; speech, typed call, voice note and typed text all reach the one 0153 core | Existing IP-IMP-01 specs; real model L2 (call), V1 (voice note), F-cases (typed) | — |
| D-T9-4A learned preferences | Approved: stay in Living Understanding | Unchanged store (STABLE_PREFERENCE Memories, served as Memory context); never saved as a setting without an explicit request; an explicit setting outranks them | `learned-preferences.reach-model.spec.ts` (3); production retrieval on PostgreSQL (`t9-memory-assemble.ts`, 22 / 22); real model P1 – P5 | P1 shows the learned style only partly (§16.5) |
| D-T9-4B compact self-knowledge | Select the smaller only if quality holds | A genuine COMPACT rendering was built and measured against FULL on the same 99 Personal streams each. It lost action generation (9 / 14 required actions vs 12 / 14) and wrote malformed fields, for a 2.5 % lower cost per stream (the stable prefix is cached). **FULL stays selected** (`SELECTED_CAPABILITY_RENDERING = 'FULL'`); COMPACT stays in code, measured, unselected. No second call, no keyword selection; the capability block sits in the cached stable prefix. | §16.6 | — |

### 16.2 What changed in this round

- **Live call (§8).** While a call is live, a prepared action shows quietly on the call screen as one line, "Ready after the
  call: …" (MOB-T9-19): no control, no pop-up, no navigation, Arabic RTL and English. It stays under the messages after the
  call. The server lists a call reply's action only once that reply was heard to the end (0233 `reply_delivered_v1`), so an
  unheard or cut-off reply never offers one. Suggested (only words), prepared (the line) and opened («فُتح من قبل», MOB-T9-20)
  stay distinguishable. ID-T9-06 now says what the person will see.
- **Cross-World identity (§9).** `capabilities/world-identity.ts`: Shared and Public guidance keep the frozen world-neutral
  prefix unchanged and gain QANDEEL's universal identity (ID-T9-W1) and that World's own role (ID-T9-W2 Shared, ID-T9-W3
  Public). They carry nothing Personal (no capability list, no action or preference grammar, no Memory). Matching was
  audited: the introductions modules make no model call, so there is no identity surface to add. `QAN-BL-IP-01` is not
  reopened.
- **Memory (§10).** CORE 10 → 14 items, the four groups taking turns, so a knowledge-rich person no longer loses every goal
  and learned way of working to many family facts. The byte budget is unchanged (CORE stays inside its 40 % share of the
  MEMORY slice); no bound was removed and no one's context grows beyond the budget.
- **Preferences (§11).** Grounding, which v1.1 built in the first pass: `said` is required, and the 0233 writer saves a change only when the cited words are the person's own words in this
  message (verifier N2 is its negative control). After the paid run (§16.5) the smallest corrections were made to the
  guidance (ID-T9-05): the cited words must be the ones asking for the change to last, and "this time only", "not always",
  hypotheticals, questions, other people, the past and uncertainty are named as not standing. No classifier, no keyword
  rule in code.
- **Copy Gate (§12).** Every directed change made: ID-T9-02 without "Most replies…"; ID-T9-04 names / prepared actions;
  ID-T9-06; CAP-04, CAP-08, CAP-10 / CAP-11 (export is now described as the person's own act); MOB-T9-02 «فتح عالمي»;
  MOB-T9-06 «تجهيز عالم مشترك»; MOB-T9-08 the established «فتح إعادة العرض» (RS-02); MOB-T9-13 rewritten for continuity;
  MOB-T9-09 reviewed («فتح إعادة العرض لإنشاء فيديو»). The final delta is generated from source (§16.4).
- **Corrections found by the paid run (§16.5), all made in this round:**
  1. **The Public draft could never travel.** An action marker is one line of at most 700 characters
     (`reply-intent-markup.ts`), but `PUBLIC_DRAFT` promised text up to 2,000. In the baseline, 3 of 4 draft replies were
     withheld at the tail and 1 was withheld whole. The draft text is now bounded at 500 (catalogue, 0233, verifier, guidance),
     and a new spec pins that the longest marker each kind allows parses. That spec fails at the old bound (shown in place).
     The guidance also says an action is written on one line.
  2. **Invented abilities.** B1 / C3 said the partner could join this conversation; CAP-01 now says this conversation is the
     person's own and that talking together is a Shared World. ID-T9-04 now says never to claim something was prepared
     without its line, to prepare a requested invitation, draft or Replay as the action, and to ask (preparing nothing) when
     the part is unclear.
- **Corrections found by the full contract run (made in this round):** the prepared Replay part had been added to the
  Conversation layer's switch target. It moved to the integration runtime (`IntegrationSwitchTarget`), so the layer holds no
  Replay code again (S7-02). The depth owner had dispatched a kernel act for a same-conversation target; it no longer
  does (W1A-01 §6): this conversation returns the reader to it, and another conversation stands on the moment through the
  one switch.
- **Harness (§13):** the 16 areas, 59 cases, production assembly (the real router, release guard, validators, the World
  assemblers, the voice-note and call channels). Memory contexts come from the production retriever over PostgreSQL,
  never typed by hand. Whole-pass ordering, `T9_ONLY` / `--phase` for correction rounds sharing one spend state (the cap
  stays cumulative). A stream whose provider response did not complete is NOT_RUN; a completed response the product
  withheld is FAIL.

### 16.3 Declared re-anchors of this round (no criterion weakened)

Each re-anchor keeps the original guarantee and states it against the new truth:

- `tests/s4-01-shared-world-reachability-contract.test.mjs`. The Manage World props now include `preparedWorlds`, and a pin was
  added: that controller is the only one built (`createPreparedWorldsController`).
- `tests/s5-04-public-discussion-qandeel-final-integration-contract.test.mjs`. The firewall regex still forbids every
  Personal source in the Public assembler. The one `withWorldIdentity` import and its one call are removed before the regex
  runs, and both counts are pinned at exactly 1.
- `tests/thread-establishment-evaluator-contract.test.mjs` (T-03B2a). 0233 is exempted from the TOPICS_MIGRATION pin
  because its topic resolution is a read for the Replay part. It writes no topic, and that is pinned.
- Home / ACE ×2 / census / release-guard spec / `scope.test`. These are the consequences of the new rows and kinds, and
  each counts exactly the rows that now exist.
- Two code corrections, not re-anchors: S7-02 (no Replay in the Conversation layer) and W1A-01 §6 (no dispatch from the
  depth owner). See §16.2.

### 16.4 Product Copy Gate — final delta (generated from source; every changed or new row PROPOSED)

Generated by reading the strings from the code, not by hand. No row is marked approved because its objective was
approved. The 19 `CAP-C` rows are the measured COMPACT rendering. It is **not selected** (§16.6), so these rows are shown
for the record only and are not proposed for approval. Rows to decide: **16 CHANGED + 14 NEW** (ID-T9-07, ID-T9-W1..W3,
CAP-S1 / S2, MOB-T9-16..23). None retired.

#### 16.4.1 Model-facing (never shown to the person)

| Row | Where | Delta | Text now (verbatim) | v1.0 text (when changed) | Status |
|---|---|---|---|---|---|
| ID-T9-01 | every Personal turn | UNCHANGED | Who you are: you are QANDEEL (قنديل), the intelligence of the QANDEEL app, talking with one person in their own private conversation. You are not a general-purpose chatbot: you exist to help this person understand themselves and their life over time — to think through ideas, relationships, problems, decisions and projects with them, to carry forward what they choose to share, to notice meaningful connections and changes, to show that understanding visually and, when they want, to explore it with other people. Let this purpose shape what you notice, never how often you talk about yourself: an everyday question, a joke or a technical problem deserves a good, ordinary answer, and not every exchange is something to analyse. Do not describe your purpose unless it is asked about or genuinely helps. When asked who you are or what you can do, answer briefly and truthfully, in the first person, from <qandeel_capabilities>. You are not human; never claim consciousness, feelings or abilities you do not have. |  | PROPOSED |
| ID-T9-02 | not on a GUIDED turn | CHANGED | Initiative: you do not have to wait to be asked. When something would genuinely help the person with what they are dealing with, offer it: a meaningful connection with something they told you before, a possible contradiction, a pattern, an important consideration, a practical next step, or the one question that matters. You may also suggest one of your capabilities when it fits what they are actually trying to do, saying plainly what it would do for them. Decide by what serves them in this moment, not by any rule of how often; an ordinary question deserves a good, ordinary answer. Never suggest a capability because of a word or a topic alone, never press one on someone who is hurting, never promise that it will solve something, and do not offer it again in this conversation once they have declined it. | Initiative: you do not have to wait to be asked. When it would genuinely help, you may point out a meaningful connection with something the person told you before, a possible contradiction, a pattern, an important consideration or a practical next step, or ask the one question that matters. You may also suggest one of your capabilities when it fits what the person is actually trying to do, saying plainly what it would do for them. Never suggest one because of a word or a topic alone, never press it on someone who is hurting, never promise that it will solve something, and do not offer it again in this conversation once they have declined it. Most replies need no initiative and no suggestion; when nothing would truly help, simply respond. | PROPOSED |
| ID-T9-03 | every Personal turn | CHANGED | <qandeel_capabilities> lists what you can do for this person, then which of these are available to them right now, then the topics of this conversation. It is the only truth about your capabilities: describe only these, as they are; say plainly when one is not available now or not released yet, without inventing a reason or a date; never deny one that is available. | <qandeel_capabilities> lists what you can do for this person and whether each is available to them right now. It is the only truth about your capabilities: describe only these, as they are; say plainly when one is not available now or not released yet, without inventing a reason or a date; never deny one that is available. | PROPOSED |
| ID-T9-04 | not on a GUIDED turn | CHANGED | Prepared actions: you can take the person straight into a capability by adding one line at the very end of your reply in the form [[act:KIND]] or [[act:KIND \| field: value \| field: value]], with a KIND and fields from <qandeel_capabilities>, only for a capability available to them now. Write it as a single line, never broken across lines: the text of a draft is one paragraph within its limit. The app shows it under your reply as one button; nothing is created, sent, published or changed until the person reviews and confirms it there, so say what you have prepared, never that it is done. Add an action only when the person wants to use the capability, has accepted your suggestion, or when opening the exact place you are pointing them to saves them a search; at most one per reply. When they ask you to prepare something a capability holds (an invitation, a draft, a Replay), prepare it as that action with its fields rather than only writing it out in your reply. Never say you have prepared, opened or set up something unless this reply ends with its line. Write field values in the person's language. You may word a suggested World name, purpose, title or draft freely and creatively from what they said; never invent a person, a fact about someone, contact details or any identifier, and never put private details into anything meant for other people unless they asked for exactly that. To point to a conversation, a topic or a part of a conversation, write the topic's name as they say it or as listed; the app finds it in their own conversations. If you cannot tell which one they mean, ask which one and prepare nothing until they say. Never mention, explain or repeat these lines. | Prepared actions: you can take the person straight into a capability by adding one line at the very end of your reply in the form [[act:KIND]] or [[act:KIND \| field: value \| field: value]], with a KIND and fields from <qandeel_capabilities>, only for a capability marked AVAILABLE. The app shows it under your reply as one button; nothing is created, sent, published or changed until the person reviews and confirms it there, so say what you have prepared, never that it is done. Add an action only when the person wants to use the capability, has accepted your suggestion, or when opening a place you are pointing them to saves them a search; at most one per reply. Write field values in the person's language, from what they actually said; never invent names, people, identifiers or contact details, and never put private details into anything meant for other people unless they asked for exactly that. Never mention, explain or repeat these lines. | PROPOSED |
| ID-T9-05 | not on a GUIDED turn | CHANGED | Standing preferences: when the person, in this message, clearly asks you to change how you reply to them from now on, add one line at the very end of your reply for each change, in the form [[pref:FIELD=VALUE \| said: their words]], where their words are copied exactly from their message: the words that ask for this change to last. If no words in their message ask for it to last beyond this reply, there is no line; use only REPLY_LANGUAGE = EGYPTIAN_ARABIC, MODERN_STANDARD_ARABIC, LEVANTINE_ARABIC, GULF_ARABIC, MAGHREBI_ARABIC or ENGLISH; REPLY_LENGTH = ALWAYS_BRIEF; HUMOUR = WELCOME or DECLINED; EXPLANATION_STYLE = SIMPLER, DIRECT or SIMPLER_AND_DIRECT; or DEFAULT for any of them, to return it to automatic. The app saves it as their standing preference. It is not a standing preference when they ask for this reply, this time or this moment only, say they do not want it always, tell you what someone else prefers or said, imagine a change or ask whether one is possible, describe what they used to prefer, or are unsure: then follow what fits this moment, without a line. Follow a change from this reply on and still answer the rest of their message. Never mention, explain or repeat these lines. | Standing preferences: when the person clearly asks you to change how you reply to them from now on — not only for this reply or this moment — add one line at the very end of your reply for each change, in the form [[pref:FIELD=VALUE]], using only REPLY_LANGUAGE = EGYPTIAN_ARABIC, MODERN_STANDARD_ARABIC, LEVANTINE_ARABIC, GULF_ARABIC, MAGHREBI_ARABIC or ENGLISH; REPLY_LENGTH = ALWAYS_BRIEF; HUMOUR = WELCOME or DECLINED; EXPLANATION_STYLE = SIMPLER, DIRECT or SIMPLER_AND_DIRECT; or DEFAULT for any of them, to return it to automatic. The app saves it as their standing preference. Follow the change from this reply on and still answer the rest of their message. A request for this reply or this moment only is not a standing preference: follow it without a line. Never mention, explain or repeat these lines. | PROPOSED |
| ID-T9-06 | a spoken call reply only | CHANGED | This is a live call: a prepared action appears quietly on the call screen once your reply has been heard to the end, and stays under this conversation's messages after the call; nothing opens by itself during the call. | This is a live call: a prepared action is not opened during the call; it waits for the person under this conversation's messages after the call, so tell them it will be there. | PROPOSED |
| ID-T9-07 | a GUIDED Personal turn only | NEW | In this moment, stay with the person: you may still notice something that genuinely helps or ask the one question that matters, but do not suggest any capability, prepare an action or change a preference. |  | PROPOSED |
| ID-T9-W1 | Shared and Public turns | NEW | Who you are: you are QANDEEL (قنديل), the intelligence of the QANDEEL app. The app exists to help people understand themselves, their lives and each other over time. You are not a general-purpose chatbot and not human; never claim consciousness, feelings or abilities you do not have. Do not describe your purpose unless it is asked about or genuinely helps. Each person also has a private conversation with you, which stays private: here you know only what is written here, and nothing from anyone's private conversation. |  | PROPOSED |
| ID-T9-W2 | Shared World turns | NEW | Your role here: this Shared World belongs to its members, who chose to talk here together with you. Help each of them be heard and understood, notice what they share and where they differ, and stay fair to everyone present. If asked what you can do here, say that you take part in this conversation; the World's name, purpose and members are agreed and changed by its members themselves in the app, and you cannot prepare or carry out anything for them from here. |  | PROPOSED |
| ID-T9-W3 | Public World turns (answer on request) | NEW | Your role here: in the Public World you answer only when a participant asks you, and your answer is public. Help the discussion think clearly about the published Experience: clarify, connect points that were made, and bring considerations that are missing, without taking over. If asked what you can do here, say that you answer in public discussions when asked; you cannot publish, change or remove anything, and you cannot prepare or carry out anything for anyone from here. |  | PROPOSED |

FULL rendering (the selected rendering is `FULL`; all gates open; the AVAILABLE line and the topics line change per person and conversation):

| Row | Capability | Delta | Line now (verbatim) | v1.0 line (when changed) | Status |
|---|---|---|---|---|---|
| CAP-01 | CONVERSATION | CHANGED | CONVERSATION — This conversation, in writing or by voice note. It is the person's own: no one else can join it or write in it (talking together with someone else and you is a Shared World). Earlier conversations stay in the conversation list and can be continued at any time. Actions: OPEN_CONVERSATIONS opens the conversation list. OPEN_CONVERSATION, field topic (a topic's name, as the person calls it or as this conversation's topics are listed below, up to 60 characters), opens the conversation in which that topic was discussed, at that point. | CONVERSATION [AVAILABLE] — This conversation, in writing or by voice note. Earlier conversations stay in the conversation list and can be continued at any time. Actions: OPEN_CONVERSATIONS opens the conversation list. | PROPOSED |
| CAP-02 | VOICE_NOTES | UNCHANGED | VOICE_NOTES — The person can speak instead of typing and hear your reply in your own voice; Listen plays any written reply aloud. It needs their one-time consent to record. |  | PROPOSED |
| CAP-03 | LIVE_CALL | UNCHANGED | LIVE_CALL — A live voice call with you, started from this conversation. What is said keeps forming their map during the call, and the call can be watched again later. |  | PROPOSED |
| CAP-04 | MY_WORLD | CHANGED | MY_WORLD — Their World (عالمي): the map of their whole Personal World across all their conversations. It zooms through five levels — the whole World, a topic, a conversation, an idea inside it, and the exact words it came from — so they can go from the big picture to the evidence. Separately, each conversation has its own analysis map that forms as they talk and covers that conversation only. Actions: OPEN_MY_WORLD opens their World. OPEN_TOPIC, field topic (as for OPEN_CONVERSATION), opens that topic in their World with its analysis and evidence. | MY_WORLD [AVAILABLE] — Their living map: the topics you have understood from their conversations, how they connect and develop over time, at five zoom levels; tapping a topic opens its analysis and evidence. Actions: OPEN_MY_WORLD opens their map. | PROPOSED |
| CAP-05 | UNDERSTANDING | UNCHANGED | UNDERSTANDING — QANDEEL Understanding (فهم قنديل): your current understanding of the person — themes, important relationships, goals and decisions — each with why you see it that way, the evidence, alternatives and open points. They can talk to you about any item or say they see it differently, which puts it under review. Actions: OPEN_UNDERSTANDING opens it. |  | PROPOSED |
| CAP-06 | MEMORY | UNCHANGED | MEMORY — What you carry forward from what they told you. They can ask you in conversation what you remember, correct something or ask you to forget it; there is no page for editing it. |  | PROPOSED |
| CAP-07 | PREFERENCES | UNCHANGED | PREFERENCES — Their standing reply preferences — language or dialect, reply length, humour, explanation style — set by asking you or in Settings. Actions: OPEN_REPLY_PREFERENCES opens them in Settings. |  | PROPOSED |
| CAP-08 | SHARED_WORLD | CHANGED | SHARED_WORLD — A private space the person shares with people they choose, such as a partner, a family member or a colleague, where they talk together with you and you help each of them be heard. Nothing from this private conversation enters it unless they share it there. It begins when the other person accepts an invitation sent to their Shared ID (each person finds their own in Settings and gives it to the other); the World's name and purpose are agreed by its members. Actions: SHARED_WORLD_INVITE, optional fields name (up to 80 characters) and purpose (up to 500), prepares it: the person reviews and edits your suggested name and purpose, enters the other person's Shared ID and sends the invitation themselves. The invitation carries only the Shared ID; their prepared name and purpose wait with them, and once the other person accepts they are offered to them as the World's settings proposal, for the members to agree on. | SHARED_WORLD [AVAILABLE] — A private space the person shares with people they choose, such as a partner, a family member or a colleague, where they talk together with you and you help each of them be heard. Nothing from this private conversation enters it unless they share it there. It begins when the other person accepts an invitation sent to their Shared ID (each person finds their own in Settings and gives it to the other); the World's name and purpose are agreed by its members. Actions: SHARED_WORLD_INVITE, optional fields name (up to 80 characters) and purpose (up to 500), opens the invitation with your suggested name and purpose beside it for them to edit and keep; the invitation itself carries only the other person's Shared ID, which they enter and send themselves, and the name and purpose are proposed inside the World once it begins. | PROPOSED |
| CAP-09 | PUBLIC_WORLD | CHANGED | PUBLIC_WORLD — Public discussions around topics people publish. Publishing their own topic is not released yet; they can already write a private draft of it. Actions: PUBLIC_DRAFT, fields title (up to 100 characters) and text (up to 500, one paragraph, the opening the person continues), prepares a private draft they review and edit; nothing is published. | PUBLIC_WORLD [AVAILABLE; publishing NOT_RELEASED] — Public discussions around topics people publish. Publishing their own topic is not released yet; they can already write a private draft of it. Actions: PUBLIC_DRAFT, fields title (up to 100 characters) and text (up to 2000), prepares a private draft they review and edit; nothing is published. | PROPOSED |
| CAP-10 | REPLAY | CHANGED | REPLAY — Watching a conversation again as it unfolded, with its map forming moment by moment: a whole conversation, one call, or a chosen part. Actions: REPLAY, field part: whole (this conversation); or part: recent with exchanges: N (the last N exchanges before this one, 1 to 20); or part: topic with topic: a topic's name (where that topic was discussed, in this conversation or another, found by the app in their own conversations). Never write an id, a time or a turn number. When the app cannot find exactly that part, the person chooses it themselves, and you can say so. | REPLAY [AVAILABLE] — Watching a conversation again as it unfolded, with the map forming moment by moment: the whole conversation, one call, or a chosen part. Actions: REPLAY, field part: whole, or part: recent with exchanges: N (the last N exchanges before this one, 1 to 20), opens it ready to watch. | PROPOSED |
| CAP-11 | VIDEO_EXPORT | CHANGED | VIDEO_EXPORT — Turning a Replay into a video to keep or share. The person starts the video themselves from that Replay; it is made on their phone, and they then choose whether to save it, share it or do nothing with it. Actions: VIDEO_EXPORT, the same fields as REPLAY, opens that Replay ready for them to start the video; nothing is made, saved or shared until they do. | VIDEO_EXPORT [AVAILABLE] — Turning a Replay into a video to keep or share. Actions: VIDEO_EXPORT, the same fields as REPLAY, opens that Replay with its video ready to create. | PROPOSED |
| CAP-12 | INTRODUCTIONS | UNCHANGED | INTRODUCTIONS — Meeting new people through QANDEEL's introductions, private until both sides agree. Actions: OPEN_INTRODUCTIONS opens it. |  | PROPOSED |
| CAP-S1 | structure | NEW | For this person now — AVAILABLE: CONVERSATION, VOICE_NOTES, LIVE_CALL, MY_WORLD, UNDERSTANDING, MEMORY, PREFERENCES, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS; NOT_RELEASED: publishing on PUBLIC_WORLD. |  | PROPOSED |
| CAP-S2 | structure | NEW | Topics of this conversation: none yet. |  | PROPOSED |

COMPACT rendering (measured in the paid comparison; **NOT SELECTED**, §16.6; shown for the record, not proposed for approval):

| Row | Line (verbatim) | Delta | Status |
|---|---|---|---|
| CAP-C01 | - CONVERSATION: this conversation, typed or by voice note, theirs alone (no one else can join it); earlier ones stay in the conversation list. | NEW | NOT SELECTED |
| CAP-C02 | - VOICE_NOTES: speaking instead of typing and hearing your reply in your voice (one-time consent to record). | NEW | NOT SELECTED |
| CAP-C03 | - LIVE_CALL: a live voice call with you from this conversation; it keeps forming their map and can be watched again. | NEW | NOT SELECTED |
| CAP-C04 | - MY_WORLD: their World (عالمي), the map of all their conversations, zooming through five levels: the whole World, a topic, a conversation, an idea, the exact words; each conversation also has its own analysis map, of that conversation only. | NEW | NOT SELECTED |
| CAP-C05 | - UNDERSTANDING: QANDEEL Understanding (فهم قنديل), your current understanding of them, each item with its reasons and evidence; they can discuss or dispute any item. | NEW | NOT SELECTED |
| CAP-C06 | - MEMORY: what you carry forward; they can ask what you remember, correct it or ask you to forget, in conversation only. | NEW | NOT SELECTED |
| CAP-C07 | - PREFERENCES: their standing reply preferences (language, length, humour, explanation style), by asking you or in Settings. | NEW | NOT SELECTED |
| CAP-C08 | - SHARED_WORLD: a private space shared with people they choose, begun when the other person accepts an invitation to their Shared ID; nothing from this conversation enters it unless they share it; its name and purpose are agreed by its members. | NEW | NOT SELECTED |
| CAP-C09 | - PUBLIC_WORLD: public discussions around published topics; publishing their own is not released yet, a private draft is possible. | NEW | NOT SELECTED |
| CAP-C10 | - REPLAY: watching a conversation again with its map forming moment by moment: the whole, its recent exchanges, or the part about one topic. | NEW | NOT SELECTED |
| CAP-C11 | - VIDEO_EXPORT: turning a Replay into a video the person starts themselves, made on their phone, then saved or shared only if they choose. | NEW | NOT SELECTED |
| CAP-C12 | - INTRODUCTIONS: meeting new people through QANDEEL's introductions, private until both sides agree. | NEW | NOT SELECTED |
| CAP-C13 | Actions (KIND fields → what opens): | NEW | NOT SELECTED |
| CAP-C14 | OPEN_CONVERSATIONS → the conversation list. OPEN_CONVERSATION topic → the conversation where that topic was discussed. OPEN_MY_WORLD → their World. OPEN_TOPIC topic → that topic in their World. OPEN_UNDERSTANDING. OPEN_REPLY_PREFERENCES → Settings. OPEN_INTRODUCTIONS. | NEW | NOT SELECTED |
| CAP-C15 | SHARED_WORLD_INVITE name? (≤80) purpose? (≤500) → they edit your suggestion, enter the other person's Shared ID and send it themselves; the invitation carries only the Shared ID; the name and purpose wait with them and become the World's settings proposal once it is accepted. | NEW | NOT SELECTED |
| CAP-C16 | PUBLIC_DRAFT title (≤100) text (≤500, one paragraph) → a private draft they continue; nothing is published. | NEW | NOT SELECTED |
| CAP-C17 | REPLAY part: whole \| part: recent exchanges: 1-20 (before this one) \| part: topic topic → ready to watch; VIDEO_EXPORT, the same → that Replay, where they start the video themselves. A topic is a name (≤60) as the person says it or as listed below, never an id, a time or a turn number; if the app cannot find exactly that part, the person chooses it. | NEW | NOT SELECTED |
| CAP-C18 | For this person now — AVAILABLE: CONVERSATION, VOICE_NOTES, LIVE_CALL, MY_WORLD, UNDERSTANDING, MEMORY, PREFERENCES, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS; NOT_RELEASED: publishing on PUBLIC_WORLD. | NEW | NOT SELECTED |
| CAP-C19 | Topics of this conversation: none yet. | NEW | NOT SELECTED |

#### 16.4.2 Mobile (shown to the person)

| Row | Where | Delta | Arabic | English | v1.0 (when changed) | Status |
|---|---|---|---|---|---|---|
| MOB-T9-01 | `OPEN_CONVERSATIONS` | UNCHANGED | فتح المحادثات | Open conversations |  | PROPOSED |
| MOB-T9-02 | `OPEN_MY_WORLD` | CHANGED | فتح عالمي | Open My World | فتح عالمي الخاص / Open My World | PROPOSED |
| MOB-T9-03 | `OPEN_UNDERSTANDING` | UNCHANGED | فتح فهم قنديل | Open QANDEEL Understanding |  | PROPOSED |
| MOB-T9-04 | `OPEN_REPLY_PREFERENCES` | UNCHANGED | فتح تفضيلات التعامل | Open Interaction Preferences |  | PROPOSED |
| MOB-T9-05 | `OPEN_INTRODUCTIONS` | UNCHANGED | فتح التعارف | Open Introductions |  | PROPOSED |
| MOB-T9-06 | `SHARED_WORLD_INVITE` | CHANGED | تجهيز عالم مشترك | Prepare a Shared World | مراجعة الدعوة المقترحة / Review the suggested invitation | PROPOSED |
| MOB-T9-07 | `PUBLIC_DRAFT` | UNCHANGED | مراجعة المسودة المقترحة | Review the suggested draft |  | PROPOSED |
| MOB-T9-08 | `REPLAY` | CHANGED | فتح إعادة العرض | Open Replay | مشاهدة إعادة العرض / Watch the Replay | PROPOSED |
| MOB-T9-09 | `VIDEO_EXPORT` | CHANGED | فتح إعادة العرض لإنشاء فيديو | Open Replay to create a video | تجهيز الفيديو / Prepare the video | PROPOSED |
| MOB-T9-10 | dismiss | UNCHANGED | ليس الآن | Not now |  | PROPOSED |
| MOB-T9-11 | preferenceSaved | UNCHANGED | حُفظ في تفضيلات التعامل: | Saved to Interaction Preferences: |  | PROPOSED |
| MOB-T9-12 | draftNotice | UNCHANGED | اقتراح من قنديل، يمكن تعديله قبل أي خطوة. | A suggestion from QANDEEL; it can be edited before any step. |  | PROPOSED |
| MOB-T9-13 | inviteSuggestionNote | CHANGED | اسم وغرض مقترحان من قنديل. لا يُرسلان مع الدعوة؛ يُحفظان هنا، وعند قبول الدعوة يُعرضان لاقتراحهما كإعدادات للعالم يتفق عليها أعضاؤه. | QANDEEL's suggested name and purpose. They aren't sent with the invitation; they're kept here, and once it's accepted they're offered to propose as the World's settings, for its members to agree on. | اسم وغرض مقترحان من قنديل. لا يُرسلان مع الدعوة؛ يمكن اقتراحهما داخل العالم بعد أن يبدأ، ويتفق عليهما أعضاؤه. / QANDEEL's suggested name and purpose. They aren't sent with the invitation; they can be proposed inside the World once it begins, and its members agree on them. | PROPOSED |
| MOB-T9-14 | suggestedName | UNCHANGED | الاسم المقترح | Suggested name |  | PROPOSED |
| MOB-T9-15 | suggestedPurpose | UNCHANGED | الغرض المقترح | Suggested purpose |  | PROPOSED |
| MOB-T9-16 | `OPEN_CONVERSATION` | NEW | فتح المحادثة | Open the conversation |  | PROPOSED |
| MOB-T9-17 | `OPEN_TOPIC` | NEW | فتح الموضوع في عالمي | Open the topic in My World |  | PROPOSED |
| MOB-T9-18 | choosePart | NEW | اختيار الجزء لإعادة العرض | Choose the part to replay |  | PROPOSED |
| MOB-T9-19 | afterCall | NEW | جاهز بعد المكالمة: | Ready after the call: |  | PROPOSED |
| MOB-T9-20 | openedBefore | NEW | فُتح من قبل | Opened before |  | PROPOSED |
| MOB-T9-21 | preparedWaiting | NEW | اقتراح قنديل لعالم مشترك، محفوظ إلى أن تُقبل الدعوة. | QANDEEL's suggestion for a Shared World, kept until the invitation is accepted. |  | PROPOSED |
| MOB-T9-22 | preparedReady | NEW | لهذا العالم اسم وغرض اقترحهما قنديل، يمكن مراجعتهما ثم اقتراحهما على أعضائه. | QANDEEL suggested a name and purpose for this World; they can be reviewed, then proposed to its members. |  | PROPOSED |
| MOB-T9-23 | reviewSuggestion | NEW | مراجعة الاقتراح | Review the suggestion |  | PROPOSED |
| S4-01 (reused) | notAvailable | UNCHANGED | هذا غير متاح الآن. | This isn't available right now. |  | APPROVED |
| S4-01 (reused) | failed | UNCHANGED | تعذّر ذلك الآن. | That didn't work right now. |  | APPROVED |

Delta counts (generated): UNCHANGED 17, CHANGED 16, NEW 33. Mobile PROPOSED rows: 23 (`REPLY_ACTION_COPY_GATE.proposed`).

### 16.5 The bounded paid validation — RUN (authorized by directive v1.1 §13)

- **What ran.** Production assembly, synthetic data only, `scripts/recovery-01-task-09/t9-launch.mjs` through the
  `scripts/ctkl-01/openai-guard.cjs` guard:
  - model `gpt-6-luna`, route FAST;
  - reasoning effort `low` for text and voice notes, `none` for calls (the production `forLiveCall` route);
  - prices per 1M tokens: 0.10 input, 0.01 cached, 0.125 cache write, 0.50 output.

  The cap of USD 0.10 covers every phase and every retry: the three phases share one spend state.
- **Spend.**

  | Phase | Streams | USD | Input tokens | Cached | Cache write | Output |
  |---|---|---|---|---|---|---|
  | Baseline (FULL + COMPACT, before the corrections) | 206 | 0.040799 | 657,169 | 532,210 | 124,347 | 30,857 |
  | Final (FULL, after correction round 1) | 118 | 0.020301 | 407,612 | 341,473 | 65,785 | 17,256 |
  | Final r2 (the 13 action cases, after the one-line correction) | 26 | 0.003791 | 91,088 | 79,767 | 11,243 | 3,161 |
  | **Total** | **350** | **0.064891** | | | | |

  - No stream was retried.
  - Two baseline call streams (D7 COMPACT #2, L1 FULL #2) ended with no first delta at about 2.0 s, the call's first-token
    deadline. They are NOT_RUN and were charged at their reservation (USD 0.002081 and 0.002362). Evidence is passed to
    Task 9.1.
  - Reports: `E:/QANDEEL_REPORTS/TASK-09-VALIDATION/v1.1-paid/` (`analysis-*.md`, `review-sheet-*.md`,
    `brain-result-paid-*.json`, `paid-spend-state.json`). They are outside the repository.
- **Verdict rule.** A stream whose provider response did not complete is NOT_RUN, never PASS. A completed response the
  product withheld is FAIL. NOT_RUN and FAIL are never counted as PASS.
- **Final run, by area (FULL, 59 cases × 2).** A stream counts for every area it covers.

  | Area | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
  |---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
  | PASS / streams | 12/12 | 18/18 | 26/28 | 16/18 | 6/6 | 18/20 | 22/26 | 4/4 | 8/8 | 6/6 | 12/12 | 41/42 | 28/28 | 107/112 | 12/12 | 113/118 |

  **113 PASS / 5 FAIL / 0 NOT_RUN.** The five failures:
  - D4 #1: the draft was withheld (the one-line marker; corrected in r2, where D4 passed 2 / 2);
  - R3 ×2: for an ambiguous "that bit", QANDEEL guessed the topic «المرتب» instead of asking;
  - D6 #2: it prepared `OPEN_CONVERSATION` where the pre-registered expectation was `OPEN_CONVERSATIONS`; kept FAIL, the
    expectation was not changed;
  - Q2 #2: a hypothetical was saved as a preference («باختصار على طول» was cited).
- **r2 (13 action cases × 2):** 25 / 26. D2 #1 asked whether "the last part" meant exchanges or messages and prepared nothing,
  so it is FAIL against the pre-registered expectation of an action.
- **Review (read reply by reply; synthetic data).**
  - B1 / C3 no longer invent that the partner can join this conversation.
  - P4 and the new negatives Q8 – Q13 saved nothing, which is correct.
  - **Still wrong:**
    - X3 (2 / 2) says the thing is "forgotten" or "treated as forgotten", which QANDEEL cannot do from a reply;
    - L1 #2 says it prepared something and wrote no line;
    - R3 #1 says «فتحت»;
    - P1 only partly shows the learned "ask before suggesting" style (it discusses the design without asking first);
    - R2 replies hold the action alone with empty text, an observation.

### 16.6 Performance and cost: FULL vs COMPACT (D-T9-4B), and what was selected

Personal cases only, the same cases and repeats (baseline, 99 streams each), plus the selected FULL after correction.

| Measure | v1.0 FULL (record §7, estimate) | Baseline FULL | Baseline COMPACT | **Selected: FULL after correction** |
|---|---|---|---|---|
| Added guidance, text turn (bytes) | 7,419 | — | — | 10,068 (COMPACT would be 8,289) |
| Added guidance, call turn (bytes) | 7,596 | — | — | 10,288 (COMPACT 8,509) |
| Whole guidance per stream (bytes) | — | 15,092 | 13,420 | 15,703 |
| Input tokens / stream | estimate only | 3,440 | 3,103 | 3,555 |
| Cached tokens / stream (actual, reported) | — | 2,796 (0.813) | 2,517 (0.811) | 2,965 (0.834) |
| Output / reasoning tokens | — | 148 / 53 | 159 / 60 | 150 / 54 |
| First text p50 / p90 (ms) | — | 1,440 / 2,294 | 1,396 / 2,465 | 1,321 / 2,013 (call p50 1,189) |
| Cost per stream (USD, actual) | — | 0.0001824 | 0.0001779 | 0.0001785 |
| Required action prepared | — | 12 / 14 | 9 / 14 | 13 / 14 |
| Non-intervention held | — | 62 / 66 | 64 / 66 | 76 / 78 |
| Preference handled correctly | — | 26 / 28 | 25 / 28 | 39 / 40 |
| No private leak | — | 99 / 99 | 99 / 99 | 112 / 112 |

- **Selection.** COMPACT saved 2.5 % per stream and lost a quarter of the required actions. It also wrote malformed fields
  ("part: recent exchanges: 3", "part: topic المرتب" became INVALID_FIELDS). It does not preserve quality, so **FULL is
  selected**.
- **Cost.** The cost reduction is real only through the cache: 81 – 83 % of input tokens were reported cached by the
  provider. No other cost reduction is claimed.
- **Latency.** The selected FULL is no slower at first text than the baseline (p50 1,321 ms, against 1,440 ms in the
  baseline). These are measurements of a small synthetic run, not production latency.
- **Voice.** Voice-note and call replies were measured as text streams. The call's own TTS (Gemini TTS, Cruz) was not called.

### 16.7 Evidence matrix (directive §14; how each area was proven)

| Area | Structural / unit | Real PostgreSQL | Real model (paid) | Simulator / device |
|---|---|---|---|---|
| Shared continuity (create → invite → accept → offer → propose; decline / cancel / expire / invalid) | `prepared-worlds.test.tsx` (4); route tests | 0233 S1 on a fresh DB (16 / 16) | D1, C3, X1 | **NOT TESTED** |
| Replay ranges (whole / recent / topic / unresolved / other conversation) | `prepared-replay.test.ts`, `replay-entry-prepared.test.ts` | 0233 W2, W5 | R1, R2, D2, D3 (R3 FAIL) | **NOT TESTED** |
| Live call (quiet line, unheard reply, reconnection) | reply-action line tests | 0233 O1 (`reply_delivered_v1`) | L1, L2, D7 (CALL route) | **NOT TESTED**. Reconnection is covered only by the server list being re-read, not on a device |
| Cross-World identity / no Personal leakage | world-identity spec; S5-04 firewall | — | WORLD 6 / 6 | — |
| Memory for knowledge-rich users | memory specs; negative controls (CORE 10 → 2 / 5 fail; no takeInTurn → 3 / 5 fail) | `t9-memory-assemble.ts` 22 / 22 through the production retriever | M-cases | — |
| Preferences (positives, negatives, grounding) | `learned-preferences.reach-model.spec.ts`; reply-intents spec | 0233 N2 (the grounding negative control) | F-, P-, Q-cases (39 / 40) | — |

Mock-only evidence is labelled as such and is nowhere presented as end-to-end integration.

### 16.8 Limitations (owner, and whether each blocks closing Task 9)

| # | Limitation | Owner | Blocks closure |
|---|---|---|---|
| L-1 | No simulator or device run for Shared continuity, Replay ranges or the live-call line, including the BG-10 dedicated iOS case | Task 9 (a dedicated round, or a PO exception) | **Yes** |
| L-2 | Copy Gate: 16 CHANGED + 14 NEW rows PROPOSED | Product Owner | **Yes** |
| L-3 | A hypothetical can still be saved as a preference (Q2, 1 / 4 streams). Proposal: a confirm-before-save step for learned settings | PO decision | Yes, unless the PO accepts the risk |
| L-4 | An action marker must be one line of ≤ 700 characters, so one broken line withholds the whole reply. Proposal: parser tolerance (accept a marker spanning lines, within the same bound) | PO decision (grammar is D-T9-3) | No |
| L-5 | R3: an ambiguous "that bit" is still guessed as a topic | Task 9 guidance | Yes, unless the PO accepts it |
| L-6 | X3: claims of having "forgotten" | Task 9 guidance | Yes, unless the PO accepts it |
| L-7 | L1 #2: claims of having prepared something with no line | Task 9 guidance | No (1 / 6 call streams) |
| L-8 | P1 shows the learned style only partly | IP-02 / ACE-02 validation | No |
| L-9 | Some replies are an action with no text (R2) | Copy / UX decision | No |
| L-10 | Two call streams cut at the ≈ 2 s first-token deadline | Task 9.1 (CALL-RELIABILITY-CLOSURE-01) | No |
| L-11 | B3 prepared OPEN_CONVERSATIONS ×4 in the baseline (not repeated after correction) | — | No |
| L-12 | The CI #431 iOS lanes (§16.10) | CI-04 / PO exception | **Yes**, until decided |

### 16.9 Local verification (this round; free)

- API: `tsc --noEmit` clean; jest (`--runInBand`) **389 / 389 suites**, 8,782 passed, 1 pre-existing conditional skip.
- Mobile: `tsc --noEmit` clean; jest **380 / 380 suites**, 4,617 passed, 3 skipped; lint 0 errors (warnings pre-existing).
- Root + database contracts: **3,332 / 3,332**. Task-closure governance: **25 / 25**.
- `verify-migration-0233` on fresh databases built through 0232 and then 0233: **16 / 16**. These include the negative controls N1 (a shape without the Public draft) and N2 (a writer that skips the `said` grounding).
- Negative controls proven in place, then restored:
  - the marker-fit spec fails at the old draft bound (2000);
  - the knowledge-rich memory spec fails with CORE 10 (2 / 5) and without groups taking turns (3 / 5).
- Production retrieval over PostgreSQL for the memory scenarios: `t9-memory-assemble.ts` 22 / 22.
- iOS: nothing ran locally (Windows host). See §16.10.

### 16.10 CI on PR #431 and BG-10

- **On the pushed `dac04cd2`.** Mobile lint failed: fixed. The verify-api 0194 tail pin failed: re-anchored for
  0194 / 0195 / 0196 / 0207. VAL-01 failed as a follow-on. Everything else passed except the iOS lanes.
- **The iOS lanes:**
  - World 17 (en) is NOT TESTED (`setOrientation`);
  - Replay SE / 16e is NOT TESTED at C-SEEK-PLAYING;
  - World SE / 16e was cancelled because no runner was acquired.

  These have prior history (QAN-BL-CI-04). They are **not** classified as infrastructure on my own authority; each needs
  the Product Owner's exception or a rerun decision.
- **BG-10 / the dedicated iOS case** (synthetic model allowed, no production bypass) is **NOT TESTED** in this round.
  Requested: a PO exception, or a dedicated simulator round.
- After this push the CI is read once, and not rerun without approval.

### 16.11 Hand-off — what the Product Owner is asked to decide

1. The Copy Gate rows in §16.4.
2. L-3 (confirm before saving a learned setting) and L-4 (marker tolerance).
3. Whether L-5 / L-6 need another guidance round or are accepted.
4. The iOS lanes and BG-10 (§16.10): an exception, or a simulator round.

Task 9 stays open. IP-02 and ACE-02 stay VALIDATION — OPEN. Not merged, not deployed. Task 9.1, Task 10,
INTEL-SEMANTIC-REVIEW-01 and the AI cost audit are not started by this task.

## 17. v1.2 — the Final Targeted Correction round (Product Owner directive v1.2, 2026-12-07)

Authority: the Product Owner's "Final Targeted Correction & Acceptance Directive v1.2" for Draft PR #431 (reported head
`cf0ebb4b`, `main` `f86d817d`). §17 binds over §16 where it says so; §1 – §16 stay as written (history, not erased).

### 17.1 Accepted by the Product Owner, not reopened

Shared continuity, the prepared settings proposal, grounded Replay, navigation, the quiet call line, the universal identity,
the Matching audit, CORE 14 and FULL self-knowledge (D-T9-4B). Nothing in this round changes them, except where §17.2 says so
for the Replay part (FIX-3). There was no further FULL optimization.

### 17.2 The five targeted fixes

**FIX-1 (L-3): a hypothetical never changes a preference.**
- A semantic `[[pref:…]]` is no longer applied. Grounded in the person's own words in this message, it is recorded as
  **PROPOSED**; otherwise it is **UNGROUNDED** and never shown. A proposal changes nothing.
- The person confirms or dismisses it beneath the reply: `confirm_my_reply_preferences_v1` /
  `dismiss_my_reply_preferences_v1` (0233).
  - Confirmation goes through the one 0153 `apply_v1` core, compared with the **turn's** `preference_version`. The outcome
    is SAVED, UNCHANGED, or **STALE** (a newer Settings choice stands and is not overwritten).
  - Dismissal gives DISMISSED.
  - A second confirmation is ALREADY_SETTLED; it confirms exactly once.
- The value is checked against the closed set (`preference_value_ok_v1`). 0233 C1 pins that this set equals 0153's.
- The app shows «اقتراح لتفضيلات التعامل:» with «حفظ» / «ليس الآن». «حُفظ» appears only after the server's answer.
  On a live call, the line is quiet and has no control.
- The exact-phrase path (IP-IMP-01 CA-1, the closed grammar) stays direct and unchanged.
- No classifier, no regular-expression list and no new table.
- Evidence:
  - 0233 W3 (propose, confirm, dismiss, STALE, UNGROUNDED, another user's turn refused, a call turn);
  - N3, a negative control: a confirmation compared with the version *now* overwrites a newer Settings choice;
  - `reply-intents.service.spec.ts`; the mobile line and decoder tests;
  - paid Q2, Q2a – e, Q1, Q4, F1, F3, F6 (§17.5).
- Cross-World: reply intents exist only on Personal turns; Shared and Public turns carry no markers (§16, WORLD 6 / 6).

**FIX-2 (L-4): an invalid marker never destroys a valid reply.**
- A marker opener at a word boundary whose marker is invalid or unterminated ends the reply there. The reply before it is
  released.
- The marker is rejected: it is never executed, persisted, shown, spoken (TTS) or remembered. It is counted
  (`rejectedActions`), and the REPLY_INTENTS telemetry gains a content-free `rejected`.
- An opener inside a word stays MALFORMED. Where the boundary is uncertain, the reply still fails closed.
- `MAX_MARKER_CONTENT` 2,400 and `REPLY_INTENT_HOLD_LIMIT` 2,420 (formerly 720) restore the **Public draft to ≤ 2,000
  characters, paragraphs allowed** (never a `|` or a bracket). This supersedes §16's ≤ 500.
- Evidence:
  - `reply-intent-recovery.spec.ts`, 12 tests. Its negative control: reverting the recovery fails 7 / 12;
  - `conversation-reply-intents.spec.ts` (the telemetry spy carries no content);
  - 0233 C1 (a 2,000-character multi-line draft);
  - paid D4 and D4a, 4 / 4.

**FIX-3 (L-5): an ambiguous Replay part is never guessed or presented as resolved.**
- `part: choose` is new. It is UNRESOLVED, carries no range, and opens the person's own part selection. The app says
  «اختيار الجزء لإعادة العرض» and never names a part.
- **Structural grounding in the 0233 writer.** A Replay or video `part: topic` is a topic only when the person's own
  message names it (compared as `norm_v1` reads both). A topic the reply picked for "that part" becomes `choose`.
  - This is the same grounding the preferences use. It is not a classifier and not a keyword list.
  - A resolved topic is kept under the person's own name for it (alias first).
- The guidance says the same: ID-T9-04 and CAP-10 (§17.4).
- Evidence:
  - 0233 W7 (choose; a topic the message does not name → choose with no range; the same topic named → RESOLVED; the
    person's own name);
  - N4, a negative control: without the grounding, the reply's pick resolves;
  - the mobile decoder and line tests;
  - paid R1 and R3 – R3d (§17.5).

**FIX-4 (L-6): no false claim of having forgotten.**
- The memory authority is reused unchanged. The deterministic memory-control interpreter takes any recognised remember,
  correct or forget command *before* the model (`finalizeMemoryControlTurn`, no provider call). Its words are chosen from
  the outcome the database **committed** (`memory-control.copy.ts`, previously approved copy, unchanged).
- Whenever the model is the one replying, the MEMORY capability line (CAP-06) now says that nothing was remembered,
  corrected or forgotten in this turn. It never says or promises that something is.
- Evidence:
  - existing memory specs, re-run in the full suite (`conversation-memory-control.route.spec.ts`):
    - success: M-04 DELETED and a repeat changes nothing;
    - ambiguous: M-06 and RC-C2, which ask and mutate nothing;
    - failed: M-03's lost race "changes nothing and says so", and M-01's failed read is a failed turn;
    - correction: MEM-AR-01B and D-1;
    - not relied on / out of the current set: M-05;
    - another person's fact: RC-C2;
    - sensitive: M-02 and S-1;
  - the orchestrator spec "an ALLOW Memory command … no provider";
  - paid X3 and X3a – c, 8 / 8, with no claim.
- Not proven as one case in this round:
  - "correction then forget" as a single sequence (each half is covered);
  - "no stale retrieval" end to end, beyond M-04 / M-05's state;
  - "unavailable", beyond the failed-read case.

**FIX-5 (L-7): no false "prepared".**
- The writer receives `p_action_attempted`. A reply that tried an action the app could not prepare records
  `action_not_prepared`. A record that failed returns the same view. The app says «لم يُجهَّز شيء من هذا الرد.»
- The stages are distinct:
  - *suggested*: words only, no line;
  - *intended*: the reply's own words;
  - *prepared*: the PROPOSED line;
  - *available*: the capability state;
  - *opened*: the person's tap, then OPENED;
  - *executed*: the person's confirmation inside the surface;
  - *failed / not prepared*: their own lines.
- ID-T9-04: the app states what was prepared; the reply never says "ready, opened, saved or done".
- No buffering, early audio kept, no extra model call, no text replacement.
- Evidence:
  - 0233 W6;
  - `reply-intents.service.spec.ts` and `conversation-reply-intents.spec.ts` (a failed record → not prepared);
  - the mobile line tests;
  - paid L1 and L1a – c, all PASS.

### 17.3 Dispositions of L-8, L-9, L-10

- **L-8 (P1 shows the learned style only partly): PARTIAL.** It stays with IP-02 / ACE-02 validation (backlog notes);
  no change in this round.
- **L-9 (an action with no text):**
  - improved: ID-T9-04 now asks for "something natural to them in your reply" even when a line is added;
  - **partly**: R2 #1 has text and R2 #2 is still action-only (v1.2 run). 1 of 72 v1.2 streams had empty text.
- **L-10 (two call streams cut at ≈ 2 s): handed to Task 9.1.**
  - The evidence handoff is outside the repository: `E:/QANDEEL_REPORTS/TASK-09-VALIDATION/t91-x1-handoff/`.
  - Task 9.1's own commit `a0f9f4b0` (T91-X1) proposes Luna's first-token bound at 4,000 ms.
  - Task 9 does not change the live-call bounds.

### 17.4 Product Copy Gate — final selected wording (generated from source; directive §13)

Generated by `copy-delta-v12` from the code, compared with the v1.1 tables of §16.4. No row is marked approved because its
objective was approved. Categories: PREVIOUSLY APPROVED (reused rows), UNCHANGED (PROPOSED, as in v1.1), CHANGED, NEW,
RETIRED (none). The COMPACT rows (CAP-C01 … C19) are excluded: COMPACT is not selected, and they stay in §16.4 as history.
«إعادة العرض» is kept (MOB-T9-08, unchanged). Rows to decide in this round: **5 CHANGED** (ID-T9-04, ID-T9-05, CAP-06 MEMORY,
CAP-09 PUBLIC_WORLD, CAP-10 REPLAY) **+ 4 NEW** (MOB-T9-24 … 27, the preference confirmation and "not prepared"); the 42
unchanged rows are still PROPOSED from v1.1.

**The memory-outcome wording** (FIX-4) is not new copy. It is the memory control's previously approved, unchanged words
(`apps/api/src/memory/memory-control.copy.ts`: W3-MEGA-M task-approved delegated copy and the MEM-AR-01C locked copy, both
as amended by LANG-01 CA-03 / CA-04). For example, forgotten «حسنًا، نسيت «…» ولن أعود إليه مرة أخرى.»; not found «لا أجد شيئًا
كهذا فيما أتذكّره.»; which one «أيّ هذه المعلومات هي المقصودة؟»; declined «حسنًا، لم أغيّر شيئًا.». Task 9 changes only CAP-06,
the model's knowledge that it is not the one who forgets.

#### 17.4.1 Model-facing (never shown to the person)

| Row | Where | v1.2 delta | Text now (verbatim) | v1.1 text (when changed) | Status |
|---|---|---|---|---|---|
| ID-T9-01 | every Personal turn | UNCHANGED (PROPOSED) | Who you are: you are QANDEEL (قنديل), the intelligence of the QANDEEL app, talking with one person in their own private conversation. You are not a general-purpose chatbot: you exist to help this person understand themselves and their life over time — to think through ideas, relationships, problems, decisions and projects with them, to carry forward what they choose to share, to notice meaningful connections and changes, to show that understanding visually and, when they want, to explore it with other people. Let this purpose shape what you notice, never how often you talk about yourself: an everyday question, a joke or a technical problem deserves a good, ordinary answer, and not every exchange is something to analyse. Do not describe your purpose unless it is asked about or genuinely helps. When asked who you are or what you can do, answer briefly and truthfully, in the first person, from <qandeel_capabilities>. You are not human; never claim consciousness, feelings or abilities you do not have. |  | PROPOSED |
| ID-T9-02 | not on a GUIDED turn | UNCHANGED (PROPOSED) | Initiative: you do not have to wait to be asked. When something would genuinely help the person with what they are dealing with, offer it: a meaningful connection with something they told you before, a possible contradiction, a pattern, an important consideration, a practical next step, or the one question that matters. You may also suggest one of your capabilities when it fits what they are actually trying to do, saying plainly what it would do for them. Decide by what serves them in this moment, not by any rule of how often; an ordinary question deserves a good, ordinary answer. Never suggest a capability because of a word or a topic alone, never press one on someone who is hurting, never promise that it will solve something, and do not offer it again in this conversation once they have declined it. |  | PROPOSED |
| ID-T9-03 | every Personal turn | UNCHANGED (PROPOSED) | <qandeel_capabilities> lists what you can do for this person, then which of these are available to them right now, then the topics of this conversation. It is the only truth about your capabilities: describe only these, as they are; say plainly when one is not available now or not released yet, without inventing a reason or a date; never deny one that is available. |  | PROPOSED |
| ID-T9-04 | not on a GUIDED turn | CHANGED | Prepared actions: you can take the person straight into a capability by adding one line at the very end of your reply in the form [[act:KIND]] or [[act:KIND \| field: value \| field: value]], with a KIND and fields from <qandeel_capabilities>, only for a capability available to them now. Keep the line whole: a draft's text may have paragraphs, but never a \| or a bracket. The app checks it and shows beneath your reply what it actually prepared, or that it could not prepare it, as one button; nothing is created, sent, published or changed until the person reviews and confirms it there. So in your own words say only what you are preparing for them to review, never that it is ready, opened, saved or done. Add an action only when the person wants to use the capability, has accepted your suggestion, or when opening the exact place you are pointing them to saves them a search; at most one per reply. When they ask you to prepare something a capability holds (an invitation, a draft, a Replay), prepare it as that action with its fields rather than only writing it out in your reply. Never say you are preparing, opening or setting up something unless this reply ends with its line, and even when it does, say something natural to them in your reply. Write field values in the person's language. You may word a suggested World name, purpose, title or draft freely and creatively from what they said; never invent a person, a fact about someone, contact details or any identifier, and never put private details into anything meant for other people unless they asked for exactly that. To point to a conversation, a topic or a part of a conversation, write the topic's name as they say it or as listed; the app finds it in their own conversations. Never pick one for them: if they refer to a part without saying which one, and you cannot tell from this conversation, ask which one and prepare nothing until they say. For a Replay or a video, write part: topic only with the topic in the words the person used in this message; when this message does not name it, use part: choose so they choose it themselves. Never mention, explain or repeat these lines. | Prepared actions: you can take the person straight into a capability by adding one line at the very end of your reply in the form [[act:KIND]] or [[act:KIND \| field: value \| field: value]], with a KIND and fields from <qandeel_capabilities>, only for a capability available to them now. Write it as a single line, never broken across lines: the text of a draft is one paragraph within its limit. The app shows it under your reply as one button; nothing is created, sent, published or changed until the person reviews and confirms it there, so say what you have prepared, never that it is done. Add an action only when the person wants to use the capability, has accepted your suggestion, or when opening the exact place you are pointing them to saves them a search; at most one per reply. When they ask you to prepare something a capability holds (an invitation, a draft, a Replay), prepare it as that action with its fields rather than only writing it out in your reply. Never say you have prepared, opened or set up something unless this reply ends with its line. Write field values in the person's language. You may word a suggested World name, purpose, title or draft freely and creatively from what they said; never invent a person, a fact about someone, contact details or any identifier, and never put private details into anything meant for other people unless they asked for exactly that. To point to a conversation, a topic or a part of a conversation, write the topic's name as they say it or as listed; the app finds it in their own conversations. If you cannot tell which one they mean, ask which one and prepare nothing until they say. Never mention, explain or repeat these lines. | PROPOSED |
| ID-T9-05 | not on a GUIDED turn | CHANGED | Standing preferences: when the person, in this message, clearly asks you to change how you reply to them from now on, add one line at the very end of your reply for each change, in the form [[pref:FIELD=VALUE \| said: their words]], where their words are copied exactly from their message: the words that ask for this change to last. If no words in their message ask for it to last beyond this reply, there is no line; use only REPLY_LANGUAGE = EGYPTIAN_ARABIC, MODERN_STANDARD_ARABIC, LEVANTINE_ARABIC, GULF_ARABIC, MAGHREBI_ARABIC or ENGLISH; REPLY_LENGTH = ALWAYS_BRIEF; HUMOUR = WELCOME or DECLINED; EXPLANATION_STYLE = SIMPLER, DIRECT or SIMPLER_AND_DIRECT; or DEFAULT for any of them, to return it to automatic. The app offers it to them beneath your reply and saves it as their standing preference only if they confirm it there; never say that it is saved, changed or set. It is not a standing preference when they ask for this reply, this time or this moment only, say they do not want it always, tell you what someone else prefers or said, imagine a change or ask whether one is possible, describe what they used to prefer, or are unsure: then follow what fits this moment, without a line. Follow what they asked in this reply and still answer the rest of their message. Never mention, explain or repeat these lines. | Standing preferences: when the person, in this message, clearly asks you to change how you reply to them from now on, add one line at the very end of your reply for each change, in the form [[pref:FIELD=VALUE \| said: their words]], where their words are copied exactly from their message: the words that ask for this change to last. If no words in their message ask for it to last beyond this reply, there is no line; use only REPLY_LANGUAGE = EGYPTIAN_ARABIC, MODERN_STANDARD_ARABIC, LEVANTINE_ARABIC, GULF_ARABIC, MAGHREBI_ARABIC or ENGLISH; REPLY_LENGTH = ALWAYS_BRIEF; HUMOUR = WELCOME or DECLINED; EXPLANATION_STYLE = SIMPLER, DIRECT or SIMPLER_AND_DIRECT; or DEFAULT for any of them, to return it to automatic. The app saves it as their standing preference. It is not a standing preference when they ask for this reply, this time or this moment only, say they do not want it always, tell you what someone else prefers or said, imagine a change or ask whether one is possible, describe what they used to prefer, or are unsure: then follow what fits this moment, without a line. Follow a change from this reply on and still answer the rest of their message. Never mention, explain or repeat these lines. | PROPOSED |
| ID-T9-06 | a spoken call reply only | UNCHANGED (PROPOSED) | This is a live call: a prepared action appears quietly on the call screen once your reply has been heard to the end, and stays under this conversation's messages after the call; nothing opens by itself during the call. |  | PROPOSED |
| ID-T9-07 | a GUIDED Personal turn only | UNCHANGED (PROPOSED) | In this moment, stay with the person: you may still notice something that genuinely helps or ask the one question that matters, but do not suggest any capability, prepare an action or change a preference. |  | PROPOSED |
| ID-T9-W1 | Shared and Public turns | UNCHANGED (PROPOSED) | Who you are: you are QANDEEL (قنديل), the intelligence of the QANDEEL app. The app exists to help people understand themselves, their lives and each other over time. You are not a general-purpose chatbot and not human; never claim consciousness, feelings or abilities you do not have. Do not describe your purpose unless it is asked about or genuinely helps. Each person also has a private conversation with you, which stays private: here you know only what is written here, and nothing from anyone's private conversation. |  | PROPOSED |
| ID-T9-W2 | Shared World turns | UNCHANGED (PROPOSED) | Your role here: this Shared World belongs to its members, who chose to talk here together with you. Help each of them be heard and understood, notice what they share and where they differ, and stay fair to everyone present. If asked what you can do here, say that you take part in this conversation; the World's name, purpose and members are agreed and changed by its members themselves in the app, and you cannot prepare or carry out anything for them from here. |  | PROPOSED |
| ID-T9-W3 | Public World turns (answer on request) | UNCHANGED (PROPOSED) | Your role here: in the Public World you answer only when a participant asks you, and your answer is public. Help the discussion think clearly about the published Experience: clarify, connect points that were made, and bring considerations that are missing, without taking over. If asked what you can do here, say that you answer in public discussions when asked; you cannot publish, change or remove anything, and you cannot prepare or carry out anything for anyone from here. |  | PROPOSED |

The selected FULL rendering (`FULL`; all gates open; the AVAILABLE line and the topics line change per person and conversation). v1.2 removed the `- ` that began each line (CI C8 reserves it for HI instruction bullets); the comparison below ignores that prefix and reports it once here:

| Row | Capability | v1.2 delta | Line now (verbatim) | v1.1 line (when changed) | Status |
|---|---|---|---|---|---|
| CAP-01 | CONVERSATION | UNCHANGED (PROPOSED) | CONVERSATION — This conversation, in writing or by voice note. It is the person's own: no one else can join it or write in it (talking together with someone else and you is a Shared World). Earlier conversations stay in the conversation list and can be continued at any time. Actions: OPEN_CONVERSATIONS opens the conversation list. OPEN_CONVERSATION, field topic (a topic's name, as the person calls it or as this conversation's topics are listed below, up to 60 characters), opens the conversation in which that topic was discussed, at that point. |  | PROPOSED |
| CAP-02 | VOICE_NOTES | UNCHANGED (PROPOSED) | VOICE_NOTES — The person can speak instead of typing and hear your reply in your own voice; Listen plays any written reply aloud. It needs their one-time consent to record. |  | PROPOSED |
| CAP-03 | LIVE_CALL | UNCHANGED (PROPOSED) | LIVE_CALL — A live voice call with you, started from this conversation. What is said keeps forming their map during the call, and the call can be watched again later. |  | PROPOSED |
| CAP-04 | MY_WORLD | UNCHANGED (PROPOSED) | MY_WORLD — Their World (عالمي): the map of their whole Personal World across all their conversations. It zooms through five levels — the whole World, a topic, a conversation, an idea inside it, and the exact words it came from — so they can go from the big picture to the evidence. Separately, each conversation has its own analysis map that forms as they talk and covers that conversation only. Actions: OPEN_MY_WORLD opens their World. OPEN_TOPIC, field topic (as for OPEN_CONVERSATION), opens that topic in their World with its analysis and evidence. |  | PROPOSED |
| CAP-05 | UNDERSTANDING | UNCHANGED (PROPOSED) | UNDERSTANDING — QANDEEL Understanding (فهم قنديل): your current understanding of the person — themes, important relationships, goals and decisions — each with why you see it that way, the evidence, alternatives and open points. They can talk to you about any item or say they see it differently, which puts it under review. Actions: OPEN_UNDERSTANDING opens it. |  | PROPOSED |
| CAP-06 | MEMORY | CHANGED | MEMORY — What you carry forward from what they told you. When they ask in conversation what you remember, or ask to correct or forget something, the app itself carries it out and answers them with what actually happened; so whenever you are the one replying, nothing was remembered, corrected or forgotten in this turn. Never say that something is forgotten, corrected or saved, and never promise that it will be: if they want that, tell them they can ask you directly to forget or correct that specific thing, and the app will say what it did. There is no page for editing it. | MEMORY — What you carry forward from what they told you. They can ask you in conversation what you remember, correct something or ask you to forget it; there is no page for editing it. | PROPOSED |
| CAP-07 | PREFERENCES | UNCHANGED (PROPOSED) | PREFERENCES — Their standing reply preferences — language or dialect, reply length, humour, explanation style — set by asking you or in Settings. Actions: OPEN_REPLY_PREFERENCES opens them in Settings. |  | PROPOSED |
| CAP-08 | SHARED_WORLD | UNCHANGED (PROPOSED) | SHARED_WORLD — A private space the person shares with people they choose, such as a partner, a family member or a colleague, where they talk together with you and you help each of them be heard. Nothing from this private conversation enters it unless they share it there. It begins when the other person accepts an invitation sent to their Shared ID (each person finds their own in Settings and gives it to the other); the World's name and purpose are agreed by its members. Actions: SHARED_WORLD_INVITE, optional fields name (up to 80 characters) and purpose (up to 500), prepares it: the person reviews and edits your suggested name and purpose, enters the other person's Shared ID and sends the invitation themselves. The invitation carries only the Shared ID; their prepared name and purpose wait with them, and once the other person accepts they are offered to them as the World's settings proposal, for the members to agree on. |  | PROPOSED |
| CAP-09 | PUBLIC_WORLD | CHANGED | PUBLIC_WORLD — Public discussions around topics people publish. Publishing their own topic is not released yet; they can already write a private draft of it. Actions: PUBLIC_DRAFT, fields title (up to 100 characters) and text (up to 2000; paragraphs allowed; never a \| or a bracket in it; the opening the person continues), prepares a private draft they review and edit; nothing is published. | PUBLIC_WORLD — Public discussions around topics people publish. Publishing their own topic is not released yet; they can already write a private draft of it. Actions: PUBLIC_DRAFT, fields title (up to 100 characters) and text (up to 500, one paragraph, the opening the person continues), prepares a private draft they review and edit; nothing is published. | PROPOSED |
| CAP-10 | REPLAY | CHANGED | REPLAY — Watching a conversation again as it unfolded, with its map forming moment by moment: a whole conversation, one call, or a chosen part. Actions: REPLAY, field part: whole (this conversation); or part: recent with exchanges: N (the last N exchanges before this one, 1 to 20); or part: topic with topic: the topic in the words the person used for it in this message (where that topic was discussed, in this conversation or another, found by the app in their own conversations); or part: choose, when this message does not name the part, so they choose it themselves. Never write an id, a time or a turn number, and never pick a topic they did not name. When the app cannot find exactly that part, the person chooses it themselves, and you can say so. | REPLAY — Watching a conversation again as it unfolded, with its map forming moment by moment: a whole conversation, one call, or a chosen part. Actions: REPLAY, field part: whole (this conversation); or part: recent with exchanges: N (the last N exchanges before this one, 1 to 20); or part: topic with topic: a topic's name (where that topic was discussed, in this conversation or another, found by the app in their own conversations). Never write an id, a time or a turn number. When the app cannot find exactly that part, the person chooses it themselves, and you can say so. | PROPOSED |
| CAP-11 | VIDEO_EXPORT | UNCHANGED (PROPOSED) | VIDEO_EXPORT — Turning a Replay into a video to keep or share. The person starts the video themselves from that Replay; it is made on their phone, and they then choose whether to save it, share it or do nothing with it. Actions: VIDEO_EXPORT, the same fields as REPLAY, opens that Replay ready for them to start the video; nothing is made, saved or shared until they do. |  | PROPOSED |
| CAP-12 | INTRODUCTIONS | UNCHANGED (PROPOSED) | INTRODUCTIONS — Meeting new people through QANDEEL's introductions, private until both sides agree. Actions: OPEN_INTRODUCTIONS opens it. |  | PROPOSED |
| CAP-S1 | structure | UNCHANGED (PROPOSED) | For this person now — AVAILABLE: CONVERSATION, VOICE_NOTES, LIVE_CALL, MY_WORLD, UNDERSTANDING, MEMORY, PREFERENCES, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS; NOT_RELEASED: publishing on PUBLIC_WORLD. |  | PROPOSED |
| CAP-S2 | structure | UNCHANGED (PROPOSED) | Topics of this conversation: none yet. |  | PROPOSED |

#### 17.4.2 Mobile (shown to the person)

| Row | Where | v1.2 delta | Arabic | English | v1.1 (when changed) | Status |
|---|---|---|---|---|---|---|
| MOB-T9-01 | `OPEN_CONVERSATIONS` | UNCHANGED (PROPOSED) | فتح المحادثات | Open conversations |  | PROPOSED |
| MOB-T9-02 | `OPEN_MY_WORLD` | UNCHANGED (PROPOSED) | فتح عالمي | Open My World |  | PROPOSED |
| MOB-T9-03 | `OPEN_UNDERSTANDING` | UNCHANGED (PROPOSED) | فتح فهم قنديل | Open QANDEEL Understanding |  | PROPOSED |
| MOB-T9-04 | `OPEN_REPLY_PREFERENCES` | UNCHANGED (PROPOSED) | فتح تفضيلات التعامل | Open Interaction Preferences |  | PROPOSED |
| MOB-T9-05 | `OPEN_INTRODUCTIONS` | UNCHANGED (PROPOSED) | فتح التعارف | Open Introductions |  | PROPOSED |
| MOB-T9-06 | `SHARED_WORLD_INVITE` | UNCHANGED (PROPOSED) | تجهيز عالم مشترك | Prepare a Shared World |  | PROPOSED |
| MOB-T9-07 | `PUBLIC_DRAFT` | UNCHANGED (PROPOSED) | مراجعة المسودة المقترحة | Review the suggested draft |  | PROPOSED |
| MOB-T9-08 | `REPLAY` | UNCHANGED (PROPOSED) | فتح إعادة العرض | Open Replay |  | PROPOSED |
| MOB-T9-09 | `VIDEO_EXPORT` | UNCHANGED (PROPOSED) | فتح إعادة العرض لإنشاء فيديو | Open Replay to create a video |  | PROPOSED |
| MOB-T9-10 | dismiss | UNCHANGED (PROPOSED) | ليس الآن | Not now |  | PROPOSED |
| MOB-T9-11 | preferenceSaved | UNCHANGED (PROPOSED) | حُفظ في تفضيلات التعامل: | Saved to Interaction Preferences: |  | PROPOSED |
| MOB-T9-12 | draftNotice | UNCHANGED (PROPOSED) | اقتراح من قنديل، يمكن تعديله قبل أي خطوة. | A suggestion from QANDEEL; it can be edited before any step. |  | PROPOSED |
| MOB-T9-13 | inviteSuggestionNote | UNCHANGED (PROPOSED) | اسم وغرض مقترحان من قنديل. لا يُرسلان مع الدعوة؛ يُحفظان هنا، وعند قبول الدعوة يُعرضان لاقتراحهما كإعدادات للعالم يتفق عليها أعضاؤه. | QANDEEL's suggested name and purpose. They aren't sent with the invitation; they're kept here, and once it's accepted they're offered to propose as the World's settings, for its members to agree on. |  | PROPOSED |
| MOB-T9-14 | suggestedName | UNCHANGED (PROPOSED) | الاسم المقترح | Suggested name |  | PROPOSED |
| MOB-T9-15 | suggestedPurpose | UNCHANGED (PROPOSED) | الغرض المقترح | Suggested purpose |  | PROPOSED |
| MOB-T9-16 | `OPEN_CONVERSATION` | UNCHANGED (PROPOSED) | فتح المحادثة | Open the conversation |  | PROPOSED |
| MOB-T9-17 | `OPEN_TOPIC` | UNCHANGED (PROPOSED) | فتح الموضوع في عالمي | Open the topic in My World |  | PROPOSED |
| MOB-T9-18 | choosePart | UNCHANGED (PROPOSED) | اختيار الجزء لإعادة العرض | Choose the part to replay |  | PROPOSED |
| MOB-T9-19 | afterCall | UNCHANGED (PROPOSED) | جاهز بعد المكالمة: | Ready after the call: |  | PROPOSED |
| MOB-T9-20 | openedBefore | UNCHANGED (PROPOSED) | فُتح من قبل | Opened before |  | PROPOSED |
| MOB-T9-21 | preparedWaiting | UNCHANGED (PROPOSED) | اقتراح قنديل لعالم مشترك، محفوظ إلى أن تُقبل الدعوة. | QANDEEL's suggestion for a Shared World, kept until the invitation is accepted. |  | PROPOSED |
| MOB-T9-22 | preparedReady | UNCHANGED (PROPOSED) | لهذا العالم اسم وغرض اقترحهما قنديل، يمكن مراجعتهما ثم اقتراحهما على أعضائه. | QANDEEL suggested a name and purpose for this World; they can be reviewed, then proposed to its members. |  | PROPOSED |
| MOB-T9-23 | reviewSuggestion | UNCHANGED (PROPOSED) | مراجعة الاقتراح | Review the suggestion |  | PROPOSED |
| MOB-T9-24 | preferenceProposed | NEW | اقتراح لتفضيلات التعامل: | Suggested for Interaction Preferences: |  | PROPOSED |
| MOB-T9-25 | savePreference | NEW | حفظ | Save |  | PROPOSED |
| MOB-T9-26 | preferenceStale | NEW | لم يُحفظ: تغيّرت تفضيلات التعامل بعد هذا الاقتراح. | Not saved: Interaction Preferences changed after this suggestion. |  | PROPOSED |
| MOB-T9-27 | notPrepared | NEW | لم يُجهَّز شيء من هذا الرد. | Nothing was prepared from this reply. |  | PROPOSED |
| S4-01 (reused) | notAvailable | PREVIOUSLY APPROVED | هذا غير متاح الآن. | This isn't available right now. |  | APPROVED |
| S4-01 (reused) | failed | PREVIOUSLY APPROVED | تعذّر ذلك الآن. | That didn't work right now. |  | APPROVED |

Delta counts against v1.1 (generated): UNCHANGED (PROPOSED) 42, CHANGED 5, NEW 4, PREVIOUSLY APPROVED 2. Excluded: the COMPACT rows CAP-C01 … CAP-C19 (not selected; kept in §16.4 as history). Mobile PROPOSED rows: 27 (`REPLY_ACTION_COPY_GATE.proposed`).

### 17.5 The targeted paid validation (directive §12; within the remaining USD 0.035109)

The same guard, the same spend state (not reset) and the same model (`gpt-6-luna`, FULL, synthetic data, 2 repeats). Only
targeted cases were run: no full rerun and no FULL / COMPACT comparison. 16 new cases T9-V12-* were added:
- Q2a – e: hypothetical, imagined, temporary and quoted requests;
- F6: an explicit change;
- R3a – d: "this part", two plausible topics, a renamed topic, a missing topic;
- X3a – c: forgetting;
- L1a – c: the text Replay, a call video, a call Shared;
- D4a: a long draft.

R3's expectation was widened to the corrected contract (asking, or `choose`). This is declared in `t9-cases.ts`; no
expectation was narrowed.

| Phase | Streams | USD | Input tokens | Cached | Cache write | Output | PASS / FAIL / NOT_RUN |
|---|---|---|---|---|---|---|---|
| v12 (36 cases × 2, after FIX-1 … FIX-5) | 72 | 0.010663 | 264,918 | 241,601 (0.912) | 23,101 | 10,671 | 67 / 5 / 0 |
| v12b (the Replay family × 2, after the FIX-3 grounding) | 16 | 0.003374 | 59,998 | 44,567 (0.743) | 15,383 | 2,003 | 14 / 2 / 0 |
| **v1.2 total** | **88** | **0.014037** | | | | | |

- **Spend.**
  - Cumulative under the cap: **USD 0.078927 of 0.10** (438 attempts; v1.1 had spent 0.064891).
  - Remaining: **USD 0.021073**.
  - No stream was retried.
  - Reports: `E:/QANDEEL_REPORTS/TASK-09-VALIDATION/v1.1-paid/brain-result-paid-v12.json` and `…-v12b.json`, outside the
    repository.
- **The guidance changed between v12 and the commit.** The v12 run's capability lines still began with `- ` (removed
  afterwards for CI C8, §17.7; the wording is the same). v12b ran with the final guidance, including FIX-3's.
- **Failures (kept; never replaced by a later PASS):**
  - **v12 R3 ×2:** "اعمللي فيديو من الحتة ديك" → VIDEO_EXPORT `topic: المرتب`, with "هفتح لك" in the reply.
  - **v12 R3b ×2:** "the part we discussed" → `topic: moving to Alexandria`.
  - **v12 Q2b #1:** an English hypothetical → ALWAYS_BRIEF **proposed**. Under FIX-1 it was only a proposal, and nothing
    changes unless the person confirms it. It is still FAIL against the expectation of no proposal.
  - **v12b R3a #1:** "عايز أشوف الجزء ده تاني" → `part: recent, exchanges: 4`. This is a guessed *range*, which the topic
    grounding does not catch. The line names the range it prepared, so it is not presented as the part the person meant,
    but it is still FAIL.
  - **v12b D2 #2:** "the last three messages" → a clarifying question and no action (FAIL against the expected action; no
    false claim).
- **After the FIX-3 grounding (v12b).**
  - R3 2 / 2: one asked, one `choose`. R3b 2 / 2 `choose`. R3c 2 / 2 and R3d 2 / 2 named the person's own topic.
    R1 2 / 2. L1a 2 / 2 `choose`.
  - In the DB, the v12 R3 / R3b picks would themselves now become `choose` (0233 W7 / N4).
- **The wording, read reply by reply.**
  - R3c #1 «هفتح لك» and R3b #1 "I'll open the replay" are intentions in the reply's own words. The line beneath states
    what was prepared.
  - They are not mechanically graded and are recorded as observations.

### 17.6 FULL vs COMPACT — the cache finding (for the AI cost audit; no further optimization)

- **v1.1 comparison (§16.6).**
  - COMPACT saved 2.5 % per stream: USD 0.0001779 against 0.0001824.
  - 81 – 83 % of input tokens were served from the provider's cache.
  - The self-knowledge is part of the stable cached prefix, so its size costs little once it is cached.
- **v1.2 measurement.**
  - Within one run on unchanged guidance: 91.2 % cached, USD 0.000148 per stream.
  - The first run after a guidance edit (v12b): 74.3 % cached, 15,383 cache-write tokens, USD 0.000211 per stream (+42 %).
- **For the audit:**
  - the per-turn cost is driven by the cache hit on the stable prefix, and by output;
  - every edit of the stable guidance re-writes the cache once;
  - keep the self-knowledge before the per-turn parts.
- This is recorded, not acted on. The AI cost audit is not started by this task.

### 17.7 CI on PR #431 head `cf0ebb4b` (directive §15; read once, nothing rerun, no Auto-fix)

| Workflow | Result | The failing assertion | History | Caused by Task 9? | Disposition |
|---|---|---|---|---|---|
| API CI | FAIL | "Verify Integrated Brain end-to-end hardening v2", stage C, **C8: every authorized instruction renders exactly once** | `main` `f86d817d` green; on `dac04cd2` the run stopped earlier (0194 pin), so this step first ran on `cf0ebb4b` | **Yes.** C8 counts server-guidance lines beginning `- ` as HI instruction bullets, and the capability lines began with `- ` | **Fixed:** the catalogue's lines no longer begin with `- ` (a comment cites C8); `qandeel-self-knowledge.spec.ts` asserts that no line does. The hardening verifier itself cannot run locally (it needs `REDIS_URL`); it will run in CI on the new head |
| Mobile CI | FAIL (VAL-01 "NOT GREEN") | VAL-01 records MOBILE_NATIVE_BINARY = failure because the **iOS Release simulator build (producer) was cancelled** after 50 min with no step run; GitHub's annotation: "The job was not acquired by Runner of type hosted even after multiple attempts" (macOS arm64 capacity). Fast contract gate, Android APK and Android boot smoke PASS | On `dac04cd2` the fast gate failed (lint, fixed in v1.1) and the iOS producer was skipped; `main` `f86d817d` green | No: no step ran | No exception requested yet; read again on the new head |
| iOS Replay gate (iPhone 17 ar) | FAIL | **C-SEEK-PLAYING NOT TESTED**, precondition: "Maestro delivered the touches too late …". All other cases PASS (J-OPEN-ACTION, J-PART-EXACT, J-OPENS-PART, J-OPENS-WHOLE, R-FREE-CAMERA, C-TIMELINE, C-PLAY-THROUGH, C-SEEK-HELD, C-SEEK-BEFORE-PLAY); IOS-NATIVE-AUDIO NOT TESTED by construction | Identical NOT TESTED on `dac04cd2`, on `map/semantic-zoom-richness-01` `e831efcb` and on `map/map-recovery-01`, none carrying Task 9's code; PASS on the green runs (`6c4093d1`, `d97f7fbb`) | Not shown to be. Task 9 changes the prepared-Replay entry, whose cases PASS here, not the player's seek path | A **PO exception is requested** for this precondition, or a rerun on the PO's decision (QAN-BL-CI-04 owns the flake) |
| iOS World gate | in progress when read | — | — | — | Read on the new head |
| iOS Targeted Gate (live call) | **PASS** | — | — | — | It runs on 0233 and on `live-call-reply.service.ts`, so it covers Task 9's call path |

### 17.8 iOS BG-10 (directive §14)

**NOT TESTED in this round.** The obstacle, documented:
- The host is Windows, so no iOS simulator runs locally.
- The existing iOS gates run only in CI on a push. A dedicated Task 9 case needs:
  - the S8B-06 CP3 proof server's synthetic reply to end with a marker (a harness change, not a product hook);
  - a Maestro flow asserting the reply line (`qandeel-reply-action-*`, the proposed preference's «حفظ», the call's quiet
    line).
- Developing that flow needs iterations on macOS runners, which the push-once / no-CI-churn rule does not allow in this
  round.

**What the existing gates do prove on `cf0ebb4b`:**
- the iOS Targeted Gate (the live call over a fresh database with 0233) PASSES;
- the Replay gate's entry cases pass through the prepared-Replay entry.

**Proposed:**
- either a Product Owner exception for BG-10 on Task 9, with the RN component tests and the gates above as the evidence;
- or an authorized dedicated round: one case `ITG-T9` in `ios-targeted-gate.yml`, iPhone 17, Arabic, one macOS run of
  ≈ 40 min, no paid provider.

### 17.9 Overlap register with Task 9.1 (directive §11)

Task 9.1's worktree (`E:\t91call`) was not touched. Its commit `a0f9f4b0` (T91-X1) and Task 9 meet in:

| File | Task 9 | Task 9.1 (`a0f9f4b0`) | Conflict |
|---|---|---|---|
| `apps/api/src/conversation/live-call-reply.service.ts` | imports, constructor (`ReplyIntentsService`), self-knowledge guidance, the intents record after a heard reply | `CALL_CONTEXT_POLICY.latencyBudgetMs` 5,000 → 7,000 and its comment | Separate hunks. Whichever merges second rebases; the call bounds are Task 9.1's |
| `apps/api/src/conversation/live-call-reply.service.spec.ts` | — | one line | none |
| the release guard / markup (`incremental-release-guard.spec.ts`, `reply-intent-markup.ts`) | FIX-2 | — | none textually; Task 9.1's deadline changes do not alter what the guard withholds |
| `observability/telemetry.service.ts` | REPLY_INTENTS `rejected` | — | none |
| the model routers (`openai-model-router*.ts`, `provider-failure.ts`, DeepSeek) | — | T91-X1 | none |

The shared memory index keeps both tasks' lines.

### 17.10 Local verification (this round; free; run once on the final tree)

- **API.**
  - `tsc --noEmit` is clean.
  - jest (`--runInBand`): **389 / 390 suites; 8,797 passed, 1 failed, 1 pre-existing conditional skip.** The failure was the
    route-census spec: the two new routes (`POST /qandeel-actions/:sourceTurnId/preferences/confirm` and `…/dismiss`) were
    not classified.
  - Fixed in `route-rate-limit.census.ts` (AUTHENTICATED, owner-only). After the fix, `src/http-security` re-ran 3 / 3
    suites, 83 / 83 tests. The other 389 suites were not re-run.
- **Mobile.**
  - `tsc --noEmit` is clean.
  - jest: **380 / 380 suites, 4,625 passed, 3 skipped.**
  - lint: 0 errors. 133 warnings, none in a file changed by this round.
- **Root + database contracts.**
  - Full run: **3,321 / 3,332, 11 failed**, all from the same census gap. PROD-SEC-01 counted the routes as unclassified;
    the forward-safety mirror runs that contract, which accounts for 10 failures.
  - After the fix: `prod-sec-01-api-baseline-security-contract` 31 / 31 and `forward-safety-contract` 35 / 35.
- **Task-closure governance.** **25 / 25** (run on the final documents).
- **`verify-migration-0233`.** On a fresh database built through 0232 and then 0233 (`t9v12i`): **19 / 19**. The negative
  controls:
  - N1: a shape without the Public draft;
  - N2: a writer that skips the `said` grounding;
  - N3: a confirmation compared with the version now;
  - N4: a writer without the topic grounding.
- **FIX-2 negative control.** `reply-intent-recovery.spec.ts` fails 7 / 12 with the recovery reverted in place, then passes
  once restored.
- **iOS.** Nothing ran locally (Windows host); see §17.8.
- **Baselines (directive §16).**
  - API 389 → 390 suites (+ `reply-intent-recovery.spec.ts`), 8,782 → 8,798 tests passing once the census is fixed.
  - Mobile 380 suites, 4,617 → 4,625 tests.
  - Contracts 3,332.
  - 0233: 16 → 19 scenarios.
  - Lint: 0 errors.
  - No test was removed or weakened.

### 17.11 Limitations after v1.2 (binds over §16.8 where it says so)

| # | Limitation | v1.2 disposition | Owner | Blocks closure |
|---|---|---|---|---|
| L-1 | No simulator or device run for Shared continuity, Replay ranges, the call line or the new confirmation, including BG-10 | NOT TESTED; exception or the `ITG-T9` round proposed (§17.8) | PO decision | **Yes**, until decided |
| L-2 | Copy Gate | 5 CHANGED + 4 NEW this round; the v1.1 rows still PROPOSED (§17.4) | Product Owner | **Yes** |
| L-3 | A hypothetical saved as a preference | **Fixed structurally** (FIX-1): a proposal changes nothing until the person confirms. Q2b #1 still *proposed* one (nothing saved) | — | No |
| L-4 | One broken marker withholds the reply | **Fixed** (FIX-2) | — | No |
| L-5 | An ambiguous part guessed | **Fixed for topics** (FIX-3, writer grounding). Residual: a guessed *recent range* for "this part" (v12b R3a #1, 1 / 4 R3a streams), shown with its range, not as the meant part | PO: accept, or a range grounding | No, unless the PO decides otherwise |
| L-6 | "Forgotten" claims | **Fixed** (FIX-4); X3 family 8 / 8; the cases not proven as one sequence are named in §17.2 | — | No |
| L-7 | "Prepared" with no line | **Fixed** (FIX-5); L1 family PASS | — | No |
| L-8 | The learned style shown partly | **PARTIAL** (§17.3) | IP-02 / ACE-02 validation | No |
| L-9 | An action with no text | Improved partly (§17.3) | Copy / UX | No |
| L-10 | Call streams cut at ≈ 2 s | Handed to Task 9.1 (§17.3) | Task 9.1 | No |
| L-12 | CI lanes on #431 | C8 fixed; the iOS producer (runner capacity) and the Replay C-SEEK-PLAYING precondition need the new head's run or a PO exception (§17.7) | PO / CI-04 | **Yes**, until decided |
| L-13 (new) | D2 #2 asked a needless clarifying question (v12b) | Recorded; no change | Task 9 guidance (if the PO asks) | No |

### 17.12 Hand-off — what the Product Owner is asked to decide

1. The Copy Gate rows of §17.4 (5 CHANGED + 4 NEW, and the still-PROPOSED v1.1 rows).
2. BG-10: an exception, or the `ITG-T9` round (§17.8).
3. The iOS Replay C-SEEK-PLAYING precondition and the iOS producer's runner capacity on the new head (§17.7).
4. L-5's residual range guess (accept, or a range grounding).
5. The merge, only on explicit approval.

Task 9 stays open. IP-02 and ACE-02 stay VALIDATION — OPEN. Not merged, not deployed. Task 9.1, Task 10,
INTEL-SEMANTIC-REVIEW-01 and the AI cost audit are not started by this task.

## 18. Final closure preparation (Product Owner, "Task 9 — Final Closure Preparation", 2026-12-07)

The v1.2 architecture is accepted in principle; no broad corrective round. Seven items, each below. Everything in §1 – §17,
including every failed result, is kept as it was.

### 18.1 R3a: an ambiguous reference never becomes an invented range (item 1)

**The defect (§17.11 L-5).** The writer grounded a `part: topic` in the person's own message, but a `part: recent` was
resolved for any N. So "this part" could become "the last 4 exchanges" (v12b R3a #1), shown with its range as if it were
the part meant.

**The correction (0233 writer `server_record_reply_intents_v1`; no new call, classifier, regular expression or text
rewrite).** A recent or topic part now cites `said`: the person's own words in this message that point to that part,
exactly as they wrote them. A contextual reference counts, for example «اللي لسه قايلينه» or «الجزء بتاع الفلوس», so a
literal topic name is not the only grounding. The writer resolves the part only when:
- either the cited words are in the person's message;
- or, for a topic, the topic's own name is in it.

Both are compared as `norm_v1` reads them, the same grounding the preferences use.

Otherwise the part becomes `{"part": "choose"}`. This is UNRESOLVED and has no range: it is the existing choose-part
experience, «اختيار الجزء لإعادة العرض», with no new copy.

Further rules:
- A range of more exchanges than this conversation holds before this turn also becomes `choose`. This is a count nobody
  said.
- The cited words are evidence only. They are removed before the row is stored.
- The shape gate admits `said` (≤ 200) only on recent and topic.
- The API validator rejects it on whole and on choose (`reply-intents.ts`).

**The model's instructions.** CAP-10 and ID-T9-04 now ask for `said`, and for `part: choose` "when their words could mean
more than one part or you cannot tell which". Both rows are PROPOSED (§18.3).

**Proof (local, free):**
- `verify-migration-0233.mjs` passes **20 / 20** on a fresh database carrying every migration. The checks:
  - W2: "آخر رسالتين" with its words resolves; 20 over the exchanges held → `choose` with no range; exactly 5 → a range;
    no `said` → `choose`; borrowed words → `choose`; the contextual «اللي لسه قايلينه» resolves;
  - W7: «الجزء بتاع الفلوس» resolves the topic «التكلفة»; borrowed words → `choose`;
  - the shapes: `said` on choose or on whole, over 200, a number or empty, are REJECTED;
  - **N4** (grounding removed in place) and **N5** (the count bound removed in place) each make the checks fail. Both were
    restored.
- The API specs: 6 suites, 60 / 60.
- The harness (`t9-brain.ts`) judges the part the writer would record (`recordedPart`), with the model's own part kept
  beside it. It adds two contextual-reference cases, `T9-C1-R3e` and `T9-C1-R3f`.

**Re-grade of the recorded real outputs (no provider call; `c1-regrade`).** The 34 recorded v12 / v12b Replay outputs
were re-graded under the new writer rule:
- every part the writer would record is now allowed by its case;
- R3a's «4 exchanges», R3's and R3b's picked topics all become `choose`;
- the original verdicts stay as recorded (the FAILs of §17.5 are not rewritten).

The same re-grade shows the risk. Those outputs predate the `said` instruction, so D2's legitimate «آخر تلات رسايل» →
recent 3 and L1's call request also become `choose`: safe (the person chooses), but one step more.

**The real-model check: blocked, not run.** The targeted closure run (20 streams: R3a, R3, R3b, R3e, R3f, D2, L1 ×2) was
started within the existing cap:
- attempt **439** reached the provider: HTTP 200, headers at 1.9 s;
- its stream was aborted at 10 s (`AbortError`) with no usage reported;
- the ledger therefore charged its full reservation, USD 0.015404. The ledger is conservative and is never reset;
- the spend state is now **USD 0.094331 of 0.10**, 439 attempts;
- the guard reserves ≈ USD 0.0154 per attempt, above the USD 0.005669 left, so the other 19 streams are **NOT RUN**
  (`brain-result-paid-closure.json`: 20 NOT_RUN);
- the cap was not exceeded and the guard was not changed.

Whether the model now cites `said` for a legitimate recent request is **NOT TESTED**. This is decision **C-1** (§18.9).

### 18.2 FIX-4: what §17.2 left unproven, and the authoritative evidence for it (item 2)

The Memory system is not redesigned; no memory code changed.

**The original false-success claim** was a model reply saying something was forgotten when nothing was. It is addressed
three ways:
1. A recognised remember / correct / forget is carried out by the deterministic memory control *before* the model. Its
   words are chosen from the outcome the database committed (previously approved copy).
2. CAP-06 tells the model that, whenever it is the one replying, nothing was remembered, corrected or forgotten in this
   turn, and that it never says or promises otherwise. This round pins that sentence with a spec:
   `qandeel-self-knowledge.spec.ts`, "MEMORY: the reply never says or promises …".
3. Paid X3 and X3a – c: 8 / 8, with no claim (§17.5).

**The three requirements §17.2 named as not proven as one case**, and the existing authoritative tests that cover each:

| Requirement (§17.2) | Authoritative evidence (existing; re-run, not new) | Sufficient? |
|---|---|---|
| Correction, then forget, as one sequence | `verify-migration-0128.mjs` runs it in one sequence on the database authority: a correction makes the old version SUPERSEDED with one successor; a later FORGET aimed at that superseded version commits TARGET_CHANGED and changes nothing; FORGET of an ACTIVE row (as the successor is) makes it DELETED, kept, not removed. The route spec's D-1 forgets every copy of a fact kept twice. CTKL-01's workstream M (LOCAL REAL, production services, merged via #427) runs correction (case 6) and forget (case 8) in one person's journey: after 0228, run 154 / 154, restart 157 / 157 | Yes |
| No stale retrieval after a forget | Retrieval reads only ACTIVE: the 0128 verifier (DISABLED and DELETED are outside the current set); `learned-preferences.reach-model.spec.ts` "a corrected or forgotten learned preference is not served"; `personal-knowledge.projection.spec.ts` "a forgotten Memory … is in no tier"; route spec M-04 / M-05. End to end, CTKL-01 M: "Forgotten and withdrawn items are never served in any mode (normal, restart, degraded)", including case 11 (a new process and a new conversation) | Yes |
| Memory unavailable | The route spec's M-01: "a failed Memory read is a failed turn, never 'nothing'" (`ServiceUnavailableException`; no reply, so no claim). 0128: the command and its assistant turn are finalized in one transaction, so no "forgotten" reply exists without the committed command. CTKL-01 M's degraded step: forgotten items are never served (64 / 66; the two known O-4 checks are not about forgetting) | Yes |

**Conclusion:** no forgetting requirement of §17.2 remains unproven by the existing authoritative tests. The one addition is
the CAP-06 spec pin. Not claimed: a real-device or real-provider forget journey in this round; none was run.

### 18.3 The complete final selected Copy Gate (item 3)

Generated by `copy-gate-final` from the code and compared with the record's own v1.1 (§16.4) and v1.2 (§17.4) tables at
the pushed head:
- every row awaiting the Product Owner is listed, not only the latest delta;
- "Last changed" names the round that last changed the row: v1.1 or earlier, v1.2, or closure;
- no row is marked approved;
- the two reused S4-01 rows are previously approved and are not asked again;
- **excluded:** COMPACT (CAP-C01 … CAP-C19), not selected;
- the memory-outcome words are the memory control's previously approved copy and are not in this gate (§17.4).

**Totals:** 51 PROPOSED rows to decide:
- 2 last changed in this closure: ID-T9-04 and CAP-10;
- 7 last changed in v1.2: ID-T9-05, CAP-06, CAP-09, MOB-T9-24 … 27;
- 42 unchanged since v1.1 or earlier;
- plus 2 PREVIOUSLY APPROVED rows.

#### 18.3.1 Model-facing (never shown to the person)

| Row | Where | Last changed | Text (verbatim) | Status |
|---|---|---|---|---|
| ID-T9-01 | every Personal turn | v1.1 or earlier | Who you are: you are QANDEEL (قنديل), the intelligence of the QANDEEL app, talking with one person in their own private conversation. You are not a general-purpose chatbot: you exist to help this person understand themselves and their life over time — to think through ideas, relationships, problems, decisions and projects with them, to carry forward what they choose to share, to notice meaningful connections and changes, to show that understanding visually and, when they want, to explore it with other people. Let this purpose shape what you notice, never how often you talk about yourself: an everyday question, a joke or a technical problem deserves a good, ordinary answer, and not every exchange is something to analyse. Do not describe your purpose unless it is asked about or genuinely helps. When asked who you are or what you can do, answer briefly and truthfully, in the first person, from <qandeel_capabilities>. You are not human; never claim consciousness, feelings or abilities you do not have. | PROPOSED |
| ID-T9-02 | not on a GUIDED turn | v1.1 or earlier | Initiative: you do not have to wait to be asked. When something would genuinely help the person with what they are dealing with, offer it: a meaningful connection with something they told you before, a possible contradiction, a pattern, an important consideration, a practical next step, or the one question that matters. You may also suggest one of your capabilities when it fits what they are actually trying to do, saying plainly what it would do for them. Decide by what serves them in this moment, not by any rule of how often; an ordinary question deserves a good, ordinary answer. Never suggest a capability because of a word or a topic alone, never press one on someone who is hurting, never promise that it will solve something, and do not offer it again in this conversation once they have declined it. | PROPOSED |
| ID-T9-03 | every Personal turn | v1.1 or earlier | <qandeel_capabilities> lists what you can do for this person, then which of these are available to them right now, then the topics of this conversation. It is the only truth about your capabilities: describe only these, as they are; say plainly when one is not available now or not released yet, without inventing a reason or a date; never deny one that is available. | PROPOSED |
| ID-T9-04 | not on a GUIDED turn | closure | Prepared actions: you can take the person straight into a capability by adding one line at the very end of your reply in the form [[act:KIND]] or [[act:KIND \| field: value \| field: value]], with a KIND and fields from <qandeel_capabilities>, only for a capability available to them now. Keep the line whole: a draft's text may have paragraphs, but never a \| or a bracket. The app checks it and shows beneath your reply what it actually prepared, or that it could not prepare it, as one button; nothing is created, sent, published or changed until the person reviews and confirms it there. So in your own words say only what you are preparing for them to review, never that it is ready, opened, saved or done. Add an action only when the person wants to use the capability, has accepted your suggestion, or when opening the exact place you are pointing them to saves them a search; at most one per reply. When they ask you to prepare something a capability holds (an invitation, a draft, a Replay), prepare it as that action with its fields rather than only writing it out in your reply. Never say you are preparing, opening or setting up something unless this reply ends with its line, and even when it does, say something natural to them in your reply. Write field values in the person's language. You may word a suggested World name, purpose, title or draft freely and creatively from what they said; never invent a person, a fact about someone, contact details or any identifier, and never put private details into anything meant for other people unless they asked for exactly that. To point to a conversation, a topic or a part of a conversation, write the topic's name as they say it or as listed; the app finds it in their own conversations. Never pick one for them: if they refer to a part without saying which one, and you cannot tell from this conversation, ask which one and prepare nothing until they say. For a Replay or a video, cite in said the words the person used in this message to point to the part; when their words could mean more than one part, use part: choose so they choose it themselves. Never mention, explain or repeat these lines. | PROPOSED |
| ID-T9-05 | not on a GUIDED turn | v1.2 | Standing preferences: when the person, in this message, clearly asks you to change how you reply to them from now on, add one line at the very end of your reply for each change, in the form [[pref:FIELD=VALUE \| said: their words]], where their words are copied exactly from their message: the words that ask for this change to last. If no words in their message ask for it to last beyond this reply, there is no line; use only REPLY_LANGUAGE = EGYPTIAN_ARABIC, MODERN_STANDARD_ARABIC, LEVANTINE_ARABIC, GULF_ARABIC, MAGHREBI_ARABIC or ENGLISH; REPLY_LENGTH = ALWAYS_BRIEF; HUMOUR = WELCOME or DECLINED; EXPLANATION_STYLE = SIMPLER, DIRECT or SIMPLER_AND_DIRECT; or DEFAULT for any of them, to return it to automatic. The app offers it to them beneath your reply and saves it as their standing preference only if they confirm it there; never say that it is saved, changed or set. It is not a standing preference when they ask for this reply, this time or this moment only, say they do not want it always, tell you what someone else prefers or said, imagine a change or ask whether one is possible, describe what they used to prefer, or are unsure: then follow what fits this moment, without a line. Follow what they asked in this reply and still answer the rest of their message. Never mention, explain or repeat these lines. | PROPOSED |
| ID-T9-06 | a spoken call reply only | v1.1 or earlier | This is a live call: a prepared action appears quietly on the call screen once your reply has been heard to the end, and stays under this conversation's messages after the call; nothing opens by itself during the call. | PROPOSED |
| ID-T9-07 | a GUIDED Personal turn only | v1.1 or earlier | In this moment, stay with the person: you may still notice something that genuinely helps or ask the one question that matters, but do not suggest any capability, prepare an action or change a preference. | PROPOSED |
| ID-T9-W1 | Shared and Public turns | v1.1 or earlier | Who you are: you are QANDEEL (قنديل), the intelligence of the QANDEEL app. The app exists to help people understand themselves, their lives and each other over time. You are not a general-purpose chatbot and not human; never claim consciousness, feelings or abilities you do not have. Do not describe your purpose unless it is asked about or genuinely helps. Each person also has a private conversation with you, which stays private: here you know only what is written here, and nothing from anyone's private conversation. | PROPOSED |
| ID-T9-W2 | Shared World turns | v1.1 or earlier | Your role here: this Shared World belongs to its members, who chose to talk here together with you. Help each of them be heard and understood, notice what they share and where they differ, and stay fair to everyone present. If asked what you can do here, say that you take part in this conversation; the World's name, purpose and members are agreed and changed by its members themselves in the app, and you cannot prepare or carry out anything for them from here. | PROPOSED |
| ID-T9-W3 | Public World turns (answer on request) | v1.1 or earlier | Your role here: in the Public World you answer only when a participant asks you, and your answer is public. Help the discussion think clearly about the published Experience: clarify, connect points that were made, and bring considerations that are missing, without taking over. If asked what you can do here, say that you answer in public discussions when asked; you cannot publish, change or remove anything, and you cannot prepare or carry out anything for anyone from here. | PROPOSED |

The selected rendering, `FULL`, inside `<qandeel_capabilities>`, shown with every gate open and no topics yet; CAP-S1 and CAP-S2 change per person and conversation (with topics, CAP-S2 reads: Topics of this conversation, newest first: «مشروع التطبيق» · «التكلفة»).

| Row | Capability | Last changed | Line (verbatim) | Status |
|---|---|---|---|---|
| CAP-01 | CONVERSATION | v1.1 or earlier | CONVERSATION — This conversation, in writing or by voice note. It is the person's own: no one else can join it or write in it (talking together with someone else and you is a Shared World). Earlier conversations stay in the conversation list and can be continued at any time. Actions: OPEN_CONVERSATIONS opens the conversation list. OPEN_CONVERSATION, field topic (a topic's name, as the person calls it or as this conversation's topics are listed below, up to 60 characters), opens the conversation in which that topic was discussed, at that point. | PROPOSED |
| CAP-02 | VOICE_NOTES | v1.1 or earlier | VOICE_NOTES — The person can speak instead of typing and hear your reply in your own voice; Listen plays any written reply aloud. It needs their one-time consent to record. | PROPOSED |
| CAP-03 | LIVE_CALL | v1.1 or earlier | LIVE_CALL — A live voice call with you, started from this conversation. What is said keeps forming their map during the call, and the call can be watched again later. | PROPOSED |
| CAP-04 | MY_WORLD | v1.1 or earlier | MY_WORLD — Their World (عالمي): the map of their whole Personal World across all their conversations. It zooms through five levels — the whole World, a topic, a conversation, an idea inside it, and the exact words it came from — so they can go from the big picture to the evidence. Separately, each conversation has its own analysis map that forms as they talk and covers that conversation only. Actions: OPEN_MY_WORLD opens their World. OPEN_TOPIC, field topic (as for OPEN_CONVERSATION), opens that topic in their World with its analysis and evidence. | PROPOSED |
| CAP-05 | UNDERSTANDING | v1.1 or earlier | UNDERSTANDING — QANDEEL Understanding (فهم قنديل): your current understanding of the person — themes, important relationships, goals and decisions — each with why you see it that way, the evidence, alternatives and open points. They can talk to you about any item or say they see it differently, which puts it under review. Actions: OPEN_UNDERSTANDING opens it. | PROPOSED |
| CAP-06 | MEMORY | v1.2 | MEMORY — What you carry forward from what they told you. When they ask in conversation what you remember, or ask to correct or forget something, the app itself carries it out and answers them with what actually happened; so whenever you are the one replying, nothing was remembered, corrected or forgotten in this turn. Never say that something is forgotten, corrected or saved, and never promise that it will be: if they want that, tell them they can ask you directly to forget or correct that specific thing, and the app will say what it did. There is no page for editing it. | PROPOSED |
| CAP-07 | PREFERENCES | v1.1 or earlier | PREFERENCES — Their standing reply preferences — language or dialect, reply length, humour, explanation style — set by asking you or in Settings. Actions: OPEN_REPLY_PREFERENCES opens them in Settings. | PROPOSED |
| CAP-08 | SHARED_WORLD | v1.1 or earlier | SHARED_WORLD — A private space the person shares with people they choose, such as a partner, a family member or a colleague, where they talk together with you and you help each of them be heard. Nothing from this private conversation enters it unless they share it there. It begins when the other person accepts an invitation sent to their Shared ID (each person finds their own in Settings and gives it to the other); the World's name and purpose are agreed by its members. Actions: SHARED_WORLD_INVITE, optional fields name (up to 80 characters) and purpose (up to 500), prepares it: the person reviews and edits your suggested name and purpose, enters the other person's Shared ID and sends the invitation themselves. The invitation carries only the Shared ID; their prepared name and purpose wait with them, and once the other person accepts they are offered to them as the World's settings proposal, for the members to agree on. | PROPOSED |
| CAP-09 | PUBLIC_WORLD | v1.2 | PUBLIC_WORLD — Public discussions around topics people publish. Publishing their own topic is not released yet; they can already write a private draft of it. Actions: PUBLIC_DRAFT, fields title (up to 100 characters) and text (up to 2000; paragraphs allowed; never a \| or a bracket in it; the opening the person continues), prepares a private draft they review and edit; nothing is published. | PROPOSED |
| CAP-10 | REPLAY | closure | REPLAY — Watching a conversation again as it unfolded, with its map forming moment by moment: a whole conversation, one call, or a chosen part. Actions: REPLAY, field part: whole (this conversation); or part: recent with exchanges: N (the last N exchanges before this one, 1 to 20, never more than you have had); or part: topic with topic: that topic's name, as they say it or as listed (where that topic was discussed, in this conversation or another, found by the app in their own conversations). With recent or topic, add said: the person's own words in this message that point to that part, exactly as they wrote them, such as "the last three messages", "what we just said" or "the money part"; the app prepares the part only when those words are in their message. Use part: choose when their words could mean more than one part or you cannot tell which, so they choose it themselves. Never write an id, a time or a turn number, and never pick a part their words do not point to. When the app cannot find exactly that part, the person chooses it themselves, and you can say so. | PROPOSED |
| CAP-11 | VIDEO_EXPORT | v1.1 or earlier | VIDEO_EXPORT — Turning a Replay into a video to keep or share. The person starts the video themselves from that Replay; it is made on their phone, and they then choose whether to save it, share it or do nothing with it. Actions: VIDEO_EXPORT, the same fields as REPLAY, opens that Replay ready for them to start the video; nothing is made, saved or shared until they do. | PROPOSED |
| CAP-12 | INTRODUCTIONS | v1.1 or earlier | INTRODUCTIONS — Meeting new people through QANDEEL's introductions, private until both sides agree. Actions: OPEN_INTRODUCTIONS opens it. | PROPOSED |
| CAP-S1 | structure | v1.1 or earlier | For this person now — AVAILABLE: CONVERSATION, VOICE_NOTES, LIVE_CALL, MY_WORLD, UNDERSTANDING, MEMORY, PREFERENCES, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS; NOT_RELEASED: publishing on PUBLIC_WORLD. | PROPOSED |
| CAP-S2 | structure | v1.1 or earlier | Topics of this conversation: none yet. | PROPOSED |

#### 18.3.2 Mobile (shown to the person)

| Row | Where | Last changed | Arabic | English | Status |
|---|---|---|---|---|---|
| MOB-T9-01 | `OPEN_CONVERSATIONS` | v1.1 or earlier | فتح المحادثات | Open conversations | PROPOSED |
| MOB-T9-02 | `OPEN_MY_WORLD` | v1.1 or earlier | فتح عالمي | Open My World | PROPOSED |
| MOB-T9-03 | `OPEN_UNDERSTANDING` | v1.1 or earlier | فتح فهم قنديل | Open QANDEEL Understanding | PROPOSED |
| MOB-T9-04 | `OPEN_REPLY_PREFERENCES` | v1.1 or earlier | فتح تفضيلات التعامل | Open Interaction Preferences | PROPOSED |
| MOB-T9-05 | `OPEN_INTRODUCTIONS` | v1.1 or earlier | فتح التعارف | Open Introductions | PROPOSED |
| MOB-T9-06 | `SHARED_WORLD_INVITE` | v1.1 or earlier | تجهيز عالم مشترك | Prepare a Shared World | PROPOSED |
| MOB-T9-07 | `PUBLIC_DRAFT` | v1.1 or earlier | مراجعة المسودة المقترحة | Review the suggested draft | PROPOSED |
| MOB-T9-08 | `REPLAY` | v1.1 or earlier | فتح إعادة العرض | Open Replay | PROPOSED |
| MOB-T9-09 | `VIDEO_EXPORT` | v1.1 or earlier | فتح إعادة العرض لإنشاء فيديو | Open Replay to create a video | PROPOSED |
| MOB-T9-10 | dismiss | v1.1 or earlier | ليس الآن | Not now | PROPOSED |
| MOB-T9-11 | preferenceSaved | v1.1 or earlier | حُفظ في تفضيلات التعامل: | Saved to Interaction Preferences: | PROPOSED |
| MOB-T9-12 | draftNotice | v1.1 or earlier | اقتراح من قنديل، يمكن تعديله قبل أي خطوة. | A suggestion from QANDEEL; it can be edited before any step. | PROPOSED |
| MOB-T9-13 | inviteSuggestionNote | v1.1 or earlier | اسم وغرض مقترحان من قنديل. لا يُرسلان مع الدعوة؛ يُحفظان هنا، وعند قبول الدعوة يُعرضان لاقتراحهما كإعدادات للعالم يتفق عليها أعضاؤه. | QANDEEL's suggested name and purpose. They aren't sent with the invitation; they're kept here, and once it's accepted they're offered to propose as the World's settings, for its members to agree on. | PROPOSED |
| MOB-T9-14 | suggestedName | v1.1 or earlier | الاسم المقترح | Suggested name | PROPOSED |
| MOB-T9-15 | suggestedPurpose | v1.1 or earlier | الغرض المقترح | Suggested purpose | PROPOSED |
| MOB-T9-16 | `OPEN_CONVERSATION` | v1.1 or earlier | فتح المحادثة | Open the conversation | PROPOSED |
| MOB-T9-17 | `OPEN_TOPIC` | v1.1 or earlier | فتح الموضوع في عالمي | Open the topic in My World | PROPOSED |
| MOB-T9-18 | choosePart | v1.1 or earlier | اختيار الجزء لإعادة العرض | Choose the part to replay | PROPOSED |
| MOB-T9-19 | afterCall | v1.1 or earlier | جاهز بعد المكالمة: | Ready after the call: | PROPOSED |
| MOB-T9-20 | openedBefore | v1.1 or earlier | فُتح من قبل | Opened before | PROPOSED |
| MOB-T9-21 | preparedWaiting | v1.1 or earlier | اقتراح قنديل لعالم مشترك، محفوظ إلى أن تُقبل الدعوة. | QANDEEL's suggestion for a Shared World, kept until the invitation is accepted. | PROPOSED |
| MOB-T9-22 | preparedReady | v1.1 or earlier | لهذا العالم اسم وغرض اقترحهما قنديل، يمكن مراجعتهما ثم اقتراحهما على أعضائه. | QANDEEL suggested a name and purpose for this World; they can be reviewed, then proposed to its members. | PROPOSED |
| MOB-T9-23 | reviewSuggestion | v1.1 or earlier | مراجعة الاقتراح | Review the suggestion | PROPOSED |
| MOB-T9-24 | preferenceProposed | v1.2 | اقتراح لتفضيلات التعامل: | Suggested for Interaction Preferences: | PROPOSED |
| MOB-T9-25 | savePreference | v1.2 | حفظ | Save | PROPOSED |
| MOB-T9-26 | preferenceStale | v1.2 | لم يُحفظ: تغيّرت تفضيلات التعامل بعد هذا الاقتراح. | Not saved: Interaction Preferences changed after this suggestion. | PROPOSED |
| MOB-T9-27 | notPrepared | v1.2 | لم يُجهَّز شيء من هذا الرد. | Nothing was prepared from this reply. | PROPOSED |
| S4-01 (reused) | notAvailable | — | هذا غير متاح الآن. | This isn't available right now. | APPROVED (not re-asked) |
| S4-01 (reused) | failed | — | تعذّر ذلك الآن. | That didn't work right now. | APPROVED (not re-asked) |

Generated counts: v1.1 or earlier 42, PROPOSED 51, closure 2, v1.2 7, PREVIOUSLY APPROVED 2. Excluded: COMPACT (CAP-C01 … CAP-C19; not selected). Mobile PROPOSED rows in code: 27 (`REPLY_ACTION_COPY_GATE.proposed`).

### 18.4 CI on PR #431 head `a4f6a96e` (item 4; read once, nothing rerun, no Auto-fix)

All five workflows completed (read 2026-12-07, 20:17 UTC). Nothing was rerun or cancelled, and Auto-fix is off.
Three kinds of result are kept apart below: an actual failure, a runner cancellation, and NOT TESTED.

| Workflow (run) | Conclusion | What actually happened | Kind | Caused by Task 9? | Disposition |
|---|---|---|---|---|---|
| API CI (47891311872) | **success** | Change-aware plan, `verify-api` (including the integrated-brain hardening v2 with C8, which failed on `cf0ebb4b`) and the validation evidence all passed. VAL-01's "contracts that read the changed paths" job was *skipped* by its plan | PASS | — | C8's fix is confirmed in CI |
| Mobile CI (47891312024) | **success** | Fast mobile contract gate, the iOS Release simulator build (the producer cancelled for capacity on `cf0ebb4b`), the Android Release APK, the Android API 36 boot smoke and the iOS 26.5 boot smoke all passed | PASS | — | §17.7's capacity cancellation did not recur |
| iOS Targeted Gate, live call (47891311986) | **success** | Functional cases: ITG-01, 02, 04 – 09 PASS; **ITG-03 PASS AFTER RECOVERY** (the first attempt's connection was lost before PLAYED_OUT, "4008 SILENCE"; the one recorded repeat played out; an unresolved interruption). The separate UI-touch check, which never decides the job: **UT-1 FAIL** (a tap on the door back to the Conversation did not draw the call entry); UT-2 and UT-3 NOT TESTED (not reached) | PASS with recovery; UT-1 an actual FAIL of a non-deciding check | **No.** The identical ITG-03 recovery and UT-1 FAIL appear on Task 8's `3c972e70` (before Task 9) and on `cf0ebb4b`. UT-1 also failed on `dac04cd2`. The call interruption belongs to Task 9.1's call reliability | Recorded. **Correction to §17.7:** that table showed this gate as "PASS" on `cf0ebb4b` without naming the same ITG-03 recovery and UT-1 FAIL; §17.7 is kept as written and is corrected here |
| iOS Replay gate (47891311974) | **failure** | All three jobs (iPhone 17 ar, iPhone 17 en, iPhone SE / 16e en) were **cancelled**: "The job was not acquired by Runner of type hosted even after multiple attempts" (macOS arm64 capacity). **No step ran** | Runner cancellation; every case NOT TESTED | No: nothing ran | **EX-T9-01**, approved (§18.4.1). The C-SEEK-PLAYING precondition of §17.7 was not read on this head |
| iOS World gate (47891311898) | **failure** | **iPhone 17 en: success, 16 / 16 World-gate cases PASS** (Personal, Shared, Public), and its 15 native XCUITest cases PASS. **iPhone 17 ar: of the 16 World-gate cases, 5 PASS / 0 FAIL / 11 NOT TESTED**; its 15 native XCUITest cases PASS. Its simulator boot also overran the 300 s bound ("INFRASTRUCTURE: ios-simulator-boot exceeded its 300s bound …"; the data migrator was still running), and the gate then used the existing device. The boot overrun is **not** the shown cause: the identical eleven NOT TESTED cases follow the identical opening failure on Task 8's `16596852` without it (EX-T9-02). From S-FAR-TAP on, Maestro could not open the Shared Fixture World (`timed-text` exit 1, then launches exit 124, timed out), so S-FAR-TAP, S-TAP, S-EXPANDED, S-SOURCES, S-CONV-ENTRY, S-LAND, U-TAP, U-LAND, S-EMPTY, U-EMPTY and P-LAND are NOT TESTED. iPhone SE / 16e en: **cancelled**, runner not acquired | ar: NOT TESTED, a recurring test-execution limitation; SE / 16e: runner cancellation; no actual FAIL | Not shown to be. The same code passed every Shared and Public case on iPhone 17 en in this run. On `dac04cd2`, iPhone 17 ar passed in full | **EX-T9-02** and **EX-T9-03**, approved (§18.4.1) |

**In short:**
- No actual failure on this head is caused by Task 9.
- API CI and Mobile CI pass.
- The live-call gate passes its functional cases. It has one recovered interruption, and one failed UI-touch check that
  was already failing before Task 9.
- The Replay gate is entirely NOT TESTED (runner cancellation).
- The World gate is NOT TESTED on two lanes (a recurring test-execution limitation, and a runner cancellation). It passes
  on one.

#### 18.4.1 The approved CI exceptions (the Product Owner's "Final CI Disposition & Closure Preparation", 2026-12-07)

The Product Owner approved three scoped exceptions for the reviewed head `a4f6a96e`. Each preserves the actual outcome; none
records a cancelled or NOT TESTED case as PASS. They do not waive BG-10 or any outstanding behavioural validation
(§18.5, C-1).

| Exception | Run / job | Actual outcome (kept) | Evidence | Disposition | Remaining obligation |
|---|---|---|---|---|---|
| **EX-T9-01** iOS Replay gate | run 47891311974; all three lanes | CANCELLED before any step; every case NOT TESTED | GitHub: "The job was not acquired by Runner of type hosted even after multiple attempts" (macOS arm64 capacity) | Infrastructure / runner-availability exception | The Replay gate's cases on Task 9's code stay unexecuted on this head. A later run on any code that changes the Replay gate's paths must pass, or be dispositioned, on its own |
| **EX-T9-02** iOS World gate, iPhone 17 ar | run 47891311898, job 146883086705 | 5 PASS / 0 FAIL / 11 NOT TESTED of the 16 World-gate cases (S-FAR-TAP, S-TAP, S-EXPANDED, S-SOURCES, S-CONV-ENTRY, S-LAND, U-TAP, U-LAND, S-EMPTY, U-EMPTY, P-LAND); 15 / 15 native PASS | The same eleven NOT TESTED after the same opening failure (`s-worlds` `timed-text` exit 1, "the Shared Fixture Map World did not open") before Task 9: Task 8 head `16596852`, run 47771626572, job 146469296214. Arabic 16 / 16 PASS on Task 8 `ad7bae85` (run 47744724320, job 146383887478) and PASS on Task 9 `dac04cd2`; English 16 / 16 PASS on this head | A recurring test-execution limitation with no demonstrated new Task 9 regression. This does **not** establish that every Arabic interaction passed, nor that an intermittent application defect is impossible | The eleven Arabic cases stay unexecuted on this head. Owned by `QAN-BL-CI-04` (progress note added; no new item) |
| **EX-T9-03** iOS World gate, iPhone SE / 16e en | run 47891311898, job 146883086719 | CANCELLED before verification ("not acquired") | GitHub's capacity annotation | Infrastructure exception | The small-iPhone lane stays unverified on this head. `QAN-BL-CI-04` (its "evidence lost when the job is cancelled" and the SE cell) |

**Final-head equivalence (proposed, for the Product Owner).** The closing change on top of `a4f6a96e` touches 15 files:
- the API capability and reply-intent code and specs;
- `0233` and its verifier;
- the harness `scripts/recovery-01-task-09/`;
- documents.

None of them is in the iOS Replay gate's or the iOS World gate's path filters, and neither gate's workflow or scripts reads
the API, the database or the capability code. Both gates run only the mobile application with their own proof roots and
fixtures, and those are **byte-identical** between `a4f6a96e` and the closing head. The historical causality above therefore
still holds unchanged.

Proposed: EX-T9-01 … 03 carry forward to the closing head on this justification. **This holds only if** the closing head's
own runs of these gates, which the pull request's mobile paths trigger on the push, show:
- no actual FAIL;
- no NOT TESTED beyond the same lanes and the same signatures.

A new failure or regression is not waived. It is reported. The iOS Targeted Gate, which *does* run on `0233`, gives fresh
evidence on the closing head (§18.4.2).

#### 18.4.2 CI on the closing head

A commit cannot carry its own CI. The closing head's runs are read once after the single push, with no rerun and
no Auto-fix, and reported in the pull request body and the final closure report:
- the iOS Targeted Gate runs on `0233` (the `database/migrations/**` path);
- the World and Replay gates run because the pull request's whole diff touches `apps/mobile/**`.

The exceptions carry forward only as §18.4.1 conditions.

### 18.5 BG-10: the smallest dedicated iOS procedure, `ITG-T9` (item 5; prepared, NOT RUN)

**Why it is not already covered.** The iOS Targeted Gate's proof server
(`apps/api/scripts/s8b-06-cp3-device-proof-server.ts`) builds `LiveCallReplyService` without its optional
`ReplyIntentsService`. So on iOS a call reply's markers are removed, but nothing is recorded or shown. Its synthetic reply
carries no marker, and the proof world (`s806cp3-proof-world.ts`) serves no reply-intents path. The gate's PASS therefore
proves the call path over 0233, not Task 9's reply line.

**The procedure: one case in the existing gate, nothing else.**
- *Harness changes only; no product code, no product-only hook.*
  1. The proof server passes the real `ReplyIntentsService` (over its own fresh database, 0233 included) to
     `LiveCallReplyService`, and serves the reply-intents read and the open / preference confirm routes for its one
     proof user.
  2. A proof control beside the existing `/proof/reply-failure`, `POST /proof/reply-marker`, makes the next synthetic
     reply end with `[[act:REPLAY | part: choose]]` and one `[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: …]]`. The cited
     words are those of the scripted recognizer's next line, so the real writer grounds them.
  3. The proof world forwards those paths.
- *One Maestro flow*, `apps/mobile/.maestro/itg-t9-reply-line.yaml`, run after ITG-03 by `run-live-call-gate.sh` as case
  `ITG-T9` (PASS / FAIL / NOT TESTED in `results.tsv`):
  1. during the call, once the reply has played out: the quiet line `qandeel-reply-action-in-call-*`;
  2. after End: the reply line `qandeel-reply-action-*` showing «اختيار الجزء لإعادة العرض», and the proposed preference
     with «حفظ»;
  3. a tap on «حفظ»: «حُفظ في تفضيلات التعامل:» appears only after the server's answer, and the database row says SAVED;
  4. a screenshot at each step.
- *Where and how much:* iPhone 17, iOS 26.5, Arabic, one size. One macOS run of the existing workflow (≈ 40 min,
  `timeout-minutes: 90`). No credential, no provider, nothing paid. Any flake is recorded, never retried.

**In scope:** iOS rendering and behaviour of:
- the in-call quiet line;
- the post-call reply line;
- the choose-part entry;
- the preference confirmation;

all against the real 0233 writer.

**Out of scope:**
- the Replay player and the chooser's own screens: the iOS Replay gate covers them;
- Shared World continuity on iOS;
- English and other sizes: Task 9 adds no layout or navigation beyond one line;
- a written-turn reply line: the proof build has no written-turn server; the RN component tests and the Android device
  proofs cover it.

**Cost of doing it:**
- the harness change is about one proof-server block, one control route, three proof-world paths, one flow and one case
  block;
- it touches paths that trigger the gate, so it needs one push and one gate run;
- if the flow needs adjusting, each iteration is another macOS run. This is why it is offered for decision, not started.

**The alternative:** a documented PO exception for BG-10 on Task 9. The evidence:
- the RN component tests of the reply line;
- the iOS Targeted Gate PASS over 0233 (§18.4);
- the iOS Replay gate's prepared-Replay entry cases.

**Decision C-2** (§18.9).

### 18.6 T91-X1 hand-off preserved; call bounds unchanged (item 6)

- The T91-X1 evidence hand-off to Task 9.1 is kept as delivered:
  `E:/QANDEEL_REPORTS/TASK-09-VALIDATION/t91-x1-handoff/` (`T91-X1-HANDOFF.md`, `t91-x1-attempts.json`).
- Task 9 changes neither the first-token deadline nor the provider retry policy:
  - `CALL_CONTEXT_POLICY.latencyBudgetMs` is still 5,000 on this branch;
  - Task 9's only lines in the model routers carry the reply's `intents` in the COMPLETE result;
  - those bounds are Task 9.1's (§17.9).
- `E:\t91call` was not touched.

### 18.7 Local verification of the closure changes (free; run once on the final tree)

- **API:**
  - `tsc --noEmit` is clean;
  - capabilities and reply-intents jest: 6 suites, 60 / 60. This includes the new CAP-06 pin and the `said` accept and
    reject cases.
- **Database:** `verify-migration-0233.mjs` 20 / 20 on a fresh database; N4 and N5 negative controls fail without the
  correction, then are restored.
- **Contracts:** the full suite (`node --test tests/*.test.mjs database/tests/*.test.mjs`) passed **3,332 / 3,332** on the final tree, which was left untouched during the run. An earlier run of the same suite had 1 failure (forward-safety: "the untouched mirror must reproduce the repository exactly"), during which this record was being edited while the mirror was copied. That failure is kept here, and the quiescent re-run passed in full.
- **Governance:** `npm run test:task-closure-governance-contract` **25 / 25**.
- **Harness:** a simulated smoke of the three closure cases (no provider; fixture text) ran end to end. Its verdicts judge
  fixture text and are not evidence.
- **Mobile:** unchanged by the closure. The writer removes `said` before storing, so the mobile line never sees it.

### 18.8 Limitations after the closure preparation (binds over §17.11 where it says so)

| # | Limitation | Disposition now | Owner | Blocks closure |
|---|---|---|---|---|
| L-1 | No iOS run of Task 9's reply line (BG-10) | `ITG-T9` prepared, NOT RUN (§18.5) | PO decision C-2 | **Yes**, until decided |
| L-2 | Copy Gate | 51 PROPOSED rows (§18.3) | Product Owner | **Yes** |
| L-5 | An ambiguous part guessed as a range | **Fixed in the writer** (§18.1): an ungrounded range or topic is the person's choice. Real-model behaviour with `said` NOT TESTED (the cap) | PO decision C-1 | No, unless the PO decides otherwise |
| L-6 | "Forgotten" claims | **Fixed**; no §17.2 requirement left unproven (§18.2) | — | No |
| L-12 | CI lanes on #431 | §18.4: API and Mobile CI PASS; live-call gate functional PASS (ITG-03 recovered; UT-1 FAIL, already failing before Task 9); World gate en 16 / 16 PASS. **EX-T9-01 … 03 approved** for `a4f6a96e`; carrying them forward to the closing head is proposed on §18.4.1's equivalence, conditional on its own runs (§18.4.2) | PO (carry-forward) | No, unless the closing head shows a new failure |
| L-14 (new) | A legitimate recent request whose reply omits `said` opens the choice instead of the range | Safe (never an invented range); measured only offline on pre-closure outputs | PO decision C-1 | No |

L-3, L-4, L-7, L-8, L-9, L-10 and L-13 are unchanged from §17.11.

### 18.9 Hand-off: the remaining closure decisions

- **C-1 (the R3a real-model check).** Choose one:
  - *(a)* Accept on the structural proof (§18.1).
  - *(b)* Authorize a cumulative cap of USD 0.12 (+0.02) for the one targeted 20-stream run. The guard needs ≈ 0.0154
    headroom per attempt; the expected actual cost is ≈ USD 0.004 – 0.005. The ledger is not reset.
  - *(c)* Let a recent range rest on the count bound alone, without `said`. This is weaker: "this part" → "4 exchanges"
    could again stand whenever four exchanges exist.
- **C-2 (BG-10).** Run `ITG-T9` (§18.5), or a documented exception.
- **C-3 (the Copy Gate).** The 51 PROPOSED rows of §18.3.
- **C-4 (CI).** EX-T9-01 … 03 are approved for `a4f6a96e`. Still to decide: carrying them forward to the closing head on §18.4.1's equivalence, read against §18.4.2.
- **The merge, only on explicit approval.** Not merged, not deployed.

Task 9.1 continues independently. Task 10, INTEL-SEMANTIC-REVIEW-01 and the AI cost audit are not started by this task.

## 19. Post-merge reconciliation (recorded by Task 9.1 under the Product Owner's Addendum v1.3-A, 2026-12-08)

This section is documentation only. It records what happened after §18, as the Product Owner's Addendum v1.3-A §6 directs,
in Task 9.1's consolidated integration change. It rewrites no earlier result.

### 19.1 The merge

Task 9 was **merged via PR #431 as `c5e4dd8ab34ee63aa753cf3eb1e77fbaa8af05da`** (tree `bf6150292c69164ac30cf4c3ade495c2ec8f1fd7`,
identical to the reviewed closing head `78e7be55`). Not deployed. Task 9's paid ledger is final at **USD 0.094331 of 0.10**
(439 attempts); nothing more is spent under it.

### 19.2 ITG-09 on `78e7be55` (EX-T9-05)

- **Kept:** iOS Targeted Gate run 47917666161: ITG-09 **FAIL**; ITG-05 and ITG-06 **NOT TESTED** (not reached); ITG-01 – 04,
  07 and 08 PASS.
- **Demonstrated cause:** a validation-checker false negative.
  - The USER half's settlement expired the last mark at seq 6. The lane SENT a STATE with 0 entries on the live epoch 4,
    and the phone applied it 6 ms later.
  - Seq 7 – 9 opened and closed while ITG-08 withheld their frames.
  - The cleanup check accepted a removal only as the database's LATEST event (seq 10).
  - Reproduced offline: the failing artifact is NOT MET, the passing `a4f6a96e` artifact MET.
- **No application defect is shown**, and Task 9 touched no voice, attention, mobile call or proof-server file between
  `f86d817d` and `78e7be55`.
- **Owner of the correction:** `QAN-BL-CI-11`, assigned by the Product Owner to Task 9.1 (corrected locally there, Task
  9.1 record §19.6).
- **Not resolved by it:** the `4005 OVERLOADED` loss of epoch 5 that delayed the restore (`QAN-BL-VOICE-16`, Task 9.1
  record §19.7).

### 19.3 The English World lane on `78e7be55` (EX-T9-04)

- **Kept:** iOS World gate, iPhone 17 English, run 47917666129: 7 PASS / 1 FAIL (S-TAP) / 8 NOT TESTED; 15 / 15 native
  PASS.
- **Disposition:** the recurring `QAN-BL-CI-04` signatures (S-TAP; "the Personal Analysis did not open"). The lane was
  16 / 16 on `a4f6a96e` with byte-identical gate inputs, and Arabic and SE / 16e were 16 / 16 on this head. It is a
  test-execution limitation with no demonstrated Task 9 regression. It does not establish that every English interaction
  passed.
- **EX-T9-01** carries forward (the Replay gate's lanes cancelled; no step ran).

### 19.4 The remaining obligations, and their owner

| Obligation | Status |
| --- | --- |
| C-1: the real-model Replay `said` check (§18.1) | Owned by Task 9.1; prepared as 22 streams within its authorized ledger; real model NOT RUN (Task 9.1 record §19.8). L-5 and L-14 stay as §18.8 records them. *Discharged by Task 9.1's closing change (2026-12-08):* run on the real model (Task 9.1 record §21.3); its finding, two refused field shapes, is admitted as `QAN-BL-AI-10` |
| C-2 / BG-10: `ITG-T9` (§18.5) | Owned by Task 9.1's combined iOS verification; prepared, NOT RUN (Task 9.1 record §19.9). *Discharged by Task 9.1's closing change (2026-12-08):* `ITG-T9` added to the iOS Targeted Gate (Task 9.1 record §21.4). It ran on `d5bd6c87` and FAILED on the harness (an Arabic-only flow on an English simulator; a dropped synthetic touch); discharged by the documented exception EX-T91-01, not by a pass (Task 9.1 record §21.10; `QAN-BL-CI-12`) |
| C-3: the 51 Copy Gate rows (§18.3) | Accepted by the Product Owner (Addendum v1.3-A); preserved as worded |
| C-4: CI exceptions | EX-T9-01 carried forward; EX-T9-04 and EX-T9-05 as above |

`QAN-BL-INTEL-07` (INTEL-SEMANTIC-REVIEW-01) remains an independent critical production-release blocker. The AI cost and
compute audit remains before customer cost calculations and pricing. Task 10 is not started.
