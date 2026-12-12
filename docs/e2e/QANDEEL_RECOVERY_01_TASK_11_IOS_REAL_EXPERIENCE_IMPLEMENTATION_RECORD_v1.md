# QANDEEL RECOVERY-01 Task 11 — QANDEEL iOS REAL EXPERIENCE: Implementation Record v1

**Status (2026-12-12):** `ACCEPTANCE TEST 1 NOT PASSED — ACCEPTANCE CORRECTION (MICROPHONE LEVEL, EVIDENCE-BASED START OF A
REPLY) IMPLEMENTED AND PROVEN OFFLINE ON THE THREE ACCEPTANCE CALLS — NOT ACCEPTED, NOT MERGED, NOT CLOSED — BRANCH
recovery/task-11-ios-real-experience (NOT PUSHED AT THIS WRITING) — CONSENT V4 K-03 AND C-45 v2 CARRY THE PRODUCT OWNER'S
APPROVED WORDING (FINAL DIRECTIVE §4, 2026-12-12)`.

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
| 2026-12-12 (evening) | Acceptance test 1 NOT passed: two calls with no reply heard, a third (2 min 12 s) where QANDEEL fell silent and the call ended. Proven cause: the first build's fixed +10 dB microphone make-up (clipping; the room lifted to the server's speech threshold) and the server holding a reply's start on sound alone. The Product Owner approved a limited correction (ten conditions); §3 item 5 |
| 2026-12-12 | Product Owner: stop further interruption experiments on this device; restore Cruz's original quality; keep the best stable interruption only if it does not degrade the voice; record interruption as an open item for other iPhones (not a general iOS claim); finish Gemini 429 and call continuity; permanent voice messages on Android and iOS; one integrated final build for one acceptance test |

## 3. What is implemented on the product branch

1. **iOS call audio (Product Owner, 2026-12-12).** A device build that carries WebRTC AEC3 runs the call's session in
   `default` mode with no voice-processing unit, so Cruz plays at his own level, clarity and depth, as the voice
   messages play him; AEC3 removes the echo from the MICROPHONE alone (its level then set by `MicrophoneLevel`, item 5), and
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
5. **Acceptance correction (Product Owner, 2026-12-12, after acceptance test 1).** Evidence outside the repository
   (`TASK-11-IOS-REAL-EXPERIENCE/evidence/final/`: findings, the offline proof's output, the barge-in proof).
   - *Microphone:* the fixed +10 dB is replaced by `MicrophoneLevel.swift`: up to +10 dB for a soft voice, none for a raised
     one (the level followed falls 6 dB a second), and a peak ceiling of −3 dBFS. The acceptance uplink clipped 2251, 4327 and
     4884 samples; the corrected level of the same audio clips none. QANDEEL's voice is untouched.
   - *The start of a reply:* the server held a ready reply while its endpointer heard any sound, so noise held replies until the
     person's next turn closed them. A reply's start is now held only on evidence (`WITHHOLD_EVIDENCE`): a turn of theirs
     waiting for its commit; recognizer words during the sound, fresh within 2.5 s; or, before any words, a young (≤ 2.5 s, the
     recognizer's measured first-words p95 of 2417 ms) and dense (≥ half its frames at the speech threshold) sound. A start held
     for sound the evidence no longer supports is released at once. No delay is added when the person is silent.
   - *Offline proof on the three calls* (the server's own endpointer and rule; recognizer timing simulated at the measured p50
     and p95): the OLD rule on the recorded audio reproduces exactly which replies were heard on the phone (the model's check).
     The correction lets call 1's first reply, call 2's last and call 3's replies 7 and 8 start; the replies still held are the
     ones where the person was really speaking again (0.1 – 1.5 s after the commit). The phone's barge-in detector, mirrored over
     call 3, declares the same onsets with the corrected microphone: the real interruption (67.58 s) is kept. On the phone,
     call 3's only barge-in inside a reply was that real one; the other replies played out.
   - The offline proof is NOT proof of a real call: the correction is proven only by the Product Owner's acceptance test.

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
- Acceptance correction: API Jest 409 suites / 9051 tests, of which one failed before this change's telemetry fix (the
  archive's `stream|archived` signal was missing from the VOICE_LIVE_REPLY allow-list, so it was dropped; added to the
  relation and to its independent quote in the spec, both pass). Call-turn: three new tests (sound without words never holds a
  ready reply; dense sound is held, then released at 2.5 s; words keep the hold); two of them fail under the OLD rule
  (checked by an in-place revert, restored). Root contracts: the S8B-06 pins follow `MicrophoneLevel`; the INTEL-LIVE-01
  pin of the single FINAL site holds. Root contracts 1978 of 1978.
- Integrated device build (build-only branch `qre/task-11-ios-final-build`, head `0e927734`, run 49029543047, Xcode 26.6):
  `swift test` on the macOS runner 84 tests, 0 failures, `MicrophoneLevelTests` 5 of 5 among them; unsigned arm64
  Release app, `aec3_linked=1`, background modes audio + voip, IPA sha256 `92bbf420…ac9961`. QANDEEL's output path is
  not changed by this correction.

## 5. Open items (to be admitted to the backlog in the closing change, BG-08)

1. **Interruption on other iPhone models** — on this iPhone 11 Pro Max a person's voice over QANDEEL's loudspeaker is
   not reliably detected; other voice assistants behave the same on this device. To verify on other iPhones; it is not
   claimed as a property of iOS.
2. **Third-party notices** — a distributed iOS build must carry the BSD-3-Clause (webrtc-audio-processing) and
   Apache-2.0 (abseil-cpp) notices.
3. **Reply archive storage** — uncompressed WAV, 48 KB/s, kept without a time limit (cost audit).
4. `QAN-BL-VOICE-17` (owned by Task 11): disposition at closure, after the acceptance test.
5. **The end of acceptance call 3 — UNRESOLVED.** The server received the phone's END (USER_ENDED) and closed in order;
   the uplink stopped while the person was speaking. Which phone-side path sent it (the End button, CallKit / the system,
   an engine fault, a media-services reset) cannot be shown: the build carries no diagnostics. The device's own log is
   captured over USB during the next acceptance call.
6. **Latency** — speech end to QANDEEL's first audio was 2.3 – 3.3 s in acceptance call 3 (its four replies heard) (for the cost and latency audit).

## 6. Cost

Phase B cap USD 2.00 (Product Owner, 2026-12-10). Calculated at list prices for EVERY provider through acceptance test 1
(2026-12-12, before any further paid request): Luna 1.5811, Gemini TTS 0.3899 (audio at an assumed 20 / 1M; 0.1980 at
10 / 1M), Speechmatics 0.2594, embeddings 0.0001: **USD 2.04 – 2.23, above the cap**. 55 requests reported no usage and are
not priced. **Over the cap by USD 0.04 – 0.23 (calculated, not a billing statement).** Acceptance test 1 itself (three
calls and one voice message, 2026-12-12 20:15 – 20:24Z) cost USD 0.51 – 0.54; a second acceptance test of the same length
is estimated at about USD 0.5 – 0.6, a total of about USD 2.6 – 2.8. No paid request was made after 2026-12-12 20:23:49Z
(the restart of the stack on the correction made none); none is made without the Product Owner's authorization.
