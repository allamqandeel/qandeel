# ANDEEL — Connected Worlds v2
## Shared Replay: One Informed Consent, and No Replay of an Introduction — Controlled Product & Architecture Amendment v1.0

**Status:** `APPROVED BY THE PRODUCT OWNER (2027-01-01) — BINDING PRODUCT & ARCHITECTURE AMENDMENT — NOT IMPLEMENTED`.
It binds every later contract and design from its date. Nothing of it is built by this document.
**Authority:** the Product Owner's [decision of 2027-01-01](../../../final-roadmap/ANDEEL_R3_WP5_WP6_ACCEPTANCE_REPLAY_CONSENT_AND_INTRODUCTION_PO_DECISION_2027-01-01.md) §4–§6.
**Built by:** R8a (Shared Replay), R8b (publishing and selected parts), R8c (the Introduction exclusion, kept and proved), R5 (the words of the consent), R11 (its design).
**Not touched:** a Replay of one's own Personal conversation, where the creator alone decides (`REPLAY-DIST-01`, `REPLAY-RECOVERY-01`).

---

# 1. Shared World: one Replay, one informed consent

**SR-1 — Consent comes before the Replay.** A member asks for a Replay of a whole Shared conversation or of chosen parts. It becomes available to them, in any form, only when **every other person whose protected material it includes** has agreed. Refusal and silence are not consent.

**SR-2 — One request, every declared use.** The request names who asks and the exact conversation or parts. One yes covers: watching and listening, keeping it in the app, making and downloading the video, sharing outside ANDEEL, and publishing in the Public World. A use not yet open is named as such, and needs no second request when it opens.

**SR-3 — No repeated consent.** No person is asked again at a later use inside that scope. The server still checks at every act that each consent exists, matches and was not withdrawn. That check is never shown as a new request.

**SR-4 — Who is asked.** Each other person with speech, voice or other protected material in it, or whom ANDEEL's included analysis is about (`QAN-BL-PRIV-06`). Membership alone asks nobody. Where only the asker's own material is included, nobody else is asked.

**SR-5 — Scope.** The consent belongs to that Replay and the material shown in the request. It opens no other conversation, past or future. Added material, or a change beyond it, needs consent for the new scope. Nothing private and nothing from another conversation enters without its own permission.

**SR-6 — Withdrawal.** A person may refuse, or withdraw before distribution. The request says plainly that a downloaded or shared copy may leave ANDEEL's control and cannot be recalled.

**SR-7 — What the consent does not replace.** The maker's own preview and confirmation before publishing; the Public World's safety and publishing rules; the law; ownership; the rules of deletion.

**SR-8 — No way around it.** Not through asking ANDEEL, a server route, a recording or a file.

# 2. Introduction: no Replay

**IR-1.** While two people are in an Introduction there is no Replay in any form: not made, not private, no parts chosen for it, no video, download, sharing or publishing. This holds whatever its outcome. No Replay control is shown.

**IR-2.** What arose during the Introduction **is never a source of a Replay**, also after both accept and a standard Shared World begins. Moving on, or a later consent, opens nothing backwards.

**IR-3.** From that moment the new World follows §1 for its new material.

**IR-4.** This is a permanent product rule, not a missing function. `GATE-35` as approved in Stage 6 excluded this material "until Stage 7 defines and approves its contract"; that condition is withdrawn. The protection built in `S6-02` (`0155`, pull request 340) stays as it is and is not rebuilt.

**IR-5.** People keep their approved rights to read, copy and delete their own data. Only Replay is closed.

# 3. A share copy of chosen parts

**SC-1.** A reply of ANDEEL inside a chosen part that may tell of a left-out part, or of another conversation, and is not proved safe, is left out whole, in sound and in text. The private conversation and the private Replay keep it.

**SC-2.** The protection covers sound, text, topic names, conclusions, evidence and sources, relations, COSMOS, the timeline, camera motion, the video and exported metadata together. A relation appears only when both its ends and its sources are safe.

**SC-3.** If the finished copy cannot be proved safe, it is refused. A preview is not a proof.

**SC-4.** Until then, sharing or making a video of parts is closed **temporarily**. It is owed before launch (`QAN-BL-REPLAY-SEL-02`, R8b) and is never moved after it.

# 4. What this amends

The frozen files keep their text. Where they say otherwise, this document binds.

| Earlier text | What it said | Now |
|---|---|---|
| Shared World Product Definition §21, «الإنشاء داخل العالم» | any current member makes a Replay, clip or export internally from what they may see | **Replaced** by SR-1, SR-4 |
| The same §21, «إخراج Replay خارج العالم», and §22 | consent of each owner before it leaves the World; one's own material needs only oneself | **Moved earlier:** the same people, asked once, before it is made. One's own material: unchanged (SR-4) |
| The same §23, «فصل التسجيل عن إنشاء Replay عن توزيعه خارجيًا» | recording, making and distributing are separate | **Narrowed:** separate acts and checks, one consent |
| CW2-01 §32 | internal creation from viewable Shared material, consent only for distribution | **Replaced** for Shared material by SR-1 – SR-3 |
| CW2-02 §13, §36 | `REPLAY_CREATE` and `REPLAY_DISTRIBUTE` are separate authorities | **Narrowed:** the server may keep both names; one consent grants both |
| CW2-02 §37, §38, §55 | approval binds an exact version; a changed one needs new approvals | **Kept for new material** (SR-5). A new technical version of the same material asks nobody again |
| CW2-05 §22 | a member may create internally what they may see | **Replaced** by SR-1 |
| CW2-05 §23, E21 | the required people follow from the exact material | **Kept**, and applied before creation |
| CW2-05 §24 | approval bound to a package and its destination class | **Narrowed:** the consent names the Replay's material and every declared use |
| CW2-05 §25, E20 | every distribution revalidates; finalizing reserves nothing | **Kept** as the server's check (SR-3) |
| CW2-05 §26, E23, E18 | authority for one use does not imply another | **Replaced for the consent of the others** by SR-2. The acts stay distinct for the maker |
| CW2-08 §19, H15 | safety and entitlement never replace consent | **Kept** (SR-7) |
| CW2-03 §19, §21 | history and Replays from before a person joined | **Kept.** Reading history is not a Replay consent |
| [Replay runtime](../../../replay-runtime-v1.md) §8 and its approver sets (`0104`–`0107`) | creation needs no approval; approvals per package and destination | **To be changed forward by R8a.** No product path makes a Shared Replay today, so nothing running is wrong |
| `GATE-35` ([Stage 6 WP0](../../../e2e/QANDEEL_S6_WP0_MATCHING_INTRODUCTIONS_REPO_TRUTH_GAP_CENSUS_v1.md)) | excluded until Stage 7 approves a contract | **Permanent** (IR-4) |
| The R11 handoff of 2027-01-01 | Replay in an Introduction after a separate consent | **Withdrawn** (IR-1) |

# 5. Left to the R8a contract

These were not decided. R8a brings them to the Product Owner and assumes no answer:

1. What a withdrawal does to a Replay already kept in the app but not yet distributed, and to one published in the Public World.
2. Whether the others may also watch the finished Replay, or only the person who asked.
3. A person whose material is included but who left the World or deleted their account.
4. How long an unanswered request stays open.
5. Whether leaving messages out after the consent needs a new one: it adds nothing, but it may change how a person appears.
