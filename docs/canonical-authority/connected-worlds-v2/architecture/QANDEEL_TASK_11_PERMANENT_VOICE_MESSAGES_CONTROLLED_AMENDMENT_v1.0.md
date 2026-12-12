# QANDEEL — RECOVERY-01 Task 11 (iOS Real Experience)
## Permanent Voice Messages — Controlled Amendment v1.0

**Status:** `PO-AUTHORIZED 2026-12-12 (option A, Android and iOS); implemented on branch recovery/task-11-ios-real-experience;
not merged. APPROVED FORMALLY by the Product Owner's final directive (2026-12-12, §3), with the consent wording approved
verbatim (§4): VOICE_RECORDING_V4's K-03 and the Settings line C-45 v2 are that text (the English is its translation);
K-08's retention sentence follows it.`

The approved wording (Arabic, verbatim): «تُحفظ رسائلك الصوتية وردود قنديل الصوتية ضمن سجل المحادثة، وتظل متاحة
للاستماع إليها ما دامت الرسائل موجودة. تُحفظ تسجيلات المكالمات الصوتية لمدة 30 يومًا من تاريخ بدء المكالمة، ثم تُحذف
تلقائيًا. يمكنك حذف رسائلك وبياناتك وفق خيارات الحذف والخصوصية المتاحة في التطبيق.»
It binds only when the Task 11 pull request merges on the Product Owner's explicit authorization. Until then the
provisions it amends stay in force as written.
**Scope:** how long a Personal Voice Note and the audio of QANDEEL's spoken reply to it are kept, how that reply is
replayed, and the consent and Settings text that describe it. Calls, Listen, the live call, the Fast Voice Path's
production and every capability gate are unchanged.
**Authority:** the Product Owner's decision in Task 11 (2026-12-12), verbatim in substance: cancel the 15-minute and
the 30-day automatic deletion of voice messages; a persistent play bar, as in a messaging application; historical
playback; no autoplay; update the contracts, the consent and the privacy text; on Android and iOS.
**Implementation:** migration `0234_recovery_01_task_11_permanent_voice_messages_v1.sql` (its header lists every change
and what does not change), the API's `voice-media/live-reply-archive.ts`, the conversation's `voiceReply` view, and the
phone's restored reply bars. Record: [Task 11 implementation record](../../../e2e/QANDEEL_RECOVERY_01_TASK_11_IOS_REAL_EXPERIENCE_IMPLEMENTATION_RECORD_v1.md) §3.

---

## 1. What is amended

| Provision | Before | After this amendment |
|---|---|---|
| Voice note retention (S8B-03 contract, 0183 / 0186) | 30 days from acceptance, then deleted automatically | a note accepted under `VOICE_RECORDING_V4` has no automatic expiry (`retention_expires_at = 'infinity'`); it is deleted when its owner deletes it or the account is erased |
| A note accepted before V4 | 30 days | unchanged: 30 days, as its owner agreed. Nothing already stored is extended without that person's agreement |
| QANDEEL's spoken reply to a voice note (S8B-04 Fast Voice Path, FVP-8, 0188) | PCM in PostgreSQL, playable 15 minutes, then deleted | for a permanent note: archived once as one WAV object (`voice-reply/<uuid>`) in the private object store, playable for as long as its note is readable, erased with it. A reply that cannot be archived inside its 15-minute window ends as before |
| The reply's player | a bar while the reply is live (Android); none after a restart | a persistent bar on Android and iOS, restored from the conversation's history after a restart or on another device; it never plays by itself |
| Consent | `VOICE_RECORDING_V3` current | `VOICE_RECORDING_V4` current: V3 with exactly K-03 and K-08 replaced. A person who agreed to V3 is asked again before the next voice message |
| Settings line C-45 | the 30-day deletion of notes and calls | C-45 v2: voice messages stay in the conversation and are not deleted automatically; a call is kept 30 days from its start |
| Call recordings | 30 days | unchanged: 30 days |

## 2. Privacy properties that hold (binding)

1. The reply audio is readable only by its owner, only while its voice note is readable; the storage key never leaves
   the API. Deleting the note stops the reply's playback at once and queues its object for erasure.
2. The governed account erasure erases every archived reply object and tracks it until the store confirms (media
   pending), as for every other voice object; the store's reconciliation knows the new prefix.
3. Nothing of a voice note or its reply is logged: the archive worker records content-free outcomes only.
4. A note accepted under an older consent keeps the retention that consent described.

## 3. Cost note (for the AI cost and compute efficiency audit)

An archived reply is uncompressed 24 kHz mono 16-bit PCM: 48 KB per second (≈ 2.9 MB per minute), kept without a time
limit. A compressed format is a possible later optimization; it is not part of this amendment.

## 4. What this amendment does not change

The live call and its recordings; Listen (0187); the Fast Voice Path's production, its segments, its paid-call ledger and
its 15-minute window for a reply that is not archived; the personal export (a permanent note's `availableUntil` is
exported as `infinity`, its true value); every capability gate; Android's and iOS's native call engines.
