# QANDEEL RECOVERY-01 Task 11 — QANDEEL iOS REAL EXPERIENCE: Implementation Record v1

**Status (2026-12-12):** `FINAL INTEGRATED BUILD IN PREPARATION FOR ONE PRODUCT OWNER ACCEPTANCE TEST — NOT ACCEPTED, NOT
MERGED, NOT CLOSED — BRANCH recovery/task-11-ios-real-experience (NOT PUSHED AT THIS WRITING) — CONSENT V4 K-03 AND C-45 v2
CARRY THE PRODUCT OWNER'S APPROVED WORDING (FINAL DIRECTIVE §4, 2026-12-12)`.

**Final directive (Product Owner, 2026-12-12):** Default + AEC3 approved, the microphone alone processed; acceptance of
the voice's quality rests on the Product Owner's own experience, not on the build. Interruption on this iPhone: no further
rounds; the best stable implementation is kept; recorded as open for other iPhone models before a production release.
Option A approved formally. The consent wording approved verbatim. Gemini 429 corrections approved. One natural
acceptance test, then the final report; no merge or closure before acceptance and the GitHub CI review. Production
release NOT authorized.

Task 11 is the Product Owner's real experience of QANDEEL on his iPhone 11 Pro Max (iOS 27.2.1), with the approved
providers (Luna `gpt-6-luna`, `text-embedding-3-small`, Speechmatics, Gemini TTS `en-us-cruz`, Focus Resolution at `low`
as the evaluation configuration). It closes only on the Product Owner's final acceptance; nothing here authorizes a
merge, a closure or a deployment. Evidence, the experience database and the reports are kept outside the public
repository (`E:/QANDEEL_REPORTS/TASK-11-IOS-REAL-EXPERIENCE/`); no personal conversation content is reproduced here.

## 1. Route and environment

- Route B (Product Owner, 2026-12-10): a free Apple ID, Windows only. The app is built UNSIGNED on a GitHub macOS runner
  from a build-only branch that never merges, then paired and signed on the owner's PC (iloader) and installed over USB.
  The CI artifact carries no identity, token or address (the repository is public); the pairing file is added on the PC.
- The local stack is reached over the home network through a TLS front on the PC's LAN address with a name-constrained
  local root certificate. **To remove at the end of the task:** the temporary firewall rule, the temporary identity
  token, the root certificate on the iPhone.

## 2. Course of the task (summary)

| Date | Event |
|---|---|
| 2026-12-10 | First real iOS call: CallKit refused the outgoing call without `voip`; added by a controlled amendment ([CallKit `voip` amendment](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_TASK_11_IOS_CALLKIT_VOIP_CONTROLLED_AMENDMENT_v1.0.md)) |
| 2026-12-11 | Corrective Round 01 and Directive 2: composer while waiting, voice-note reply, reply selection, iOS export stall, conversation follow-to-newest |
| 2026-12-11 … 12 | Interruption on the iPhone's loudspeaker: Apple's voice-processing path made Cruz's voice muffled and quiet in calls; the loudspeaker tuning (`fddfedd2`) was withdrawn (`10a02a1d`); an evaluation build compared session modes and a WebRTC AEC3 canceller on the microphone |
| 2026-12-12 | Product Owner: stop further interruption experiments on this device; restore Cruz's original quality; keep the best stable interruption only if it does not degrade the voice; record interruption as an open item for other iPhones (not a general iOS claim); finish Gemini 429 and call continuity; permanent voice messages on Android and iOS; one integrated final build for one acceptance test |

## 3. What is implemented on the product branch

1. **iOS call audio (Product Owner, 2026-12-12).** A device build that carries WebRTC AEC3 runs the call's session in
   `default` mode with no voice-processing unit, so Cruz plays at his own level, clarity and depth, as the voice
   messages play him; AEC3 removes the echo from the MICROPHONE alone (+10 dB make-up on the cleaned microphone), and
   the output is handed to the system unchanged: no gain, no limiter, no compression. The barge-in detector's echo
   guard is −60 dB while the canceller runs. Without the library (the simulator, the host, every CI gate) the
   voice-chat path is unchanged. Source: `webrtc-audio-processing` v1.3 pinned by commit, built on the runner, no binary
   committed (`apps/mobile/modules/qandeel-voice-call/ios/aec3/README.md`). Android is unchanged. No connect tone.
   - Measured on the Product Owner's iPhone (evaluation build): Cruz in a call at −37.7 dBFS against −36.3 dBFS through
     the voice-message path, the same spectral balance; one false barge-in about 280 ms into the first reply after the
     canceller starts (Protocol v4 resumes a false barge-in).
2. **Permanent voice messages** (option A, Android and iOS; [amendment](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_TASK_11_PERMANENT_VOICE_MESSAGES_CONTROLLED_AMENDMENT_v1.0.md)):
   migration 0234, the reply archive worker (`apps/api/src/voice-media/live-reply-archive.ts`), the archived reply
   served first by the reply stream, the conversation's `voiceReply` view, the restored reply bars with no autoplay on
   both platforms, consent `VOICE_RECORDING_V4`, C-45 v2. The retired on-phone reply memory is deleted at start.
3. **Gemini 429 in calls** (`c4dc8f73` and this change): a segment refused by the instance's own pace waits inside its
   budget; bounded retries with no pile-up and no doubled cost; a reply's failure line is chosen by its EARLIEST failed
   segment (a capacity refusal says the temporary line CALL-R-03, never the connection line). Google's exact reason for
   the HTTP 429 remains unconfirmed.
4. Earlier Task 11 corrections (`50d16729` … `dfd6d73f`): `voip`; composer usable while a reply is pending; audible
   voice-note reply on iOS (ranged delivery); iOS export that no longer stalls when the video outlasts the audio;
   conversation opening at and following the newest turn; the reply shown as its audio bar.

## 4. Verification (this change)

- Database: `verify-migration-0234.mjs` 12 of 12 on a fresh cluster (B1 … B8, C0 … C2 and the negative control N1);
  the re-anchored verifiers 0183, 0185 … 0188, 0194 … 0196, 0207 and 0233 pass. Environment-only on this PC (they run in
  CI): 0133 needs `psql`, 0216 needs pgvector.
- API: type-check clean; Jest voice, voice-media, conversation, replay-media 94 suites (the new archive spec included).
- Mobile: type-check clean; Jest voice-note, conversation, runtime-entry, call, voice-call 40 suites / 577 tests.
- Root contracts: the full run on the pre-fix tree showed 17 failures, all from this change's re-anchoring
  (S8B-02 boundary: the archive moved into the media lifecycle; S8B-07 store pin; W1A-01's "no voice" scan of the
  conversation layer: `voiceOnly` renamed `controlOnly`; the S8B-03/04/05 pins; the forward-safety mirror copies of
  them); every affected file passes after the fixes. A new S8B-06 test pins the iOS AEC3 path.
- iOS: the Swift is compiled by the device build and by the existing simulator gates (which build the voice-chat path).

## 5. Open items (to be admitted to the backlog in the closing change, BG-08)

1. **Interruption on other iPhone models** — on this iPhone 11 Pro Max a person's voice over QANDEEL's loudspeaker is
   not reliably detected; other voice assistants behave the same on this device. To verify on other iPhones; it is not
   claimed as a property of iOS.
2. **Third-party notices** — a distributed iOS build must carry the BSD-3-Clause (webrtc-audio-processing) and
   Apache-2.0 (abseil-cpp) notices.
3. **Reply archive storage** — uncompressed WAV, 48 KB/s, kept without a time limit (cost audit).
4. `QAN-BL-VOICE-17` (owned by Task 11): disposition at closure, after the acceptance test.

## 6. Cost

Phase B cap USD 2.00 (Product Owner, 2026-12-10); spent before the final acceptance test ≈ USD 1.4–1.6 (list prices;
the exact tally is recorded at closure).
