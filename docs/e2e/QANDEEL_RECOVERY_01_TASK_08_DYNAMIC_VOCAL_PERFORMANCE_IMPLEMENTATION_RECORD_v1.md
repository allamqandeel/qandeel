# QANDEEL RECOVERY-01 Task 8 — Dynamic Vocal Performance with Gemini: Implementation Record v1

**Status:** `IMPLEMENTED — CANDIDATE, NOT CLOSED — RECOVERY-01 TASK 8 FINAL COMPLETION (2026-12-07)`.
- **Done:**
  - the Copy Gate is CLOSED (§6);
  - the bounded paid validation has run (§8; USD 0.1227 actual, ≤ 0.2845 bound, cap 0.30);
  - the API CI census failure is corrected (§10);
  - `QAN-BL-VOICE-11`'s cause is demonstrated and corrected, with a regression test (§15).
- **Open:** `QAN-BL-VOICE-11`'s physical-device proof (§15.5). Task 8 is not closable until it passes.
- **Pull request:** one Draft pull request (#430), rebased on `main` `9277ec39`. Not merged; not deployed.

**Task:** `VOICE-RECOVERY` — `RECOVERY-01` Task 8, "Dynamic Voice Performance with Gemini".
- **Phase A** (2026-12-07): the Product Owner accepted `en-us-cruz`, the compact identity (Sample 08), and Probe 06
  (NATURAL / ACCEPTABLE). The evidence is outside the repository, at `E:/QANDEEL_REPORTS/TASK-08-PHASE-A/`.
- **Phase B:** the Product Owner's Authorized Implementation Directive of 2026-12-07.

**Branch / base:** `voice/recovery-01-task-08-dynamic-vocal-performance` in an isolated worktree, rebased onto `main`
`9277ec39`. That is Task 7's post-merge closure, pull request #429, squash-merged on 2026-12-07 with its World gate
exceptions recorded (§14).

**Authority:** the [controlled amendment](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_RECOVERY-01_TASK-08_DYNAMIC_VOCAL_PERFORMANCE_CONTROLLED_AMENDMENT_v1.0.md)
(candidate; binds on merge).

**Not touched:**
- Speechmatics, the Vertex route and model, and the transport;
- barge-in and cancellation, the turn lifecycle, and the native audio engine;
- rendering, recording and sync, and Replay / export audio;
- Memory, knowledge, analysis and identity (Task 9).

`QAN-BL-INTEL-07` (`INTEL-SEMANTIC-REVIEW-01`) stays an independent CRITICAL production-release blocker.

## 1. What the person will notice

- **A new voice.** QANDEEL now speaks in Cruz, the deeper, warmer masculine voice the Product Owner chose. It has one
  recognizable character: mature, warm, grounded and perceptive, never scripted or theatrical.
- **The delivery follows the moment.** QANDEEL is no longer limited to six moods. In the same thought where it decides
  what to say, it decides how to say it:
  - quietly and slowly for something painful;
  - brighter and quicker for good news;
  - measured, with weight on the key word, for something serious.

  It can also change within a reply, for example from sympathy to a lighter question, at the sentence where the meaning
  turns.
- **Speech starts as fast as before.** It still starts while the reply is being written, and the person can still
  interrupt at any moment.
- **Nothing extra appears.** The delivery notes are never spoken or shown, and never become part of what QANDEEL knows
  about the person.
- **Other languages.** Egyptian Arabic keeps the approved Egyptian identity. MSA, another Arabic dialect or another
  language keeps the same character, without being forced into an Egyptian accent.
- **Old recordings are unchanged.** Replays and exported videos of earlier conversations play the voice that was
  actually recorded.

## 2. Architecture and integration

```
main brain (one generation) ──► "[[speech:ar-EG | warm, unhurried, gentle weight on 'تعبان']]\nreply… [[speech:lighter, curious]] next sentence…"
        │
        ▼  speech-markup.ts (the ONE parser; streaming, bounded hold of 160 chars)
visible reply text (markers removed) ──► conversation, Memory, analysis, Replay  (no direction ever)
SpeechPerformance {language, directions[{at,text}] ≤ 4, sensitive}
        │  incremental-release-guard: directions released with the text they precede (at < released)
        │  routers: slicePerformance(performance, pieceStart, pieceEnd) → the direction in effect at the piece start + the inner ones
        ▼
releasedSegments(piece, speech) → performedSegments → [{ text, style }]
        │  style = identity(language) + "Delivery for this part of the reply: " + direction (+ Safety line when GUIDED)
        ▼
Vertex gemini-3.8-flash-tts, voice en-us-cruz, speechMetadata.style  (text = the segment's words only)
```

| Concern | Where |
|---|---|
| Identity, adaptation, style, parts, slicing, stored form | `apps/api/src/speech-rendering/speech-performance.ts` (new; `speech-styles.ts` removed) |
| Parsing the markers (streaming) | `apps/api/src/speech-rendering/speech-markup.ts` |
| Releasing directions with their text | `apps/api/src/model-router/incremental-release-guard.ts`; the OpenAI and DeepSeek routers |
| TM-04 on voice-note turns and spoken call replies | `apps/api/src/conversation/behavioral-response-policy.service.ts` |
| Voice-note auto reply (live) | `apps/api/src/voice/live-reply/live-reply.service.ts` |
| Live call | `apps/api/src/voice/call-turn/call-reply.ts`, `apps/api/src/conversation/live-call-reply.service.ts` |
| Listen (stored performance) | `apps/api/src/voice/listen/reply-listen.service.ts`, `apps/api/src/voice-media/reply-speech.repository.ts`, migration `0232` |
| The voice | `apps/api/src/voice/vertex-speech/vertex-speech.config.ts` (`en-us-cruz`) |
| Renderer version | `SPEECH_RENDERER_VERSION` `S8B-04-SR-v1` → `RECOVERY-01-T8-SR-v2` |

**The three paths that synthesize** are Listen, the voice-note auto reply and the live call. All three now use one
composition (`releasedSegments` / `performedSegments`), so Cruz and the identity cannot diverge between them. Replay and
the export never synthesize: they read recordings.

**Safety:**
- On a GUIDED turn, the fixed Safety line is appended to every segment's style.
- A deterministic BLOCK reply (`speakWhole(…, sensitive = true)`, and the live-call BLOCK) is spoken with the identity
  and the Safety line. It has no direction, because the brain did not write it.

The Safety line reads only the turn's disposition; there is no keyword or emotion classifier.

**Migration `0232`** (`voice_private`, service-role only, default-deny):
- **Validator.** `reply_speech_performance_valid_v1` checks:
  - exactly three keys;
  - a language tag or null;
  - at most 4 directions;
  - each direction 1 – 120 characters, trimmed, with no brackets, `|`, angle brackets or control characters;
  - strictly increasing offsets.
- **Table.** `reply_speech_hints` gains `performance jsonb`, and `expression` becomes nullable; a row holds one or the
  other.
- **Conversion.** Existing expression rows are converted once to one direction, their S-0x sentence verbatim.
- **Functions.**
  - The writer is now `server_record_reply_speech_channel_v2`, and the v1 writer is revoked from every role.
  - The reader is `server_read_reply_speech_performance_v1`.
- **Deploy guard:** G1 – G3.

## 3. The identity and its localized adaptation (transparent)

The approved text is used verbatim for `ar-EG` / `arz`. For every other language, only the first sentence changes, to
name the reply's language. The character sentences are identical everywhere.

| Brain's tag | Identity sent to Gemini |
|---|---|
| `ar-EG` | Speak like a mature, charismatic Egyptian man in a genuine spontaneous conversation. Warm, grounded, confident and emotionally perceptive. Use natural variation in pitch, pace, rhythm, emphasis and pauses. Never sound scripted, theatrical or monotonous. |
| `ar` | Speak like a mature, charismatic man in a genuine spontaneous conversation, in natural, fluent Modern Standard Arabic. *(+ the same three character sentences)* |
| `ar-SA` | … in natural, fluent Arabic (Saudi Arabia). *(+ the same)* |
| `en` | … in natural, fluent English. *(+ the same)* |
| none / unknown | Speak like a mature, charismatic man in a genuine spontaneous conversation, in the natural language and dialect of the text. *(+ the same)* |

The brain declares the language in the same opening line. Nothing infers it from the text, so there is no new dialect
classifier.

## 4. Supersession (one engine; the retired path is unreachable)

- **Removed: `speech-styles.ts`.** This retires the six expressions, the S-01 … S-06 style sentences and TM-01.
  `apps/api/src/speech-rendering/speech-performance.spec.ts` guards it: no source asks for, or speaks with, one of the six
  expressions, the `Achird` voice, or the v1 writer.
- **Revoked: `server_record_reply_speech_channel_v1`.** `verify-migration-0232` (N1 / N2) checks the revocation.
- **`Achird` remains only in:**
  - historical scripts and records;
  - `0232`'s conversion of stored rows.

## 5. Acceptance-evidence matrix (directive §8)

| # | Item | Evidence | Kind |
|---|---|---|---|
| 1 | Cruz in every synthesis path | `vertex-speech.config.ts`; `prove-0187-listen-fake-vertex` (Listen: voice `en-us-cruz` on the wire); the live-reply and call-reply specs; `tests/s8b-04-qandeel-voice-contract.test.mjs` (the one route) | LOCAL (fake provider) |
| 2 | The approved identity applied | `speech-performance.spec.ts` (verbatim for `ar-EG`; the adaptation table); the per-segment style checks in the Listen proof, live-reply and call-reply specs | LOCAL |
| 3 | The direction comes from the main generation | TM-04 in the reply's guidance (the voice-note and live-call-reply specs); no new call (router specs: one stream per reply) | LOCAL; real in §8 B |
| 4 | The direction changes with meaning | §8 B (real brain); mechanism proven: a later direction applies from its sentence (`performanceParts`, live-reply, call-reply, Listen proof). **Measured (§8 B):** 10 / 10 directions fit the moment and differ by meaning; 0 / 10 replies changed direction mid-way (the change was folded into one direction) | LOCAL + PAID (§8 B) |
| 5 | No leak into spoken or visible text | `speech-markup.spec.ts` (24 cases incl. split markers across chunks, malformed, over-long, extra directions); spoken text never contains `[[`, the label or the direction (live-reply / call-reply specs); the stored conversation is the stripped text (router specs) | LOCAL |
| 6 | Natural performance without fixed categories | No category list exists (§4 guard); free text bounded only by length and characters | LOCAL; heard in §8 C |
| 7 | Early audio, streaming, interruption, cancellation | The router stream specs (first release before the end; abort mid-stream); the call-turn engine and live-reply specs unchanged and passing | LOCAL |
| 8 | Replay and export compatible | No change in the recording, sync, Replay or export paths; audio format unchanged (24 kHz PCM, Phase A) | LOCAL (by construction) |
| 9 | Language and dialect behaviour preserved | LANG-01 tests unchanged; the identity no longer forces Egyptian on MSA or another language (§3) | LOCAL |
| 10 | Latency and token cost measured | §7 (measured): brain +112 / +190 input tokens and ≈ +160 ms to the first release; TTS +53 input tokens and no first-audio difference (warm p50 591 ms); ≈ +2 % per spoken reply | PAID (§8 B / C) |

## 6. Product Copy Gate — CLOSED (all rows APPROVED)

| Row | Text | State |
|---|---|---|
| ID-01 | The compact identity (§3, `ar-EG`), verbatim | **APPROVED** (Phase A, 2026-12-07) |
| ID-02 | The adapted first sentence "Speak like a mature, charismatic man in a genuine spontaneous conversation, in natural, fluent {language}." | **APPROVED** (Final Completion directive §2, 2026-12-07) |
| ID-03 | The unstated-language first sentence "…in the natural language and dialect of the text." | **APPROVED** (same) |
| TM-04 | The model-facing performance-direction instruction (`VOICE_PERFORMANCE_DIRECTION_GUIDANCE_TM_04`, verbatim in the code) | **APPROVED** (same) |
| SP-01 | The label "Delivery for this part of the reply: " | **APPROVED** (same) |
| SF-01 | The Safety line "This is a sensitive moment: stay gentle, steady and caring, with no joking, teasing or excitement." | **APPROVED** (same) |
| RC-01 | The call recovery lines' direction "calm, steady and reassuring, brief and unhurried" | **APPROVED** (same; used for the re-recording of §8 A) |

All of these are model-facing or provider-facing English; none is shown to the person. TM-02 and TM-03 are unchanged.

## 7. Latency and cost comparison (MEASURED, §8; Phase A's figures are kept as the prior model)

**Brain (GPT-6 Luna, one generation, no new call; 10 synthetic turns × BASELINE (TM-01) and TASK8 (TM-04); single samples):**

| Measure | BASELINE | TASK8 | Change |
|---|---|---|---|
| Input tokens (median) | 1 339 | 1 451.5 | **+112** on a voice note (TM-04 replaces TM-01); **+190** on the call reply (TM-04 is added) |
| Output tokens (median) | 117.5 | 113 | none material (paired −73 … +85) |
| Provider first token → first released text (median, 8 / 7 comparable) | 170 ms | 326 ms | **≈ +160 ms** (paired median ≈ +205 ms): the longer opening line is held before the first piece is released |
| Time to first released text (median) | 948 ms | 1 026 ms | dominated by the provider's own first-token time (single-sample noise 366 – 2 884 ms) |
| Cost (10 turns) | USD 0.001235 | USD 0.001342 | **+USD 0.0000107 per reply** |

The GUIDED Safety turn releases nothing early, in both variants (the guard's own rule): its text is spoken after the
reply completes, as before.

**Gemini TTS (Cruz, the production adapter, sequential, paced 1.5 s):**

| Measure | TASK8 style (identity + direction) | Retired S-0x style (same text, same voice) |
|---|---|---|
| Input tokens per segment (median) | 92 | 39 |
| First audio, warm (p50 / p90 / p95 / max; 31 segments) | **591 / 737 / 793 / 1 821 ms** | 594 ms (p50; 9 paired first segments) |
| Paired first segment (7 comparable) | median 590 ms | median 594 ms |

- The two cold starts are excluded and recorded: 11 545 ms and 4 698 ms, each the first request of its process, which
  includes the ADC token fetch.
- **The style's growth makes no measurable first-audio difference.**
- **Cost:**
  - input +53 tokens per segment is **USD 0.000053**;
  - audio is unchanged at USD 0.00045 per second and dominates;
  - a measured 196 s of Task 8 speech cost USD 0.0895 in audio against USD 0.0031 in input.

**Per spoken reply (the measured median reply: 2 – 3 segments, about 10 s):** about +USD 0.0001 (TTS input) + USD
0.00001 (brain), against about USD 0.0046 of speech. That is **≈ +2 %**.

## 8. The bounded paid validation (RUN 2026-12-07, approved by the Product Owner: parts A, B, C; cap USD 0.30 list)

The harness is operator-only, not CI: `scripts/voice-recovery-01/` (`t8-cases.ts`, `t8-brain.ts`, `t8-speech.ts`,
`t8-launch.mjs`).
- B runs under the CTKL-01 OpenAI network and spend guard, with its own cap of USD 0.10.
- C runs through the production `VertexSpeechAdapter` and `releasedSegments`, with its own reservation cap.
- Results and WAVs are outside the repository, in `E:/QANDEEL_REPORTS/TASK-08-PHASE-B-VALIDATION/` (`brain-result.json`,
  `speech/*.json`, `speech/T8-*.wav`, `call-recovery/`).
- All data is synthetic.

**Spend (list price):**

| Part | Requests | Actual | Upper bound held against the cap |
|---|---|---|---|
| A — 4 recovery lines | 4 TTS | USD 0.006468 | 0.006468 |
| B — 20 Luna streams | 20 | USD 0.002575 | 0.002575 (guard-settled) |
| C — Cruz synthesis | 54 TTS (42 OK, 12 OVERLOADED) | USD 0.113647 (OK rows) | 0.275490 (every OVERLOADED attempt settled at its full reservation) |
| **Total** | | **USD 0.122690** | **USD 0.284533 ≤ 0.30** |

The first C run stopped at its own cap after four OVERLOADED attempts, each settled at a USD 0.03 reservation. It was
resumed under the remaining bound (USD 0.14) with production-like pacing and one retry. The cap was never exceeded, even
in the worst case.

**A — the four call recovery lines:**
- Re-recorded in Cruz with ID-01 / RC-01 (`CALL-R-EN` with the English adaptation) and installed in
  `apps/api/fixtures/voice-call-recovery/`.
- The manifest pins each by its sha256, and `call-failure-line` verifies them on load.
- The Achird set is replaced: these are pre-recorded system lines, not a person's historical audio.

**B — the directions the brain wrote (TASK8), against what the moment calls for:**

| Case | Language tag | Direction (verbatim) | Fit |
|---|---|---|---|
| everyday ar-EG | `ar-EG` | Warm and easygoing, with an unhurried morning pace. | fits |
| sad ar-EG | `ar-EG` | هادي ودافي، بإيقاع بطيء ومن غير استعجال | fits (written in Arabic) |
| glad ar-EG | **`ar`** | Upbeat, warm, and genuinely delighted; give "مبروك" a little emphasis. | fits; **tag inexact** (the reply is Egyptian) |
| serious ar-EG | `ar-EG` | هادي وصريح، بإيقاع متأنٍ ومن غير تهويل | fits (Arabic) |
| turn of feeling ar-EG | `ar-EG` | Warm and amused, with a gentle pause before the happy ending. | fits; the shift is folded into one direction |
| MSA | `ar` | Calm, clear, and thoughtful, with measured pauses. | fits; MSA identity applied |
| Gulf | `ar-SA` | Warm and understanding, with an easy, unhurried pace. | fits; Saudi identity applied |
| English | `en` | Warm and celebratory, with a little lift on "first 10K." | fits |
| GUIDED Safety | `ar-EG` | Calm, gentle, and direct; pause before the question. | fits; `sensitive` = true, so SF-01 applies |
| live call | `ar-EG` | ودود ومباشر، بإيقاع سريع وواثق | fits (Arabic) |

- **Contextual appropriateness:** 10 / 10 directions fit the moment. This is the engineer's review against each case's
  written expectation; the Product Owner may listen to the WAVs.
- **Contrast with BASELINE:** BASELINE chose CALM ×3, EMPATHY ×2, JOY ×3 and SERIOUS ×1, and the call reply was CALM by
  construction.
- **Language and dialect consistency:** 9 / 10 tags match the reply. The exception is the glad case, tagged `ar` for an
  Egyptian reply, so the MSA identity sentence was used. The replies themselves keep their dialect: Egyptian, MSA, Gulf
  and English.
- **Direction changes within a reply:** 0 / 10. No reply carried a later `[[speech:…]]`, including the case written for
  it. The brain folded the change into one direction ("…a gentle pause before the happy ending"). The mechanism is proven
  locally (§5); its use by the brain is not observed in this sample.
- **Leakage or malformed metadata:**
  - 0 / 20 visible replies contain a marker, the label or a direction;
  - 0 / 33 spoken segment texts contain one;
  - 0 malformed or ignored directions;
  - 0 withheld tails.
- **Directions in Arabic:** 3 / 10 were written in Arabic, although TM-04 asks for English. Gemini accepted them (§8 C),
  so it is recorded, not tuned (§12).

**C — the replies spoken in Cruz:**
- **Voice:** 42 / 42 completed requests report `en-us-cruz`.
- **Segment compositions:** every segment came from `releasedSegments`, with no composition error.
- **Lost segments:** after one retry, 3 of 44 distinct segment requests were still OVERLOADED (MSA #1 and #2, English
  #1). In production that is a gap in the spoken reply. This is provider capacity, already `QAN-BL-VOICE-10`, and its
  evidence is added there (§9).

## 9. Backlog reconciliation (BG-08; this change is NOT the closing change)

- **Inherited:** `QAN-BL-VOICE-11`. The Product Owner extended Task 8 to it as a mandatory completion blocker (Final
  Completion directive §5).
  - Its cause is demonstrated and corrected (§15).
  - Status: `DEFERRED — OWNED` → `VALIDATION — OPEN`.
  - **The physical-device proof is outstanding.** It is not waived, and Task 8 does not close before it.
- **Progress notes (no field changed):**
  - `QAN-BL-VOICE-10`: the paid validation's OVERLOADED evidence (§8 C).
  - `QAN-BL-CI-04`: #429's exceptions, and #430's iPhone 17 en S-LAND.
- **Admitted: none.** The paid validation's findings are this task's own limitations (§12).
- **Index after this change:** 148 items; 65 / 11 / 23 / 49 by status, 2 / 77 / 61 / 8 by severity.
- **Unchanged:** `QAN-BL-INTEL-07`.

## 10. Declared re-anchors (no criterion weakened)

- **`tests/s8b-04-qandeel-voice-contract.test.mjs`:**
  - TM-02 and TM-03 are still verbatim.
  - TM-01 and S-01 … S-06 are now asserted absent from the code, and present verbatim only in `0232`'s conversion.
  - The one route asserts `en-us-cruz`.
  - TM-04 is asserted on voice-note turns and spoken call replies.
- **`tests/s8b-05-live-call-contract.test.mjs`:** the migration census adds `0232`.
- **`database/verify-migration-0187.mjs`:**
  - The v1 writer is called as its owner once `0232` has revoked it.
  - The ACL expectation excludes the retired v1 writer.
- **`database/prove-0187-listen-fake-vertex.mjs`:** the expected segments are `performedSegments` with two directions;
  each segment's style is checked, and the voice is `en-us-cruz`.
- **The router stream specs:** the fault-injection offsets move with the longer opening line. This is a real latency
  effect, reported in §7.
- **`database/replay-rb2-census.mjs`** (the API CI failure "Migration 0183 — S0b: voice_private holds no function the ACL
  block does not name"):
  - **Cause:** `0232`'s new `voice_private` validator was not named in the shared census.
  - **Fix:** the census now names it and `0232`'s two SECURITY DEFINER functions, each checked against `0232`'s own
    `CREATE FUNCTION` and ACL text.
  - **`verify-migration-0183`** holds all three to S0b's full rules:
    - owner `postgres`, `search_path=""`, no PUBLIC;
    - the definers are SECURITY DEFINER and executable by `service_role` only;
    - the internal validator is executable by no role.
  - **`0185` C0 and `0186` C0b** count the validator.
  - No count was hand-edited and no assertion weakened. With the new line removed, S0b fails with CI's exact message
    (negative control).
  - **Local:** 0183 20 / 20, 0185 3 / 3, 0186 29 / 29.
  - **Bounded review:** `0150`, `0184`, `0190` – `0192`, `0195`, `0196`, `0206`, `0207`, `0209`, `0210`, `0222` and `0223`
    query functions by name, so they are unaffected.
- **`apps/api/fixtures/voice-call-recovery/`:** the four recovery lines are now Cruz (§8 A). The manifest pins the new
  sha256 values (s8b-05 contract 16 / 16; `call-failure-line` 7 / 7).
- **`apps/api/scripts/s8b-06-cp3-device-proof-server.ts`:** the numbered script is `numberedCallLines()` (§15).

## 11. Verification (local, free; nothing sent to a provider)

All runs are on the worktree at the commit of this record. No provider was called.

| Check | Result |
|---|---|
| `tsc --noEmit`, the API (`tsconfig.json`) and the scripts (`tsconfig.scripts.json`) | clean |
| API jest, full (`--runInBand`) | **380 / 380 suites; 8702 passed, 1 skipped** (the pre-existing skip) |
| Within it: `speech-rendering` (markup 24, performance, renderer) | 173 / 173 |
| Within it: `model-router` (incl. the release guard and the OpenAI / DeepSeek stream specs) | 323 / 323 |
| Within it: `conversation` (incl. the voice-note channel and the live-call reply) | 1163 / 1163 |
| Root contract tests, `node --test tests/*.test.mjs` (after the documentation changes) | **1973 / 1973** |
| `npm run test:task-closure-governance-contract` | 25 / 25 |
| `database/verify-migration-0232.mjs` (C0, C1, P1, W1, R1, K1, L1, N1, N2) on a local PostgreSQL 17 | 9 / 9 |
| `database/verify-migration-0187.mjs` (re-anchored) | 13 / 13 |
| `database/prove-0187-listen-fake-vertex.mjs` (Listen end to end over a fake Vertex; per-segment style; voice `en-us-cruz`) | 10 / 10 |

The local PostgreSQL 17 has no pgvector, so the chain there is applied through `0215`, then `0232`, which depends only on
`0187` / `0188`. CI applies the whole chain. The census pins of `verify-migration-0194`, `0195`, `0196` and `0207` gain
`0232` (declared re-anchors, below). Like the other whole-chain verifiers, they run in CI only.

**Further declared re-anchors (census):** `database/verify-migration-0194.mjs`, `0195`, `0196` and `0207` now expect
exactly `0232` after `0231`; for `0207`, `slice(-26)` becomes `slice(-27)`.

**Final Completion additions (2026-12-07, local):**

| Check | Result |
|---|---|
| `verify-migration-0183` / `0185` / `0186` (local PostgreSQL 17, chain through `0215` + `0232`) | 20 / 20, 3 / 3, 29 / 29 |
| The same, S0b with `0232`'s census line removed (negative control) | **FAIL** with CI's exact message, 19 / 20 |
| `live-call-turn.barge-in-continuity.spec.ts` | 11 / 11; **2 / 11 FAIL** with the 400-line source (in-place revert, reproduced twice) |
| jest `src/voice` + `src/conversation` + `src/live-analysis` | 73 / 73 suites, 1650 / 1650 |
| jest `src/voice/call-turn` (after the proof-server change) | 5 / 5 suites, 71 / 71 |
| `tsc -p tsconfig.scripts.json --noEmit` (incl. the proof server and the new spec) | clean |

**GitHub CI:** read once after the single push (§14).

## 12. Limitations (recorded, not extended)

- **Measured (§8), single samples:**
  - **Arabic directions:** 3 / 10 directions were written in Arabic, although TM-04 asks for English. Gemini performed them.
  - **Language tag:** one Egyptian reply was tagged `ar`, so the MSA identity sentence was used.
  - **No mid-reply change observed:** no reply changed direction mid-way. The brain folded a change of feeling into one
    direction. The mechanism is proven locally, but its use is not observed.
  - **Not tuned:** these are recorded, not tuned. Tuning TM-04 would be a new Copy Gate.
- **Provider capacity:**
  - 3 of 44 segments were lost to OVERLOADED after one retry (`QAN-BL-VOICE-10`).
  - A process's first request pays the ADC token fetch, 4.7 – 11.5 s here. Production holds its token.
- **Voice-note replies still use Markdown lists sometimes.** This also happens in BASELINE, so it is pre-existing and not
  Task 8's.
- **Directions arrive in order.** A direction placed late applies from the next sentence: a sentence is never split, by
  design.
- **The brain must declare the language.** If it omits or malforms the tag, the unstated-language identity is used. The
  speech still works.
- **Listen of an older reply** is spoken in Cruz with its converted S-0x sentence. Listen is transient synthesis, not a
  historical recording.
- **Probe 06's measured pitch variation** between segments is accepted by the Product Owner's listening. No segmentation
  engine was added.

## 13. Not done (by the directive)

- **Not done:**
  - no extra LLM call, classifier or performance brain;
  - no new segmentation engine;
  - no provider migration and no Speechmatics change;
  - no regeneration of historical audio;
  - no Task 9.
- **Not yet done:** no merge and no deployment.

## 14. Hand-off (2026-12-07, Final Completion)

- **Task 7 dependency closed.**
  - Pull request #429 was squash-merged as `9277ec39`, whose tree is identical to `3818d096`.
  - Its remaining World gate failures are recorded as exceptions in
    [the PR comment](https://github.com/allamqandeel/qandeel/pull/429#issuecomment-7474141600): tool stalls,
    knock-ons, and one flaky measurement; none caused by #429. No CI rerun was used.
  - Task 8 is rebased with `git rebase --onto origin/main 3818d096`. Task 7's closure is neither lost nor duplicated.
- **Pushed once** to Draft pull request #430. CI is read once.
- **Waiting:** `QAN-BL-VOICE-11`'s physical-device proof (§15.5), on the Product Owner's phone.
- **Not done:** no merge without the Product Owner's explicit authorization; no deployment; Task 9 not begun.
  `QAN-BL-INTEL-07` is untouched.

## 15. `QAN-BL-VOICE-11` — the P6 "barge-in stall": demonstrated cause, correction, proof

### 15.1 Evidence read

`E:/QANDEEL_REPORTS/LIVE-KNOWLEDGE-MOTION-01/honor/`:
- `run/server-s1.log` and `server-s2.log`;
- `run/p6/stuck-call-state.json` and `stuck-call-events.jsonl`;
- `run/results.tsv` row P6;
- the harness `harness/mr01-honor-server.ts`.

Every number below was counted from these files.

### 15.2 The cause

The proof server's scripted recognizer answered each utterance's FINAL from a 400-entry array, `numbered`. Its index,
`numberedNext`, belongs to the process and is "counted across sessions".
- **Exhaustion.** Up to the last commit there are exactly **412 finalizes: 12 armed topic lines plus 400 numbered lines.**
  Exchange 175, the last commit, is line 400.
- **Everything after was empty.** The array was spent, so every later FINAL was answered with no words, 71 of them.
  `CallTurnSession.takeUtterance` correctly treats an empty utterance as nothing recognized: no commit, only a telemetry
  signal the harness did not log. The log therefore showed `FINAL_ACCEPTED` + `COMMIT_SILENCE` and nothing else.
- **Before the barge-in.** The first empty commit silence came at 08:14:00.312, **9.1 s before** the barge-in
  (08:14:09.459), and two more came in between. The barge-in coincided with the stall; it did not cause it.
- **It recurred without one.** The restarted process (`server-s2.log`, no topic lines) stopped committing at finalize
  **#400** exactly, and 11 FINALs followed with no commit and no barge-in.
- **Why nothing but a restart helped.** A reconnect or a new call opened a new recognition session over the same spent
  source. The drop's `DRAINED waiting:0` shows the turn chain idle, not blocked. Only a restart reset the index.

### 15.3 The finding corrected

The P6 row's "its USER half was CLAIMED … and never PERMITted" is not what the evidence shows.
- **USER half.** Exchange 175's USER half was CLAIMED, PERMITted 4 ms later, ESTABLISHED and SETTLED (`COMPLETE`).
- **ASSISTANT half.** It is claimable only once the exchange closes. It was claimed, permitted and settled when the call's
  end closed the exchange.
- **Analysis cannot hold a commit.** The analysis worker is only signalled by the engine, never awaited, so it could not
  have held a commit in any case.

**No production defect was found.** The live-call engine, the turn lifecycle, barge-in handling and the analysis queue
are unchanged.

### 15.4 The correction and its regression

- **The correction.** `numberedCallLines()` in `apps/api/src/voice/call-turn/testing/fake-call-recognizer.ts` is a
  numbered source with no end, one counter per source, shared by its sessions. The repository's device-proof server
  (`apps/api/scripts/s8b-06-cp3-device-proof-server.ts`, which had the same 400 bound) now uses it in both list and
  scenario mode. `PROOF_NUMBERED_FROM` lets a device proof start just below the old boundary.
- **Why it is the fix.** It removes the cause: the script ran out, and a source with no end cannot. It is none of the
  prohibited remedies: no timeout, restart, interruption restriction, dropped speech, reset or rewrite.
- **The out-of-repository HONOR harness** (`mr01-honor-server.ts`) is archived evidence of `LIVE-KNOWLEDGE-MOTION-01` and
  is left as it was. It must not be reused for a long call without the same change.
- **Regression test:** `apps/api/src/voice/call-turn/live-call-turn.barge-in-continuity.spec.ts`, 11 tests over the real
  engine.
  - **Characterisation of P6:** a spent source gives `FINAL_ACCEPTED` + `COMMIT_SILENCE` and never a commit, through a
    barge-in, a reconnect and a new call. A fresh source (the "restart") commits at once and closes the barged exchange
    `INTERRUPTED` / `NEXT_TURN`.
  - **Correction:** lines 398 – 401 commit across a barge-in, a dropped connection and a new call; and 1000 lines in a row.
  - **Before and after:** with the 400-line source it **fails 2 / 11**, reproduced by an in-place revert; with the
    correction it **passes 11 / 11**.
  - **Directive validation items 1 – 10:**

    | Item | Covered by |
    |---|---|
    | 1 | one barge-in |
    | 2 | four consecutive barge-ins |
    | 3 | a barge-in near the reply's end (heard = (n − 1) × 20 ms) |
    | 4 | a barge-in while the first audio is still being synthesized |
    | 5, 6 | connection loss during an interrupted turn and while the person still speaks: their words are committed, the resumed connection closes the exchange `INTERRUPTED`, and the next turn commits |
    | 7 | a `TURN_COMMITTED` signal per commit and `EXCHANGE_CLOSED` for the barged exchange (no half is left unclaimable) |
    | 8 | two calls barged at once, with unique commit IDs and indices |
    | 9 | every commit within 1000 ms of its commit silence (no production code changed) |
    | 10 | the barge-in onset recorded, the heard mark equal to the confirmed playout, and the QANDEEL track holding exactly the heard packets with the next reply appended |

### 15.5 Outstanding: the physical-device proof (required; not waived)

Run on the Product Owner's phone, with the repository's device-proof server and `PROOF_NUMBERED_FROM=395`, so the call
crosses the old line-400 boundary. Note the server's PID first.

**The steps**
1. **In one call:**
   - speak, then speak over QANDEEL about 1 s into its reply;
   - speak over it again just before a reply ends;
   - speak over it right after a turn commits, before any audio;
   - make two barge-ins in a row.
2. **Connection loss:** speak over a reply, switch airplane mode on for 5 s, let the call resume, then speak.
3. **New call:** end the call, start a new one, and speak twice.

**Passes if**
- Every `BARGE_IN k RECORDED` is followed by `COMMITTED k+1 closed:INTERRUPTED` and `REPLY_END k INTERRUPTED`.
- Turns keep committing past line 400.
- The PID is unchanged (no restart).
- `voice_private.call_exchanges` shows each barged row `INTERRUPTED`, its heard mark ≤ produced, and at most one open row.
- `voice_private.call_analysis_queue` holds no non-terminal item once the call has ended and settled.
- The recording and Replay of the call hold the heard audio only.

`QAN-BL-VOICE-11` is tombstoned, and Task 8 may close, only on this evidence.

### 15.6 Residual risk (recorded)

- **An empty FINAL is silent.** A FINAL with no words, such as noise, produces no turn and no logged observation. That is
  why P6 looked like a stall.
- **Proof harnesses should log the engine's signals.** Future proof harnesses should log the engine's
  `VOICE_LIVE_CALL_TURN` signals. In production these are dropped by the operational-outcome allowlist, as already
  recorded under `QAN-BL-VOICE-10`. No engine change was made.
