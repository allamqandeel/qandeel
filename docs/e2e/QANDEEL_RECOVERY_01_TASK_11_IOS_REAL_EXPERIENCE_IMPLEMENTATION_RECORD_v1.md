# QANDEEL RECOVERY-01 Task 11 — QANDEEL iOS REAL EXPERIENCE: Implementation Record v1

**Status (2026-12-14):** `CLOSED / MERGED` via pull request #434 as `87219b70` (squash, 2026-12-14; the tree equals the
reviewed head `4855c0ca`); not deployed. PRODUCTION RELEASE NOT AUTHORIZED. The Product Owner accepted the call experience,
Cruz's voice, topics on the map, Replay and Export (acceptance test 3; interruption under `QAN-BL-VOICE-19`), approved the
world's light correction (topic crowding stays `QAN-BL-VIS-06`) and the Copy Gate, and APPROVED the CI exceptions
EX-T11-01 … EX-T11-05 (§7.5, §7.10; none is a PASS). After the merge: `QAN-BL-CI-13` admitted (§7.8), the test
environment's security cleanup done (§8), and the iPhone 17 en World gate cell carried to the first ordinary future CI
cycle. This closing record is local, to land with the next task's first suitable change (no separate pull request, no CI).

*Before the merge:* `CLOSURE PREPARED / READY FOR PO REVIEW AND MERGE DECISION` — the Product Owner ACCEPTED the call
experience, Cruz's voice, topics on the map, Replay and Export (acceptance test 3, 2026-12-14; interruption under its
conditional deferral, `QAN-BL-VOICE-19`); the Personal world's light correction (§3 item 7) implemented on Android and iOS
and verified, its correction accepted architecturally and its before / after comparison submitted for final visual
approval; the Copy Gate APPROVED and applied (§3 item 7); the six backlog admissions approved. The GitHub CI review of pull
request #434 (§7): the API proof re-anchored to 0234 (a test defect, fixed and proven locally); the other failures are the
test environment's or the harness's, with exceptions EX-T11-01 … 04 PROPOSED, awaiting the Product Owner. NOT MERGED, NOT
CLOSED. PRODUCTION RELEASE NOT AUTHORIZED.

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
| 2026-12-12 (night) | Acceptance test 2 (one call, 3 min 17 s, 13 turns, and a voice message): no reply held at its start, no uplink clipping, the call ended by the Product Owner's tap (device log), the voice message kept and played. NOT accepted for the call experience: silent gaps inside replies, reply #5 failed with ~14 s of silence, reply #12 not resumed after a passing interruption |
| 2026-12-13 | Product Owner: "Final Call Reliability Correction" (telemetry, audio continuity, failed replies, reversible barge-in, preservation, verification by recordings and free local tests only); §3 item 6 |
| 2026-12-14 | Acceptance test 3 (call 7ac48973, 3 min 46 s, 12 turns), on the correction and the new diagnostics, cap USD 3.50: 10 replies heard, no failed reply, no recovery line; 10 false interruptions, 9 resumed automatically (6 `no_words`, 3 `no_speech`) 0.54 – 1.06 s after the cut, one real interruption kept; every reply's downlink continuous; ended by the Product Owner's tap. **ACCEPTED by the Product Owner** (call experience, Cruz, topics on the map, Replay, Export; interruption under its conditional deferral) |
| 2026-12-14 | Product Owner: the world's visual quality on the iPhone (white burn-out where topics gather, the zoom caption lost); diagnosis approved; the Personal world's light correction on Android and iOS, scalable (4 – 500 topics), with no change to voice, calls or providers; §3 item 7 |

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

6. **Final call reliability correction (Product Owner, 2026-12-13, after acceptance test 2).** Server-side only: the
   installed iOS build, Cruz's path, the microphone correction, Android, Replay and export are unchanged. Evidence outside
   the repository (`evidence/final/`: the call's timeline, its QANDEEL-track gap rows, the telemetry proof).
   - *Telemetry (why both acceptance tests recorded no call events):* the API exports its OpenTelemetry metrics only to an
     explicit OTLP endpoint and the local harness never set one, so every closed-label call signal went to a no-op meter. The
     harness now runs a local OTLP/HTTP sink on 127.0.0.1 (closed labels and counts only, `run/<label>/telemetry.jsonl`)
     and flushes the SDK's meter provider every 2 s from its own launcher (the product's reader exports once a minute;
     `instrumentation.ts` is pinned by the PROD-SEC-01 contract and is NOT changed). New closed outcomes: `interruption|resumed_no_words`, `commit|held_words`, `downlink|continuous|starved`.
   - *The gaps inside replies #1, #3, #7 were false interruptions, not a speech buffer running dry.* A NOT_SPEAKING gap
     inside one reply on the QANDEEL track can only come from a resume (the track is written at the reply's clock plus a
     resumed part's measured shift): the phone cut the reply on a short sound (a transient of −14 to −20 dBFS on the
     uplink, or a soft one) and the server resumed it 0.7 – 2.0 s later, after the commit silence and the recognizer's
     final. A sound the endpointer heard, that ended (FINALIZE, 0.5 s of silence) with no recognizer word since the onset,
     now resumes the reply at once (`no_words`), only with a recognizer known in that call to give words as it hears them.
     Words that still come later make the person's turn at the commit, as before. Whether a reply's audio ever leaves the
     server slower than it plays is now measured per reply (`downlink`); the recording alone cannot show it.
   - *Reply #5:* its first segment was refused twice by the provider in ~140 ms each (a retryable class; which one is not
     stored, the telemetry now records it); the second backoff drawn (1 – 2 s) would have ended past the 3 s budget, so the
     segment was given up 1.3 s into it. A backoff drawn past the budget is now shortened to end at it when at least half
     of it (and all of any Retry-After) fits. The recovery line was then cut 240 ms in by a short sound (the line was still
     near-silent there, so not its echo) after the exchange had closed, and nothing resumed it: the person waited in
     silence until they spoke. A recovery line still to be heard is now held and resumed like the reply's own speech
     (Protocol v4, REPLY_RESUME; the phone's ledger already accepts it), and a resume also sends again the recovery line
     that followed a reply's speech (it was lost).
   - *Reply #12:* after the phone's onset the person spoke below the server endpointer's level; the recognizer gave FINAL
     words on its own, the endpointer opened no utterance, so no commit could come, and the no-speech resume waited for those
     words to leave: the held reply waited ~10 s until the person spoke again. Words recognized during a hold that the
     endpointer never took for speech are now decided once no word came for the commit silence: the recognizer's final is
     asked for, and the words (less the reply's own echo) are the person's turn, or the reply resumes.

7. **The Personal world's light at any number of topics (Product Owner, 2026-12-14; Android and iOS).**
   Evidence outside the repository (`TASK-11-IOS-REAL-EXPERIENCE/evidence/world-visual/`, the diagnosis
   `TASK11_WORLD_VISUAL_DIAGNOSIS_v1.md`).
   - *Cause:* not iOS. The world's light is added (`plus`) and nothing bounded the sum: the Product Owner's 22 topics
     (Task 10's world had ~10, the approved reference 3 – 4) added past white where they gather. The same data on the
     Android emulator shows the same burn-out; the world code has no platform branch. Layer isolation (22 topics): 20.7 % of
     the cluster white with everything, 12.9 % from the nebulae alone, 0 % from the cores or the plates.
   - *Correction* (`calmCrowdedLight`, `apps/mobile/src/cosmos/core/stage.ts`): in the Personal world each diffuse light
     (a nebula's fibres and puff, a body's halo) shines at `alpha / sqrt((1 + w)(1 + w / 4))`, `w` the other nebulae
     overlapping its centre. A topic with no neighbour keeps its light exactly; a crowd's summed light is bounded (about
     twice one topic's) however many topics there are, and never falls as topics are added. Cores, sparks, motes, hairlines
     (relations), labels, hits, spans (knowledge motion) and the call's attention glow are untouched; nothing is removed,
     moved, ranked or capped. Public and Shared are unchanged. Live, Replay and the exported video compile the same stage.
     Known behaviour: when a new topic forms beside others, their light settles to the new crowd in one step.
   - *The zoom level's caption* (the rail's current word, "THE WHOLE WORLD" / "THE CONVERSATION") gains a soft dark backing
     (`beadWord`), so it reads over a bright world. Presentation only.
   - *Copy Gate (APPROVED by the Product Owner, 2026-12-14; applied):* the chips mixed lower case ("the whole world",
     "← threads") with sentence case ("Overview", "This conversation", "All my topics now"). A standalone English depth
     word on a chip now begins with a capital ("The whole world", "← Threads": `chipWord`, `cosmos/product/copy.ts`; the
     back chip only). The words themselves, the same words inside sentences ("Showing threads."), the rail beads (drawn in
     capitals by their style), the accessibility labels built from the rung names and all Arabic are unchanged; so is the
     interface language policy (the device language; topic names in the person's own words). Proven by
     `cosmos-chip-copy-gate.test.ts`; the Living Analysis golden re-anchored once, its diff exactly the back chip's text and
     label in 10 cases (§7.3).
   - *Topic-name crowding and choosing / moving between topics* is a separate problem the light correction does not close
     (`QAN-BL-VIS-06`).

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

- Final call reliability correction (§3 item 6): API type-check clean; six new engine tests
  (`live-call-turn.final-call-reliability.t11.spec.ts`) and five reply tests; each fix's tests fail with that fix reverted
  in place (reply #12: 2, quick resume: 1, recovery-line hold: 2, backoff: 1; the files restored byte for byte). The fake
  recognizer gives words only for sound (it gave an INTERIM every 200 ms of silence, which hid the reply #12 state). The
  telemetry path proven end to end with the API's own build and the harness flush: with the endpoint, the five legal signals
  written by the running flush before shutdown (an illegal one dropped); without it, no export (the acceptance calls'
  state). A first attempt changed `instrumentation.ts`; the PROD-SEC-01 root contract refused it (byte pin) and it was
  reverted.
  Through the full stack (the complete AppModule, 2026-12-14 04:22Z): the first export reached the sink 2 s after the
  stack was ready, then the closed-label signals every 2 s (the call domain's sweep among them); the provider ledger
  unchanged (last paid request 2026-12-12 22:18:43Z), the stack stopped again.
- Product Owner's checks (2026-12-14): the voice's generation and its playout timing are not changed for the gaps (they
  were false interruptions); the downlink signal only measures. Two more tests: a quick resume makes no new reply or
  speech request and resends from the heard mark, each chunk once (nothing heard is repeated); a real word the recognizer
  gives only after the quick resume is still the person's turn (no word dropped). Words decided during a hold pass the
  same Task 10 echo rule as every turn (only words ending inside the reply's playback before the onset are excluded).

- World light correction (§3 item 7):
  - Headless pixels with CanvasKit, the app's own drawing (plates, rung sprites, veil, lens), SYNTHETIC topics at 4, 10, 22,
    50, 100 and 500, packed, even and clustered (`crowd-calm-pixels.test.tsx`). Before the correction: hueless bright
    ("washed") 20 % of the cluster at 22 packed, 61 % at 100, 91 % at 500, 63 % at 500 clustered; mean chroma down to 4.
    After: washed at most 3.8 % (500 clustered), 2.6 % (500 packed), 0.3 % (500 even); the mean light never below the
    4-topic world's of the same layout (packed 58.5 → 83.2 at 500, clustered 53.1 → 60.9); mean chroma at least 33.5.
  - Contracts (`crowd-calm.test.ts`, 7 tests): a sparse world is drawn exactly as each topic alone (4, 22, 500 topics); in
    a crowd only diffuse light changes, only downward, every place, size, kind, tint, turn, core, label and hit kept; all
    five rungs calmed by one rule and a tracked mark keeps its span; the attention glow keeps its light; Public and Shared
    untouched; the work linear (16 × the sprites < 64 × the time) and a fraction of compiling the stage (500 topics, six
    Readings each: compile 1.3 s, calm 0.3 s, once per stage, never per frame).
  - Both new test files fail with the correction reverted in place (restored byte for byte).
  - Declared re-anchors, each proven to come from this change alone by an in-place revert that reproduces the previous pin:
    the stage golden (Personal pins only; Public and Shared unchanged), Replay's Lane B golden (the one stage Live, Replay
    and the video draw), and the Living Analysis screen golden (a leaf-by-leaf comparison: 258 atlas alphas that fell, none
    rose, 13 caption backings, no structural change).
  - Mobile: type-check clean; Jest 390 suites, 4754 tests (4751 passed, 3 skipped). In the full run one older suite
    (`s4-03-proof-world`) exceeded its 5 s test timeout while an Android build ran on the same machine; it passes alone.
  - Real app, before / after on the Product Owner's own world (22 topics), the Android emulator (x86_64 preview build of
    this exact change; the evidence outside the repository, `evidence/world-visual/FINAL-*`): hueless bright area of the
    world 3.9 → 0.3 % (the whole world), 2.1 → 0.5 % (the conversation's overview), 5.1 → 0.2 % (all my topics now); mean
    light 72 → 48, still above the approved reference world's 34 (SEMANTIC-ZOOM-RICHNESS-01). Colours, cores, fibres and
    relation strands visible; the zoom caption readable over the world. The iOS app draws the same stage (no platform branch).

## 5. Open items (each disposed of in the backlog at this closure preparation, BG-08)

Admitted: items 1 and 7 → `QAN-BL-VOICE-19`; 2 → `QAN-BL-LAUNCH-07`; 3 → `QAN-BL-PROD-14`; 6 → `QAN-BL-VOICE-21`;
8 → `QAN-BL-VOICE-20`; topic-name crowding → `QAN-BL-VIS-06`. Item 4: `QAN-BL-VOICE-17` tombstoned (its exit criteria met).
Item 5: not admitted (it did not recur in tests 2 and 3, ended by the Product Owner's tap per the device log).


1. **Interruption on other iPhone models** — on this iPhone 11 Pro Max a person's voice over QANDEEL's loudspeaker is
   not reliably detected; other voice assistants behave the same on this device. To verify on other iPhones; it is not
   claimed as a property of iOS.
2. **Third-party notices** — a distributed iOS build must carry the BSD-3-Clause (webrtc-audio-processing) and
   Apache-2.0 (abseil-cpp) notices.
3. **Reply archive storage** — uncompressed WAV, 48 KB/s, kept without a time limit (cost audit).
4. `QAN-BL-VOICE-17` (owned by Task 11): disposition at closure, after the acceptance test.
5. **The end of acceptance call 3 (test 1) — UNRESOLVED.** The server received the phone's END (USER_ENDED) and closed in
   order; the uplink stopped while the person was speaking. Which phone-side path sent it cannot be shown for that call. In
   acceptance test 2 the device log (USB) shows the call ended by a tap in the app.
7. **False interruptions on this iPhone** — short sounds cut QANDEEL's reply four times in acceptance test 2 (replies #1,
   #3, #7 twice) and once its recovery line; the correction shortens the resume and resumes the line, it does not stop the
   phone's cut (the onset detector and AEC3 are not reopened, Product Owner 2026-12-13).
8. **Words the endpointer never hears outside a hold** — recognized words below the endpointer's level while no reply is
   held still wait for the person's next loud utterance (they join that turn); decided here only during a hold.
6. **Latency** — speech end to QANDEEL's first audio was 2.3 – 3.3 s in acceptance call 3 of test 1 and 2.4 – 4.0 s in
   acceptance test 2 (for the cost and latency audit).
   **The first reply of a call (Product Owner, 2026-12-14), from the stored evidence of every Task 11 call (no paid
   request):** speech end to first audio, median 3.60 s for a call's first reply against 2.78 s for the later ones (14 and
   80 replies). By stage, the first against the later medians: the call becomes ACTIVE in 0.32 s; the commit 0.81 against
   0.80 s (no recognizer penalty); the brain's first sentence 0.69 against 0.66 s, and the speech request to the first
   audio 0.99 against 0.85 s (the Task 10 warm-up of the brain's connection and the speech credential holds: no multi-second
   first synthesis). The excess is in the turn's meaning-door embedding, which runs before the brain: after an idle of more
   than five minutes it took 1.18 s (median, 21) against 0.33 s within a call, +0.87 s in four of the ten calls with a
   heard first reply; three others carried a longer first commit (the person paused and went on). The embedding does not
   use the call's warmed transport, but a new connection to that origin measures ~0.1 s (TCP + TLS) from this PC, so the
   connection alone does not explain it: NOT changed on a guess. Measurements added for the next acceptance call (harness
   only, content-free): every provider request's new or reused connection, connect and TLS time, time to headers and
   OpenAI's own processing time; the call engine's endpoint, final, commit and first-audio events.
   **Measured in acceptance test 3:** commit to the first audio sent 2.40 s for the first reply against 1.32 – 1.73 s
   (median 1.37 s) for the later ones; the phone started each reply ~50 ms after it was sent, the first included. Of the
   first reply's +0.91 s against the second: the embedding +0.63 s (0.87 s, of which OpenAI's processing was 65 ms and a new
   connection ~0.1 s; the later embeddings 0.22 – 0.33 s, processing 53 – 98 ms, a new connection adding ~0.09 s), the
   brain's first sentence +0.19 s, Gemini's first answer +0.10 s. The first requests after an idle period wait on the
   provider's side outside its processing time (the call's first two background requests to the same API: 1.4 – 1.6 s);
   no connection warm-up removes it; only a real request would, which is not made (Product Owner, 2026-12-14).

## 6. Cost

Phase B cap USD 2.00 (Product Owner, 2026-12-10). Calculated at list prices for EVERY provider through acceptance test 1
(2026-12-12, before any further paid request): Luna 1.5811, Gemini TTS 0.3899 (audio at an assumed 20 / 1M; 0.1980 at
10 / 1M), Speechmatics 0.2594, embeddings 0.0001: **USD 2.04 – 2.23, above the cap**. 55 requests reported no usage and are
not priced. **Over the cap by USD 0.04 – 0.23 (calculated, not a billing statement).** Acceptance test 1 itself (three
calls and one voice message, 2026-12-12 20:15 – 20:24Z) cost USD 0.51 – 0.54; a second acceptance test of the same length
is estimated at about USD 0.5 – 0.6, a total of about USD 2.6 – 2.8. No paid request was made after 2026-12-12 20:23:49Z
(the restart of the stack on the correction made none); none is made without the Product Owner's authorization.

Cap raised to **USD 3.00 for the whole of Task 11** (Product Owner, 2026-12-12: to complete the acceptance test, not for new
development rounds). Acceptance test 2 (2026-12-12 22:13 – 22:18Z) cost USD 0.51 – 0.55; the calculated total for every
provider is **USD 2.55 – 2.78** (Luna 2.0148, Gemini TTS 0.4569, Speechmatics 0.3057, embeddings 0.0001), inside the cap.
The last paid request was 2026-12-12 22:18:43Z; the final call reliability correction made none (recordings and free local
tests only).

Cap raised to **USD 3.50** (Product Owner, for acceptance test 3). Acceptance test 3 (call 7ac48973) cost about
USD 0.49 – 0.52; the calculated total for every provider is **USD 3.04 – 3.30**, inside the cap. The last paid request was
2026-12-14 04:49:52Z; none was made to warm a service, and the world's light correction made none (synthetic data, free
local tests).

## 7. GitHub CI review of pull request #434 (Product Owner, 2026-12-14)

Head `3339a475` read once, every failing, cancelled and skipped check. CANCELLED, SKIPPED and NOT TESTED are not counted
as success anywhere below. No test was weakened; no voice, call or provider code changed; no paid request, no human test.

### 7.1 Classification

| Check | Result on `3339a475` | Cause | Class |
| --- | --- | --- | --- |
| verify-api (API CI) | FAIL: `prove:voice-media-lifecycle:postgrest` V03, `retention_expires_at.getTime is not a function`; every later PostgREST proof of the loop NOT RUN | The 0185 proof still asserted a note's 30-day expiry; under 0234 a note accepted now is kept until its owner deletes it (`'infinity'`, which pg does not read as a Date) | **Test defect, fixed** (§7.2) |
| Validation evidence (VAL-01) ×2 | FAIL | Records the two gates above and below as NOT GREEN (`api-ci API_HEAVY`, `mobile-ci MOBILE_NATIVE_BINARY`) | Derived: follows them |
| Android Release APK (x86_64) — BUILD PRODUCER | FAIL | The hosted runner lost communication with the server; no Android native change in Task 11; the same job succeeded on main `b8eab425` | **Infrastructure**: runs again on the next head |
| iOS export rules + writer (`xcodebuild test`, iOS simulator) | FAIL: `testAVideoThatOutlastsItsAudioByManySecondsStillFinishesWithEveryFrame`, `timedOut` then "no free slot" at frame 5 of 120 (6.5 s in) | The simulator's software encoder did not free a slot within the test's 10 s bound; the same test on the macOS host (`swift test`, same head) PASSES (120 / 120 frames, 8.8 s) and without the Task 11 fix stopped at frame 79 ("ENCODER", run 48812774266); the stall frame on the simulator varies run to run (5, 7, 175); every other writer test passes in the same job; the same job failed on main `9820c4e9` on another writer test for the same encoder speed | **Infrastructure** (`QAN-BL-CI-06`): EX-T11-04 proposed |
| iOS Targeted Gate — live call | FAIL: `ITG-T9` FAIL, `UT-1` FAIL (its flow exceeded its 120 s bound) | Identical signature on main `b8eab425` (run 48620891221) and Task 10's `4db42352` and `9c5c9ab6` | **Harness** (`QAN-BL-CI-12`): EX-T11-01 proposed |
| iOS Replay gate — iPhone 17 en | FAIL: `C-SEEK-PLAYING` NOT TESTED (Maestro delivered the touches too late for its precondition) | Identical on Task 10's `4db42352` (run 48602566369); the ar and SE / 16e cells PASS every functional case; `IOS-NATIVE-AUDIO` is NOT TESTED by construction in every cell (the Product Owner accepted Replay on the iPhone) | **Infrastructure / harness timing** (`QAN-BL-CI-06`): EX-T11-02 proposed |
| iOS World gate — iPhone 17 ar | FAIL: S-LAND, U-TAP, U-LAND, U-EMPTY, P-LAND NOT TESTED; 26 cases PASS | Each follows a Maestro timeout (`exit 124`: `sl-1` tap, `u-launch`, `ue-launch`, `pl-l` orientation). Shared and Public are not touched by Task 11's calm (Personal only) | **Infrastructure** (`QAN-BL-CI-04`): EX-T11-03 (a) |
| iOS World gate — iPhone SE / 16e en | FAIL: X-PAN-ZOOMED NOT TESTED; 30 cases PASS | See §7.4: Task 11's calm made the bead cores' bright area smaller than the analyser's 12-pixel node bound; the pan itself moved all six cores by one rigid shift | **Harness measurement after an approved render change**: EX-T11-03 (b) |
| iOS World gate — iPhone 17 en | CANCELLED: no macOS runner acquired ("capacity constraints") | Nothing ran | **Infrastructure**: NOT EXECUTED; runs again on the next head |
| VAL-01 API / Mobile contract subsets; Android emulator boot smoke | SKIPPED | Not selected by the plan / waived (`QAN-BL-CI-03`) | Not success; unchanged policy |

### 7.2 The API proof: re-anchored and proven

`database/prove-0185-voice-media-lifecycle-postgrest.mjs` V03 / V04, RE-ANCHORED to 0234 without weakening: with 0234
applied (`voice_private.live_reply_archives` exists) a note accepted is `'infinity'` exactly, the answer names its acceptance
and no expiry (`availableUntil` present and null), and reads never change retention (compared as PostgreSQL's own text);
before 0234 the 30-day assertions stand unchanged. Calls keep their 30 days (V09 unchanged). The other proofs of the loop
write their fixture rows directly and assume nothing about a note accepted through the API.

Locally, on a fresh database of the verification cluster (bootstrap + every migration except `0216`, pgvector, which this
PC lacks and no voice path uses; synthetic data only), the rebuilt API, PostgREST v16.6 and `rclone serve s3` on loopback
with the CI's throwaway values: `prove:voice-media-lifecycle:postgrest` PASS (27 s); the proof as it stood on `3339a475`,
on the same database, FAILS with CI's exact error (the control, from a temporary copy deleted after). The proofs CI never
reached on this head: `prove:personal-voice-notes:postgrest` PASS, `prove:qandeel-voice-listen:integration` 10 / 10,
`prove:live-call-synthetic:integration` PASS, `prove:live-call-spoken-turn-synthetic:integration` (single call) PASS,
`prove:call-attr-01-attribution:integration` 22 / 22. PostgREST v12.2.9, v13.0.8, v14.18 and v16.4 are CI's (not available
here).

### 7.3 The Copy Gate change

Mobile Jest 391 suites: before the golden's re-anchor the only failures were its 10 cases, exactly the chip text; after
it, the golden 15 / 15 and `cosmos/product` 170 / 170; type-check and lint clean; the root contracts that read these files
36 / 36. Golden sha256 `3a3c4b76…` → `756a6995…`.

### 7.4 X-PAN-ZOOMED on iPhone SE: what changed

The analyser (`scripts/cosmos-ios-world/xcui-analyse.mjs`) needs three bead cores of at least 12 bright pixels moving by
one shift. Re-running its own detector (`nodes.mjs --all`) on the two runs' `pan-z-before` / `pan-z-after` screenshots
(artifacts `ios-world-gate-small-en`, synthetic world): the same six cores in the same places in both runs, moved by the
same `0, −44` for the `0, −60` drag (main `b8eab425` measured `0, −44` and PASSED within its tolerance). Their bright
areas fell (for example 15 → 10, 14 → 9, 12 → 10 pixels): the calm dims a bead's halo where it overlaps its Thread's
nebula, and the halo had lifted the pixels around each core over the analyser's brightness level. Three cores fell below
12, so the constellation had two and the case is NOT TESTED. The app moved the world exactly as the drag asked. Neither the
analyser's bounds nor the case changed. If the Product Owner prefers the case measured again rather than an exception, the
product alternative is to keep a bead's own halo out of the calm (a visible change to the approved light, to be re-shown).

### 7.5 Exceptions (APPROVED by the Product Owner, 2026-12-14; none is a PASS)

- **EX-T11-01** — iOS Targeted Gate `ITG-T9` and `UT-1` FAIL: the harness (`QAN-BL-CI-12`), the same signature on main
  and on Task 10; the call path is accepted on the physical iPhone (acceptance test 3).
- **EX-T11-02** — iOS Replay gate iPhone 17 en `C-SEEK-PLAYING` NOT TESTED: Maestro's touch timing (`QAN-BL-CI-06`), as on
  Task 10; the other cells pass it; Replay accepted on the physical iPhone.
- **EX-T11-03** — iOS World gate: (a) iPhone 17 ar, five cases NOT TESTED after Maestro timeouts (`QAN-BL-CI-04`); (b)
  iPhone SE / 16e en X-PAN-ZOOMED NOT TESTED (§7.4, `QAN-BL-CI-04` progress note). The iPhone 17 en cell must RUN on the
  next head: a cancelled cell is not covered by any exception.
- **EX-T11-04** — iOS export writer on the simulator: the simulator's encoder (`QAN-BL-CI-06`); the rule proven on the
  macOS host (pass with the fix, stop at frame 79 without it) and Export accepted on the physical iPhone.

The next head's checks are read once; any new failure is reported, not excepted in advance.

### 7.6 The Product Owner's visual approval and the Threads check (2026-12-14)

The Product Owner APPROVED the current visual correction (the six before / after images) for the over-brightness, keeping
QANDEEL's visual identity. It does NOT close topic crowding and moving between topics (`QAN-BL-VIS-06` stays open).
Asked to verify only that the lower light at the Threads level hides no existing knowledge mark (no new visual work):
measured headlessly with the approved pixel test's own renderer, at the Threads rung (camera scale 8), on synthetic worlds
of 4, 22, 100 and 500 topics (packed, even, clustered), each Thread with five Reading beads (one an open ring: a Reading no
longer current) and relation strands; 450 marks, each as the contrast of its brightest point against the sky around it,
with the calm and with its one call reverted in place (restored after; a temporary measurement, not committed):
- Thread cores and current Readings stay white-hot (255) everywhere; no mark's contrast fell except the open rings', by
  2 – 4 of 157 – 207 (their halo is calmed; the ring itself is a line and is not).
- Marks with a contrast below 40 (lost in the light): 80 without the calm, 12 with it, all 12 in the most extreme crowd
  (500 topics in three tight knots), where all were lost before. Packed 500: Thread contrast median 12 → 148.
- Relation strands are not calmed (unchanged, and clearer where the crowd was washed out: 7.6 → 75.3 at 500 packed).
- Labels, hits, lines and spans are unchanged by construction (`crowd-calm.test.ts`).
The calm hides no knowledge mark at the Threads level; where the crowd had washed marks out, it restores them.

### 7.7 Head `4855c0ca`

- verify-api: **PASS** (the re-anchored proof and every PostgREST proof after it, on the four pinned PostgREST lines).
- Android Release APK BUILD PRODUCER: **PASS**; Android emulator boot smoke: PASS.
- iOS World gate iPhone 17 en, iOS Replay gate iPhone 17 ar, the export host tests and the iOS boot smoke: CANCELLED, no
  macOS runner acquired (capacity). NOT EXECUTED, not PASS. A single-job re-run of these and of the Targeted Gate was
  requested and then cancelled at the Product Owner's order, before any of them produced a result (§7.10).
- iOS Targeted Gate: ITG-01 … 03 PASS; **ITG-07 FAIL** (new signature, §7.8); ITG-08, 04, 09, 05, 06 and T9 NOT TESTED
  because the gate stops at its first failure.
- iOS World gate iPhone 17 ar: S-EXPANDED and S-CONV-ENTRY FAIL: Maestro's expand tap timed out (`exit 124`), so the
  expansion was never asked for, and the Conversation act below it was not reached; the same run's S-LAND expanded the
  sheet in landscape. Both passed on `3339a475` with the same Shared code (`QAN-BL-CI-04`; within EX-T11-03 (a)).
- iOS World gate SE / 16e en: X-PAN-ZOOMED NOT TESTED as on `3339a475` (EX-T11-03 (b)); every other case PASS.
- iOS Replay gate iPhone 17 en: C-SEEK-PLAYING NOT TESTED as before (EX-T11-02); SE / 16e: PASS.
- iOS export writer on the simulator: the same test, the same "no free slot" (EX-T11-04).

### 7.8 ITG-07 on `4855c0ca`: compared with the passing run (existing evidence only)

Evidence: run 49271506665 (artifact 16748157286, failing) and run 49234942695 on `3339a475` (passing), each
`host/server-events.jsonl` and `host/07-written.json`. No file of the API, the call, the live attention lane, the mobile
call or the gate scripts differs between the two heads (`git diff 3339a475 4855c0ca` over those paths is empty).

ITG-07 asks that, within 60 s, the lane write the scenario's USER `SET` and then its correction (`WITHDRAW`). In both runs
the `SET` is written at once (seq 3), and the person's turn 2 commits while the scenario is still speaking. From then on,
each new piece of evidence is admitted with a `DEFERRED_PERMIT` (a reply is in its critical window), retried once a second,
until the turn's own USER half is permitted, about 10 s after the commit:

| | passing (`3339a475`) | failing (`4855c0ca`) |
|---|---|---|
| `DEFERRED_PERMIT` retries | 6 | 9 |
| The USER half's permit (waited) | 10 330 ms | 10 701 ms |
| The correction admitted | 0.37 s **before** the permit: `WITHDRAW` + `SET` written (seq 4, 5) | 0.6 s **after** the settlement: `STALE_AFTER_SETTLEMENT` |

The failing outcome is the contract's, not a defect: migration 0204's one writer records a late result and refuses its
events (`STALE_AFTER_SETTLEMENT`) so that "no late evaluation overwrites newer understanding", and the tracker covers the
span without re-admitting it. The settled turn's own analysis (`ESTABLISHED`, one unit, one live focus transition) is the
authoritative record of that speech; the open `SET` then expired with the call, as designed. What decides which side of
the settlement the once-a-second retry falls is the scheduling of a simulator under load (both runners were heavily loaded:
a 1-minute load average up to 350 on the passing run and 265 on the failing one, so load alone does not separate them).
The gate's `07-written` condition assumes an order the contract does not promise. **Classification: harness timing
(environment-dependent), not a product defect and not caused by this head.** ITG-07 passed on `3339a475`, on main's
`b8eab425` and on `0151c72e` with the same code.

A limit stated, not hidden: the same order can occur on a real phone. Then the person's correction is not shown live on
the provisional mark, which expires; the settled record holds it. That is the live attention lane's existing behaviour
since INTEL-LIVE-01, unchanged here. Whether the gate should accept either order, or the lane should show a correction that
arrives after settlement, is a harness / product question to be owned, proposed below, not decided here.

### 7.9 iPhone 17 en World gate: not executed a second time

- History: PASS on pull request #432's `d5bd6c87` (2026-12-08, the last run of the cell); FAIL on main `b8eab425` (P-TAP: no
  personal peek within 6 s after a tap; F1-RESOLVED NOT TESTED); CANCELLED on `3339a475` and `4855c0ca`, no macOS runner.
- On `4855c0ca` the two changes this cell would exercise are exercised elsewhere: the calm and the Personal cases on
  iPhone 17 ar (P-TAP and every Personal case PASS), and the English copy, the new capitalised chips included, on
  SE / 16e en (every case PASS except X-PAN-ZOOMED, §7.4). No World code differs between the en and ar cells.
- So an exception is supportable, as precedent allows (INTEL-RECOVERY's EX-2; CP2-A.1's 17 en CANCELLED), but the cell is
  NOT EXECUTED, not PASS: an iPhone-17-English-only defect cannot be ruled out by this evidence, and main's P-TAP failure
  on that cell has not been re-observed since.

### 7.10 Additions (APPROVED by the Product Owner, 2026-12-14; none is a PASS)

- **EX-T11-03 (c)** — iPhone 17 en World gate NOT EXECUTED on `3339a475` and `4855c0ca` (no runner); replaces the
  "must RUN on the next head" condition, with the condition that the cell runs on the first main run after the merge and
  its result is read then; (d) iPhone 17 ar S-EXPANDED and S-CONV-ENTRY FAIL after a Maestro timeout (`exit 124`), both
  PASS on `3339a475`, S-LAND expanding the same sheet in the same run (`QAN-BL-CI-04`).
- **EX-T11-05** — iOS Targeted Gate ITG-07 FAIL and the cases after it NOT TESTED: the ordering race of §7.8. ITG-07 …
  ITG-06 passed on `3339a475` with identical call, server and gate code.
- **Cancelled on `4855c0ca`, PASS on `3339a475`** with no file of theirs changed: the iOS Replay gate iPhone 17 ar, the
  export host tests and the iOS boot smoke. NOT EXECUTED on this head.
- **Owned:** the ITG-07 ordering assumption (§7.8) is admitted as `QAN-BL-CI-13` (`MEDIUM`, `OPEN — UNASSIGNED`).
- The re-run of five single jobs requested on `4855c0ca` was cancelled at the Product Owner's order before any job
  produced a result; nothing from it is used as evidence.

## 8. Merge and closure (2026-12-14)

- **Merge.** The Product Owner approved EX-T11-01 … EX-T11-05 and pull request #434 was squash-merged as `87219b70`. Its
  tree is identical to the reviewed head `4855c0ca` (`git rev-parse` of both trees: `e473c13b…`). Not deployed.
- **CI after the merge.** No re-run and no cycle (the Product Owner). The iPhone 17 en World gate cell, NOT EXECUTED on
  every Task 11 head, is read in the first ordinary future CI cycle that runs the World gate (`QAN-BL-CI-04`).
- **Backlog.** `QAN-BL-CI-13` admitted (165 items; 65 / 10 / 34 / 56 by status, 2 / 78 / 76 / 9 by severity); progress
  notes on `QAN-BL-CI-04`, `CI-06` and `CI-12` record the approvals. Every item Task 11 inherited keeps the disposition of
  its closure preparation (§5).
- **Security cleanup of the test environment** (no user data deleted; the Product Owner's database `pg/data` and every
  conversation, voice message and evidence file kept):
  - the inbound firewall rule "QANDEEL Task 11 iOS experience (temporary)" removed (elevated, approved by the Product
    Owner at the prompt); no listener remains on 8806, 8831, 8843 – 8845, 55610 or 55620;
  - the local signing secret of the experience stack rotated: every token minted for the iPhone (the paired IPAs'
    bearers) and every other locally minted token no longer verifies; the stack reads the new secret at its next start;
  - the test CA's and the TLS front's private keys deleted; the public certificates kept as evidence. The Product Owner
    removes the trusted root certificate "qandeel-task11-root" from the iPhone himself (Settings);
  - the experience stack, the TLS front, the database sampler and both PostgreSQL clusters are stopped; the synthetic
    verification cluster `pgv` is kept, stopped;
  - not touched: the Apple ID's own entries that iloader keeps in Windows Credential Manager (the Product Owner's
    account; iloader needs them to re-sign the app every 7 days); the Product Owner removes them if he wishes.
- **Lifecycle.** `CLOSED / MERGED` (BG-09). Next: `RECOVERY-01` FINAL CLOSURE, then `INTEL-SEMANTIC-REVIEW-01`, each
  only on the Product Owner's authorization. PRODUCTION RELEASE NOT AUTHORIZED.
