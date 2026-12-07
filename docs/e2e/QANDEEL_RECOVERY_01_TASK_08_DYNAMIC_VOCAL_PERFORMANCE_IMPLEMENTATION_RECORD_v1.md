# QANDEEL RECOVERY-01 Task 8 — Dynamic Vocal Performance with Gemini: Implementation Record v1

**Status:** `IMPLEMENTED — CANDIDATE, NOT CLOSED — RECOVERY-01 TASK 8 PHASE B (2026-12-07): the code, the migration
0232 and the free verification are done on one branch. Open: the bounded paid validation (§8, NOT RUN, awaiting the
Product Owner's approval); the Copy Gate (§6, PROPOSED rows); the disposition of QAN-BL-VOICE-11 (§9). One Draft pull
request; GitHub CI started at hand-off and not yet read; not merged; not deployed.`

**Task:** `VOICE-RECOVERY` — `RECOVERY-01` Task 8, "Dynamic Voice Performance with Gemini".
- **Phase A** (2026-12-07): the Product Owner accepted `en-us-cruz`, the compact identity (Sample 08), and Probe 06
  (NATURAL / ACCEPTABLE). The evidence is outside the repository, at `E:/QANDEEL_REPORTS/TASK-08-PHASE-A/`.
- **Phase B:** the Product Owner's Authorized Implementation Directive of 2026-12-07.

**Branch / base:** `voice/recovery-01-task-08-dynamic-vocal-performance` in an isolated worktree. The base is `3818d096`,
the head of Task 7's post-merge closure (pull request #429, still open at this writing), over `main` `a0e263a3`. It is
rebased onto `main` when #429 merges.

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
  - the installed call recovery fixtures, until they are re-recorded (§8 A);
  - `0232`'s conversion of stored rows.

## 5. Acceptance-evidence matrix (directive §8)

| # | Item | Evidence | Kind |
|---|---|---|---|
| 1 | Cruz in every synthesis path | `vertex-speech.config.ts`; `prove-0187-listen-fake-vertex` (Listen: voice `en-us-cruz` on the wire); the live-reply and call-reply specs; `tests/s8b-04-qandeel-voice-contract.test.mjs` (the one route) | LOCAL (fake provider) |
| 2 | The approved identity applied | `speech-performance.spec.ts` (verbatim for `ar-EG`; the adaptation table); the per-segment style checks in the Listen proof, live-reply and call-reply specs | LOCAL |
| 3 | The direction comes from the main generation | TM-04 in the reply's guidance (the voice-note and live-call-reply specs); no new call (router specs: one stream per reply) | LOCAL; real in §8 B |
| 4 | The direction changes with meaning | §8 B (real brain); mechanism proven: a later direction applies from its sentence (`performanceParts`, live-reply, call-reply, Listen proof) | **PENDING (paid)** |
| 5 | No leak into spoken or visible text | `speech-markup.spec.ts` (24 cases incl. split markers across chunks, malformed, over-long, extra directions); spoken text never contains `[[`, the label or the direction (live-reply / call-reply specs); the stored conversation is the stripped text (router specs) | LOCAL |
| 6 | Natural performance without fixed categories | No category list exists (§4 guard); free text bounded only by length and characters | LOCAL; heard in §8 C |
| 7 | Early audio, streaming, interruption, cancellation | The router stream specs (first release before the end; abort mid-stream); the call-turn engine and live-reply specs unchanged and passing | LOCAL |
| 8 | Replay and export compatible | No change in the recording, sync, Replay or export paths; audio format unchanged (24 kHz PCM, Phase A) | LOCAL (by construction) |
| 9 | Language and dialect behaviour preserved | LANG-01 tests unchanged; the identity no longer forces Egyptian on MSA or another language (§3) | LOCAL |
| 10 | Latency and token cost measured | §7 (modelled from Phase A's real measurements); the measured comparison is §8 B / C | **PENDING (paid)** |

## 6. Product Copy Gate

| Row | Text | State |
|---|---|---|
| ID-01 | The compact identity (§3, `ar-EG`), verbatim | **APPROVED** (Phase A, 2026-12-07) |
| ID-02 | The adapted first sentence "Speak like a mature, charismatic man in a genuine spontaneous conversation, in natural, fluent {language}." | PROPOSED |
| ID-03 | The unstated-language first sentence "…in the natural language and dialect of the text." | PROPOSED |
| TM-04 | The model-facing performance-direction instruction (`VOICE_PERFORMANCE_DIRECTION_GUIDANCE_TM_04`, verbatim in the code) | PROPOSED |
| SP-01 | The label "Delivery for this part of the reply: " | PROPOSED |
| SF-01 | The Safety line "This is a sensitive moment: stay gentle, steady and caring, with no joking, teasing or excitement." | PROPOSED |
| RC-01 | The call recovery lines' direction "calm, steady and reassuring, brief and unhurried" (used only when they are re-recorded) | PROPOSED |

All of these are model-facing or provider-facing English; none is shown to the person. TM-02 and TM-03 are unchanged.

## 7. Latency and cost comparison (modelled from real Phase A measurements; to be confirmed by §8)

**Brain (one generation, no new call):**
- **Opening line.** It grows from `[[speech:JOY]]` (about 5 tokens) to `[[speech:ar-EG | <≤ 12 words>]]` (about 20 – 30
  tokens). Later directions add about 10 – 15 tokens each, and only when the brain writes them.
- **Effect on the first release.** The first spoken piece is released after the opening line, so it moves later by
  roughly that many output tokens. The modelled estimate is +0.1 to +0.4 s; §8 B measures it.
- **Instruction size.** TM-04 is about 190 input tokens (about 840 characters), against TM-01's about 80 (about 340 characters).
- **Cost.** At GPT-6 Luna's prices (USD 0.10 per 1M input, 0.50 per 1M output), this is under USD 0.00005 per reply.

**Gemini TTS (per segment, Phase A real measurements, `en-us-cruz`):**

| Style | Input tokens | First audio |
|---|---|---|
| None (Sample 07) | 36 | 495 ms |
| Compact identity (Sample 08) | 81 | 530 ms |
| Identity + long performance prompt (Samples 02 – 05) | 245 – 262 | 560 – 740 ms |

- **Expected new style.** Identity, label and a direction of at most 12 words is about 100 – 115 input tokens per
  segment. That falls between Samples 08 and 02 – 05, so the expected first-audio change is within tens of milliseconds.
- **Cost.**
  - Input is USD 1 per 1M tokens: about USD 0.0001 per segment.
  - Audio is USD 18 per 1M tokens at 25 tokens per second: USD 0.00045 per second of speech. This is unchanged and
    dominates.
  - A 10-second reply in 3 segments costs about USD 0.0045 in audio plus about USD 0.0003 in input. That is about +5 %
    against a short S-0x style.

## 8. The bounded paid validation plan (NOT RUN — awaiting the Product Owner's approval)

All data is synthetic, with no personal data. The production code path is used. The cap is **USD 0.30 at list price,
retries included**; the run stops on the cap or on any failure class it does not expect.

| Part | What | Calls | Estimate (list) |
|---|---|---|---|
| A | Re-record the 4 call recovery lines in Cruz (`record-call-recovery-lines.ts`, RC-01) and install them | 4 TTS | ≈ USD 0.01 |
| B | 10 synthetic voice turns (ar-EG everyday, sad, glad, serious, a mid-reply turn of feeling, MSA, ar-SA, en, a GUIDED Safety turn, a short live-call reply), each through the real reply router with TM-01 (baseline) and TM-04: directions written, their change with meaning, no leak, time to first release, output tokens | 20 Luna streams | ≈ USD 0.02 |
| C | Each TM-04 reply of B synthesized through `releasedSegments` → Vertex `en-us-cruz`: first audio per segment, input / audio tokens; the 10 first segments also with the retired S-0x style for the latency comparison only (not a listening exercise) | ≈ 40 TTS | ≈ USD 0.08 |

The total estimate is about USD 0.11; the cap is USD 0.30. The phone is not needed, and there is no new listening exercise
(directive §8). The WAVs of C are kept outside the repository for the Product Owner to hear if they wish.

## 9. Backlog reconciliation (BG-08; to be completed in the closing change)

- **Inherited:** `QAN-BL-VOICE-11`, "Live call stalls after a barge-in". It is owned by `VOICE-RECOVERY` (`RECOVERY-01`
  step 8), HIGH, and a production-release blocker. Its exit needs the cause named and corrected, and a barge-in proof on a
  physical device.
- **This directive does not cover it.** It explicitly forbids scope expansion and premature use of the phone, and its
  barge-in requirement is only "remain functional".
- **Decision needed.** The Product Owner must decide one of the following:
  - **(a)** Re-own it to a named task. Proposed: a `VOICE-RECOVERY` follow-up, or `QANDEEL-REAL-EXPERIENCE-02`, which
    already holds the physical-device call proofs.
  - **(b)** Extend Task 8's scope to it.

  Task 8 does not reach `CLOSED` while this is silent.
- **Admitted:** none so far.
- **The backlog is unchanged** in this candidate: 148 items, 66 / 10 / 23 / 49.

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

**GitHub CI:** on the Draft pull request; started at hand-off and not yet read (§14).

## 12. Limitations (recorded, not extended)

- **Unmeasured until §8 runs.** The direction's quality and its change with meaning are proven as a mechanism only.
- **Directions arrive in order.** A direction placed late applies from the next sentence: a sentence is never split, by
  design.
- **The brain must declare the language.** If it omits or malforms the tag, the unstated-language identity is used. The
  speech still works.
- **Listen of an older reply** is spoken in Cruz with its converted S-0x sentence. Listen is transient synthesis, not a
  historical recording.
- **The call recovery fixtures** stay Achird until §8 A.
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

## 14. Hand-off (2026-12-07)

- **Pushed:** one push, one Draft pull request.
  - It is based on `3818d096` (Task 7's post-merge closure, pull request #429, open), so until #429 merges its diff also
    shows that commit.
  - It is rebased onto `main` after #429 merges.
- **Waiting on the Product Owner:**
  - the paid plan (§8; estimate USD 0.11, cap USD 0.30);
  - the Copy Gate (§6);
  - the disposition of `QAN-BL-VOICE-11` (§9).
- **CI:** read once on return. The paid evidence and the closing change (BG-08 / BG-09) follow on the same pull request.
