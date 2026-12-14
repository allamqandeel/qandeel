# QANDEEL — RECOVERY-01 Task 11 (iOS Real Experience)
## iOS CallKit `voip` Background Mode — Controlled Amendment v1.0

**Status:** `PO-AUTHORIZED 2026-12-10 (Task 11 Corrective Round 01); implemented on branch recovery/task-11-ios-real-experience; not merged`
It binds only when the Task 11 pull request merges on the Product Owner's explicit authorization. Until then the
provisions it names stay in force as written.
**Scope:** one value in the generated iOS `Info.plist`: `UIBackgroundModes` becomes exactly `audio` + `voip` (it was
`audio` only). Nothing else in the live call's contract, runtime, protocol, privacy or Android declarations changes.
**Amends:** the "audio only / no `voip`" sentences of the
[S8B-06 CP2 record](../../../e2e/QANDEEL_S8B_06_NATIVE_CALL_LIFECYCLE_RECORD_v1.md) (§2), of
[VA-6 in VA-1 … VA-10](QANDEEL_S8B-01_VOICE_RUNTIME_CONTROLLED_AMENDMENT_v1.0.md) (§1), and it resolves the open
`voip` question of the
[G1.2 compliance note](../../../design/canonical-artifacts/product-proofs/g1.2/G1.2_BACKGROUND_CALL_PLATFORM_COMPLIANCE_NOTE.md)
(§1.5, §11). §1 quotes each passage.
**Authority:** the Product Owner's Task 11 Corrective Round 01 (2026-12-10): a controlled amendment to the call
contract and the addition of `voip` to the canonical iOS configuration, on these conditions — no PushKit, no
incoming-call infrastructure, no further background privilege; the amendment and its justification documented; device
success alone is not proof of App Store compliance.
**Task:** `RECOVERY-01 Task 11`. It is not a Connected Worlds phase.

This record is additive. The amended documents keep their text and their history; each carries a dated pointer to this
record, except the G1.2 note (§8). **What this amendment does not change** is listed in §5 and is binding.

---

## 1. The passages amended (quoted)

1. **S8B-06 CP2 record, §2 "What CP2 delivers", row "Config plugin":**
   > iOS: `UIBackgroundModes` = `audio` only (no `voip`).

   Amended to: iOS: `UIBackgroundModes` = exactly `audio` and `voip`. The same record's row "iOS platform call"
   («CallKit, outgoing only (`CXStartCallAction`), `includesCallsInRecents = false`, no PushKit, no incoming call»)
   is **not** amended.
2. **VA-6 (VA-1 … VA-10, §1), "Amended":**
   > at S8B-06, `UIBackgroundModes: audio` (no `voip`), plus `FOREGROUND_SERVICE_PHONE_CALL` and
   > `FOREGROUND_SERVICE_MICROPHONE` only where the compliance note requires them.

   Amended to: at S8B-06, `UIBackgroundModes: audio` and `voip` (no other mode). The Android half is unchanged.
3. **G1.2 compliance note.** §0: «plus the `audio` background mode». §1.5:
   > **The `voip` background mode (UNVERIFIED).** […] Whether an outgoing CallKit call needs it *in addition to* `audio`
   > on the supported iOS versions is **not stated** in the documentation read. It is therefore **not declared** by
   > default and is a native-spike question (§11, `conditionalNotDeclared`).

   and §11 (`G12-CAPABILITIES`, `conditionalNotDeclared`): «declared only if the native spike proves an outgoing CallKit
   call needs it on the supported iOS versions; PushKit / incoming calls are out of scope».
   The note did not forbid `voip`; it left it conditional. §2 below is that condition met: the mode is now declared.
   The note's "No PushKit" paragraph stays in force unchanged.

The S8B-06 CP2 contract test and the native gate pinned the same old value («`UIBackgroundModes = [audio]` (never
voip)»); §4 lists how they are re-anchored.

## 2. What was measured

On the first real iPhone (Task 11, evaluation build, 2026-12-10), with the microphone granted and `UIBackgroundModes`
= `audio` only, CallKit refused the outgoing call:

- `CXCallController.request(CXStartCallAction)` failed with `CXErrorCodeRequestTransactionError` code 1
  (`.unentitled`), 16 ms after the request;
- the app surfaced it as `CALLKIT_UNAVAILABLE_1` and, as designed, refused the call rather than faking one.

With `voip` added to `UIBackgroundModes` and **nothing else changed**, the same call started and worked on the same
device (evaluation build, 2026-12-10).

**Why no earlier proof saw it.** The iOS Simulator never exercises CallKit:
`apps/mobile/modules/qandeel-voice-call/ios/Expo/QandeelVoiceCallModule.swift` selects `AudioSessionOnlyBackend` under
`#if targetEnvironment(simulator)`. The S8B-06 simulator and host proofs therefore said nothing about this, and the
S8B-06 record states that real-iPhone tests were deferred (§7 there).

## 3. Apple's sources

- **The error code.** Apple's documentation of `CXErrorCodeRequestTransactionError.Code.unentitled` says it most
  commonly occurs when the `voip` value is missing from `UIBackgroundModes`
  (https://developer.apple.com/documentation/callkit/cxerrorcoderequesttransactionerror-swift.struct/code/unentitled).
- **The two modes' roles.** An Apple Developer Technical Support engineer states that `voip` grants access to CallKit,
  while `audio` keeps the app running during the active call (https://developer.apple.com/forums/thread/774784).
- **Review guideline.** App Store Review Guideline 2.5.4 names VoIP among the intended purposes of background services
  (quoted in the G1.2 note §1.4).
- **Not found.** No official text read requires PushKit to accompany the `voip` mode.

## 4. What changes

One `Info.plist` value, authored by the one typed plugin:

| Where | Change |
|---|---|
| `apps/mobile/plugins/with-qandeel-voice-call.js` | `IOS_BACKGROUND_MODES` = `['audio', 'voip']` (was `['audio']`); header comment says why. |
| `apps/mobile/scripts/verify-voice-note-native.mjs` | The generated `UIBackgroundModes` must be exactly `["audio","voip"]`. Planted defects: `voip` removed, `audio` removed, `fetch` added, `remote-notification` added, the key declared twice. New check `checkNoVoipPush`: no PushKit / `PKPush*` / push-registry / incoming-call code in any local module's iOS sources, and no VoIP-push or CallKit wrapper dependency (three planted defects). |
| `tests/s8b-06-native-call-lifecycle-contract.test.mjs`, `tests/mobile-foundation-toolchain-contract.test.mjs` | Re-anchored to the exact new value and the new planted defects. The Swift-source pin (no `import PushKit`, `PKPushRegistry`, `reportNewIncomingCall`, `CXAnswerCallAction`) is unchanged. |
| `.github/workflows/api-ci.yml`, `.github/workflows/mobile-ci.yml` | Step descriptions only. |
| `apps/mobile/modules/qandeel-voice-call/ios/Core/CallKitBackend.swift` | A stale comment corrected. No behaviour change. |

## 5. What does not change (binding)

1. **No PushKit.** No `PushKit` import, no `PKPushRegistry`, no VoIP push token, no VoIP push, no server push path for
   calls.
2. **No incoming call.** No `reportNewIncomingCall`, no answer action, no ringing surface. A QANDEEL call starts only
   on the person's own action in the app (`CXStartCallAction`).
3. **No further background privilege.** `UIBackgroundModes` is exactly `audio` + `voip`. `audio` is kept: it is what
   keeps the call's audio running when the screen locks or the app leaves the foreground.
4. `includesCallsInRecents = false`; one call; a generic handle carrying the display name only.
5. The audio session is active only for the call and audio starts only at `didActivate`. No silent audio, no session
   held to keep the app alive.
6. Voice Notes stay foreground-only: expo-audio's background recording and playback stay off, and a capture stops
   when the app leaves the foreground (C-17).
7. Android is untouched.
8. The frozen call protocol, the Orchestrator's turn authority, provider abstraction, user isolation and logging rules
   are untouched.

Adding any of 1 – 3 later is a separate controlled change, not a consequence of this one.

## 6. App Store compliance position

Stated as a position and a risk, **not** as proven compliance.

- **The position.** The mode is used for its named purpose: a user-initiated, two-way, real-time voice session with
  QANDEEL, reported to the system as a call through CallKit, visible in the system call UI and ended by the person at
  any time. Guideline 2.5.4 names VoIP as an intended background purpose.
- **The risk.** Whether App Review accepts an *outgoing-only* app that declares `voip` without PushKit is App
  Review's discretion. No official text read settles it either way. A successful call on a device proves that CallKit
  accepts the configuration; it proves nothing about review.
- **Review notes (PROPOSED wording, for the Product Owner to approve before any submission):**
  > QANDEEL includes a live voice call between the person and QANDEEL. The person starts every call from inside the
  > app; the call is reported to iOS with CallKit so that it appears as a call, can be ended from the system call UI
  > and continues when the screen is locked. The `voip` background mode is declared because CallKit rejects the
  > outgoing call without it (CXErrorCodeRequestTransactionError.unentitled). The app receives no incoming calls and
  > does not use PushKit or VoIP pushes. The `audio` background mode is used only while a call is active.
- **Fallback if App Review refuses the mode.** The audio-session-only backend that already exists (the one the
  Simulator uses): no CallKit, `audio` only. Its known limitation: an incoming phone call interrupts the session, and
  the call is not a system call (no system call UI). Shipping it on a device is not implemented or authorized here; it
  would need its own decision and device proof.
- **China mainland storefront — OPEN commercial-release prerequisite.** CallKit must be disabled for the China
  mainland storefront (the S8B-06 record already notes that CallKit's VoIP use is restricted there). Nothing in this
  change implements that. It must be decided and implemented before any commercial release that includes that
  storefront.

## 7. Evidence still owed

1. **Physical-device proof on the canonical build.** The 2026-12-10 success was an evaluation build with the value
   added by hand. The same call must be shown on a build produced from this branch's canonical configuration (the
   plugin), with the generated `Info.plist` read back.
2. **The native gate on generated projects.** `verify-voice-note-native.mjs` generates the iOS project only on a
   non-Windows host; its iOS half runs in CI, not on the authoring machine.
3. **The App Review outcome**, when a build is first submitted.
4. The S8B-06 deferred real-iPhone items (acoustics, routes, interruption and lock recovery) stay owed as recorded
   there; this amendment closes none of them.

## 8. Pointers left in the amended documents

- The S8B-06 CP2 record and VA-1 … VA-10 each carry a dated "amended by" line at the amended sentence.
- The **G1.2 compliance note is left byte-identical**. It is part of the sealed G1.2 proof package, whose
  `data/MANIFEST.json` records the note's SHA-256, and VA-1 … VA-10 states that G1.2 stays byte-identical. This record
  is therefore the place where the note's `voip` question is answered; the note's own `G12-CAPABILITIES` table and
  generated `data/` are not edited.
