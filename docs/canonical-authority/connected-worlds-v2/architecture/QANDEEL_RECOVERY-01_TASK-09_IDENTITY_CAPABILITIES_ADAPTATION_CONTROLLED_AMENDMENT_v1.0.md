# QANDEEL RECOVERY-01 Task 9 — Identity, Capability Awareness & Personal Adaptation: Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (RECOVERY-01 Task 9 Implementation Directive v1.0,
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

The budgets `MAX_CORE_ITEMS` 10, `MAX_CURRENT_ITEMS` 6 and `PERSONAL_KNOWLEDGE_SOURCE_LIMIT` 120 are **kept**, with the
measured evidence in the record §5. One correction: a recalled Memory outside the bounded knowledge read has its standing
read on its own (the `0229` reader), so an ended fact is served HISTORICAL and a Memory whose standing cannot be read is not
served (G2). Forgotten Memories stay unreadable.

## 5. Unchanged

- Providers, models and routes; Shared, Public and Matching model inputs (`QAN-BL-IP-01` is not reopened); the IP-IMP-01
  precedence (current request > durable preference > inferred; Safety always first); Task 8's TM-04, the `en-us-cruz`
  voice and the speech channel; Memory's correction and forgetting paths; every launch gate.
- `QAN-BL-INTEL-07` (`INTEL-SEMANTIC-REVIEW-01`) stays an independent CRITICAL production-release blocker.
