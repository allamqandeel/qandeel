# QANDEEL RECOVERY-01 Task 8 — Dynamic Vocal Performance: Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (RECOVERY-01 Task 8 Phase B, Authorized
Implementation Directive, and the Final Completion & Critical Call Continuity Directive, 2026-12-07) — NOT MERGED — NOT
EFFECTIVE`.
It binds only when the Task 8 pull request merges on the Product Owner's explicit authorization. Until then, the provisions
it names stay in force as written.

**Task:** `VOICE-RECOVERY` — `RECOVERY-01` Task 8, "Dynamic Voice Performance with Gemini". **Implementation and evidence:**
the [Task 8 implementation record](../../../e2e/QANDEEL_RECOVERY_01_TASK_08_DYNAMIC_VOCAL_PERFORMANCE_IMPLEMENTATION_RECORD_v1.md).

**Phase A (2026-12-07, outside the repository, `E:/QANDEEL_REPORTS/TASK-08-PHASE-A/`):** the Product Owner listened to the
samples and approved two things. The first is the Gemini TTS voice `en-us-cruz`. The second is the compact identity
(Sample 08). Probe 06 (segment continuity) was rated NATURAL / ACCEPTABLE. The Gemini model and route are kept.

---

## 1. What this amendment supersedes

| Provision | Was | Now |
|---|---|---|
| [S8B-04 record](../../../e2e/QANDEEL_S8B_04_QANDEEL_VOICE_IMPLEMENTATION_RECORD_v1.md) §2.1 TM-01 (the delivery line) and §2.2 S-01 … S-06 (the six style sentences), with the six expressions CALM / JOY / PLAYFUL / SURPRISE / EMPATHY / SERIOUS | The brain picked one of six expressions per reply. Each expression mapped to a fixed style sentence. | **Retired.** There is no fixed list of emotions. The brain writes its own performance direction in the same generation (§3). The rows stay APPROVED history in the S8B-04 record and are in no code path. |
| [VA-11R](QANDEEL_S8B-04_VA-11R_TTS_ABUSE_MONITORING_CONTROLLED_AMENDMENT_v1.0.md) — the voice `Achird` | `gemini-3.8-flash-tts`, voice `Achird` only | `gemini-3.8-flash-tts`, voice **`en-us-cruz`** only. Everything else in VA-11R is unchanged: the route, location `global`, ADC, the closed request body, no key and no fallback. |
| S8B-05: a live-call reply is spoken CALM | A spoken call reply had no expression and was always CALM. | A spoken call reply carries the brain's direction like a voice-note reply (TM-02, then TM-04). |

Nothing else in S8B-04, S8B-05, S8B-06 or the [Voice Runtime Contract](../../../voice-runtime-v1.md) changes.

## 2. The identity (APPROVED, Phase A)

> Speak like a mature, charismatic Egyptian man in a genuine spontaneous conversation. Warm, grounded, confident and
> emotionally perceptive. Use natural variation in pitch, pace, rhythm, emphasis and pauses. Never sound scripted,
> theatrical or monotonous.

This text is the reference identity for Egyptian Arabic, used verbatim. For any other language or dialect, **only the first
(linguistic) sentence is adapted**. The character sentences stay verbatim, and the speaker is not forced into Egyptian
Arabic (LANG-01).

| The reply's language (from the brain's tag) | First sentence |
|---|---|
| `ar-EG`, `arz` | *verbatim* — "…a mature, charismatic Egyptian man…" |
| `ar` | "Speak like a mature, charismatic man in a genuine spontaneous conversation, in natural, fluent Modern Standard Arabic." |
| another tag (`ar-SA`, `ar-LB`, `en`, `fr` …) | the same sentence, naming the language in English (`Intl.DisplayNames`), e.g. "Arabic (Saudi Arabia)", "English" |
| none, malformed or unnamed | "…in the natural language and dialect of the text." |

The adaptation sentences are Copy Gate rows ID-02 and ID-03, **APPROVED** by the Product Owner on 2026-12-07 (record §6).

## 3. The performance direction (one generation, no second brain)

- **Same generation.** The main brain writes the direction in the same generation as the reply. There is no extra LLM call,
  no classifier, no keyword rule and no performance brain.
- **Form.** The reply opens with `[[speech:LANG | DIRECTION]]`. A later `[[speech:DIRECTION]]` may stand before the sentence
  where the delivery really changes (at most three times).
- **Bounds.**
  - At most 4 directions.
  - Each direction is at most 120 characters, in English.
  - A direction contains no brackets, `|`, angle brackets or control characters.
  - Anything malformed is not applied. The reply is still spoken, with the identity alone.
- **Coverage.** A direction applies from the sentence where it stands until the next one. A sentence is never split
  between two deliveries.
- **Streaming.** Each released piece and the tail carry only the direction in effect at their start plus the ones inside
  them. A short segment never receives a whole-reply arc. No extra round trip is added, and early audio is kept.
- **Safety.** On a GUIDED turn, and on a deterministic BLOCK reply, one fixed line is added. It reads only the turn's
  disposition and never rewrites the direction.
- **Composition.** The style sent to the provider is: identity, then `Delivery for this part of the reply: <direction>`,
  then the Safety line when the turn is sensitive. It goes in `speechMetadata.style` only.
- **Separation.** The one parser removes every marker before anything else sees the reply. The direction never reaches:
  - the visible reply, the spoken text or the stored conversation;
  - Memory, knowledge, analysis or Replay.

  Only for Listen is it kept, in the speech-only store `voice_private.reply_speech_hints.performance` (migration `0232`),
  which is service-role only and default-deny.

The model-facing instruction is **TM-04** (record §6, APPROVED 2026-12-07; SP-01, SF-01 and RC-01 likewise). It replaces TM-01 on a voice-note turn and is added after
TM-02 on a spoken call reply.

## 4. Historical authenticity

- **Recordings are never regenerated.** Replay and the exported video play the recorded audio as stored, and nothing is
  re-synthesized in Cruz.
- **Older Listen rows.** A stored S8B-04 expression row is converted once by `0232` into a performance with one direction:
  the expression's approved S-0x sentence, verbatim. Listen is transient synthesis, not a recording. Listening to an older
  reply after this change speaks it in Cruz with that sentence as the direction.
- **Call recovery lines.** The pre-recorded lines (`apps/api/fixtures/voice-call-recovery/`) are re-recorded in Cruz
  with ID-01 / RC-01 under the Product Owner's approval (2026-12-07; record §8 A), pinned by sha256. They are system
  lines, not a person's historical audio.

- **Call continuity (`QAN-BL-VOICE-11`, extended into Task 8 by the Product Owner).** The demonstrated cause was the
  proof harness's finite scripted recognizer, not the engine (record §15). This amendment changes no turn lifecycle,
  barge-in, timeout or interruption rule. The physical-device proof passed on the Product Owner's HONOR (record §15.5),
  and the item is tombstoned.

## 5. Unchanged

- **Providers and routes:** Speechmatics, the Vertex route and model, and the transport.
- **Turn handling:** barge-in, cancellation, the incremental release guard's ordering, the turn lifecycle (S8B-05) and
  the native audio engine (S8B-06).
- **Rendering and Replay:** rendering, recording and sync, and Replay / export audio.
- **Release blocker:** `QAN-BL-INTEL-07` (`INTEL-SEMANTIC-REVIEW-01`) stays an independent CRITICAL production-release
  blocker.
