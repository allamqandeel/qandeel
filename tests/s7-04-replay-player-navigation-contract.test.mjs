// S7-04 - static contract for the Production Replay Player & Navigation (apps/mobile/src/replay-player, the lifecycle
// client apps/mobile/src/runtime-entry/replay-lifecycle-api.ts, the composition seam in DepthComposition and the
// real-path proof chain behind tests/fixtures/s7-04-replay-player). The Jest suites prove behaviour; this contract pins
// the shape those proofs rely on:
//
//   - the player plays through the EXISTING S7-03 composite (ReplayMomentComposite) inside the ONE Living Analysis
//     surface, with no map, canvas, Skia, animation, audio or video of its own, and no second analysis or graphics;
//   - the Product Owner's visual direction (2026-10-20, option (b)): the surface stays CHROME_ONLY — nothing in its
//     temporal slot, no Live Timeline — and the moment controls stand in the composite's measured moment band, held in
//     place while only the moment's reading scrolls under them (Product Owner review, 2026-10-20);
//   - the Product Owner's decision (2026-10-20, «Replay Temporal Spine»): the moments are navigated on P2's Temporal
//     Spine + Aperture C "Parting" (ReplaySpine.tsx), drawn by VPORT-02's own SpineLayer / Aperture / spinePresentation
//     and moved by T-06's own useTemporalMotion — no Live terminal or edge, no T-06 target layer or scrub, no store, no
//     motion of its own and no P2 discontinuity (an omission is said in the composite's own words); ReplaySpine is
//     the ONE player file hosting Animated views, carrying only T-06's styles; play /
//     pause are P2's own (sig.mjs), through the generated glyphs, never the Call Rail;
//     S8B-07 CP2-A.1 correction round CONTROLLED RE-ANCHOR ("REPLAY UI FINAL CORRECTION", Product Owner, 2026-11-28):
//     the Replay has ONE timeline of the whole part (ReplayTimelineBar.tsx) in place of the Temporal Spine, which is
//     retired with its Aperture (ReplaySpine.tsx is removed); P2's rest notches stay as the moment marks; a seek is ONE
//     place (a moment and an offset) handed to the player's seekTo; the timeline has no Live, no store, no omission
//     mark and no motion, clock or drawing of its own, and no player file hosts Animated views; the pace declaration
//     is the timeline's accessibility hint, no longer a line under it (`controls.note` is gone);
//   - only the existing preview, finalize and reopen commands, by POST, beside the S7-02 and S7-03 reads; the Replay
//     API module and migration 0169 are byte-identical to the branch base, and no migration follows 0169 — except the
//     ONE G-1 correction the Product Owner decided (2026-10-20): the list's summary decoder reads 0169's EXISTS answer
//     `false` beside a null version as "no version yet", and still refuses a contradiction;
//   - no fourth world and no route: the player is an overlay passage of the Personal world, the depth beneath stays
//     mounted and out of reach, and no router is imported; Activity, Direct Entry and public links close it first;
//   - no Replay state in the live store and nothing live in the player: no state store, no integration runtime, no
//     conversation transport, no projection cache, and no viewpoint store opened by the player itself;
//   - one controller per auth generation, built on that generation's transports and retired with it;
//   - F-2: the player shows, logs and sends no Reading scope (no `scope`, no console, no telemetry);
//   - the declared reading pace is a constant, and the copy claims no sound, video or original timing;
//   - the S7-04 Product Copy Gate is CLOSED (Product Owner, 2026-10-20): all 13 rows APPROVED, Arabic and English, each
//     word for word as decided, and the S7-02 / S7-03 approved rows are reused, not rewritten (their files are
//     byte-identical);
//   - the proof build is validation-only, and the record stops at the final merge review gate.
// REPLAY-RECOVERY-01 CONTROLLED RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0; the
// Product Owner's D-01 / D-05 / D-07 / D-10 and architectural clarification, principles 1, 3, 4 and 6): the player's
// private lifecycle (preview, finalize, reopen) is RETIRED with the step-by-step commands it sent - revoked in the
// database, removed from the API, and its mobile client `replay-lifecycle-api.ts` deleted. A Replay is made by ONE act (the
// S7-02 entry's `POST /replay/open`), which answers a finalized version; the player only READS and plays what was opened,
// and still reads every Replay the lifecycle made (backward compatibility). Previous pins: the lifecycle client sends the
// three commands by POST with their captured bodies, on the generation-bound seam; the player takes `commands`; the
// player imports `ReplayPreviewLimit`; the frozen API, the history client and two composite files at their S8B-07 pins;
// no Replay migration after 0208. Now: no lifecycle client, no lifecycle seam and no command in the player; the composite
// import without the retired preview limit; the frozen files re-pinned below, each with its declared change; 0209 is the
// seventh approved later Replay migration. Every graphics, navigation, live-state, generation, privacy, copy and proof
// pin is unchanged.
// Each detector is shown to catch a planted defect.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/gu, '\n');
const readIfPresent = (path) => (existsSync(join(root, path)) ? read(path) : null);
const tsCode = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/^\s*\/\/.*$/gmu, '').replace(/\{\/\*[\s\S]*?\*\/\}/gu, '');
const files = (dir) => readdirSync(join(root, dir)).flatMap((name) => {
  const path = `${dir}/${name}`;
  return statSync(join(root, path)).isDirectory() ? files(path) : [path];
});
const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
// S8B-07 CP1-A (the Product Owner's S-1 option (a), 2026-11-05): the one Replay migration approved after 0169. Not a pattern.
// RE-ANCHORED by S8B-07 RB-2 / S3 (the PO's 'RB-2 / M-2 + S3 PRODUCTION IMPLEMENTATION' authorization, 2026-11-24, CP1):
// the approved 0202 availability read is the second, named by its whole file name. Still not a pattern.
// RE-ANCHORED by INTEL-LIVE-01 CP3 (D-CP3, the Product Owner's approval of 2026-11-26: 'new unhosted migration 0205, one
// read function, Replay role only'): the approved 0205 attention read is the third, named by its whole file name. Still
// not a pattern.
// RE-ANCHORED by S8B-07 CP2-A.2 CP-β.3 (the PO's "CP-β CONTINUATION / Q-1 – Q-5", 2026-11-29; D-4 reserved the number): the
// approved 0206 export audio is the fourth, named by its whole file name. Still not a pattern.
// RE-ANCHORED by S8B-07 CP2-B (the PO's "FINAL EXECUTION AUTHORIZATION", 2026-11-30; 0207 verified free): the approved 0207
// delivery of the video is the fifth, named by its whole file name. Still not a pattern.
// RE-ANCHORED by S8B-07 CP2-B REPLAY-DIST-01 (the PO's "FINAL IMPLEMENTATION AUTHORIZATION", 2026-11-30; 0208 verified
// free): the approved 0208 distribution made true is the sixth, named by its whole file name. Still not a pattern.
// RE-ANCHORED by REPLAY-RECOVERY-01 (the Product Owner's approval of the RECOVERY-01 roadmap and of REPLAY-RECOVERY-01,
// 2026-12-01; 0209 verified free): the approved 0209 source-first Replay is the seventh, named by its whole file name.
// Still not a pattern.
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migration 0246, 2026-12-15; a declared re-anchor): the approved ISR-01 Replay
// and recording reach of a person's deletion (contract §4.4 row 2, §4.6 step 8: a version showing deleted content is withdrawn
// and rebuilt; the recordings and exports erased) is the eighth, named
// by its whole file name. Still not a pattern.
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-5, 2026-12-15; a declared re-anchor): the PO's binding
// B-5 requirement (the erasure reaches the public and shared Replay copies ANDEEL holds; the re-arm covers REPLAY / PUBLIC
// holds) is migration 0254, the ninth, named by its whole file name. Still not a pattern.
const APPROVED_LATER_REPLAY_MIGRATIONS = Object.freeze(['0195_s8b_07_replay_original_audio_source_truth_v1.sql',
  '0202_s8b_07_replay_historical_availability_v1.sql', '0205_intel_live_01_replay_attention_read_v1.sql',
  '0206_s8b_07_replay_export_audio_v1.sql', '0207_s8b_07_replay_distribution_delivery_v1.sql',
  '0208_s8b_07_replay_dist_01_v1.sql', '0209_replay_recovery_01_source_first_v1.sql',
  '0246_intel_semantic_review_01_replay_recording_erasure_v1.sql', '0254_intel_semantic_review_01_replay_public_erasure_v1.sql']);

const PLAYER = 'apps/mobile/src/replay-player';
/** REPLAY-RECOVERY-01: the S7-04 lifecycle client, RETIRED. It must not exist; it is read only to prove that. */
const CLIENT = 'apps/mobile/src/runtime-entry/replay-lifecycle-api.ts';
const DEPTH = 'apps/mobile/src/integration/composition/DepthComposition.tsx';
const RUNTIME = 'apps/mobile/src/integration/runtime/integration-runtime.ts';
const RECORD = 'docs/e2e/QANDEEL_S7_04_IMPLEMENTATION_RECORD_v1.md';
const COPY_GATE_CLOSED = 'S7-04 PRODUCT COPY GATE — CLOSED — 2026-10-20, Product Owner decision: all 13 rows APPROVED in Arabic and English word for word (the English of moments, finalized and commandUnconfirmed as reworded by the Product Owner); no S7-02 or S7-03 row is approved by it';
/** The Product Owner's decision of 2026-10-20, word for word: [key, Arabic, English]. */
const APPROVED_COPY = [
  ['play', 'تشغيل', 'Play'],
  ['pause', 'إيقاف مؤقت', 'Pause'],
  ['restart', 'التشغيل من البداية', 'Play from the start'],
  ['moments', 'لحظات إعادة العرض', 'Replay moments'],
  ['pacing', 'تُعرض الرسائل نصًّا بإيقاع مناسب للقراءة، لا بتوقيتها الأصلي.', 'Messages are shown as text at a reading pace, not at their original timing.'],
  ['preview', 'معاينة', 'Preview'],
  ['finalize', 'حفظ نسخة خاصة', 'Save a private copy'],
  ['finalized', 'نسخة خاصة محفوظة', 'Private copy saved'],
  ['finalizedNotice', 'حُفظت نسخة خاصة من إعادة العرض، ولا تُشارك مع أحد.', "A private copy of the Replay was saved. It isn't shared with anyone."],
  ['reopen', 'تعديل إعادة العرض', 'Edit the Replay'],
  ['reopenedNotice', 'أصبحت إعادة العرض مسودة يمكن تعديلها.', 'The Replay is a draft again and can be edited.'],
  ['analysisChanged', 'تغيّر التحليل منذ المعاينة، فلا يمكن حفظ هذه النسخة.', "The analysis changed since the preview, so this version can't be saved."],
  ['commandUnconfirmed', 'تعذّر التأكد من إتمام ذلك.', "We couldn't confirm whether the action was completed."],
];
const COPY_ROWS = APPROVED_COPY.map(([key]) => key);
/** G-1 (Product Owner decision, 2026-10-20): the one change in the Replay service. */
const G1_DECODE = [
  '  const finalized = versionId === null && row.current_version_finalized === false ? null : row.current_version_finalized;',
  "  if (versionId === null ? row.current_version_finalized !== false : !isUuid(versionId) || typeof finalized !== 'boolean') return unavailable();",
];

/** The Replay engine, the earlier gates' words and the graphics' authority, byte-identical to the branch base 0d8a7335. */
const FROZEN = [
  // S8B-07 CP2-B G-1 RE-ANCHOR (the PO's "G-1 FINAL AUTHORIZATION", 2026-11-30; 0207 §10b; record §23.13, a declared
  // re-anchor): the creator's own video path: four routes (the hint, prepare, publish, unpublish) on the user's JWT, additive only; every existing read, decoder and route is unchanged. Previous pin: f7fb49fd.
  // S8B-07 CP2-B REPLAY-DIST-01 RE-ANCHOR (the PO's "FINAL IMPLEMENTATION AUTHORIZATION", 2026-11-30; 0208; record §23.23, a
  // declared re-anchor): its route comment names the v2 hint's publish state; no code changed. Previous pin: 876cc5df.
  // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0, a declared
  // re-anchor): the five step-by-step routes (drafts, revisions, preview, finalize, reopen) are removed and the one
  // open act (`POST /replay/open`) is added; every read, the guard and G-1 are unchanged. Previous pin: ac7c8c1f.
  ['apps/api/src/replay/replay.controller.ts', '672fe88258f3dc53059f9b9430eb0654374e147d5e5f313fe4c6e9c7d5d28bf3'],
  ['apps/api/src/replay/replay.module.ts', '76d7012b0a76cfea0bad39d264e1d011a3b4c0089231538b31f50381a6e0e985'],
  // S8B-07 CP2-B G-1 RE-ANCHOR (the PO's "G-1 FINAL AUTHORIZATION", 2026-11-30; 0207 §10b; record §23.13, a declared
  // re-anchor): the four public INVOKER wrappers called by name through the Data API, additive only; every existing read, decoder and route is unchanged. Previous pin: 5921784c.
  // S8B-07 CP2-B REPLAY-DIST-01 RE-ANCHOR (the PO's "FINAL IMPLEMENTATION AUTHORIZATION", 2026-11-30; 0208; record §23.23, a
  // declared re-anchor): the moment read and the hint call their v2 wrappers (M-3, M-2c) and the rename retries 55P03 at most three times; nothing else changed. Previous pin: 9d260016.
  // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0, a declared
  // re-anchor): the five retired command wrappers are no longer called; the one open act calls
  // `open_my_replay_selection_v1`, and the moments read calls 0209's v2 (each moment's analytical state) in place of
  // its v1; every other call is unchanged. Previous pin: b14851bc.
  // RE-ANCHORED by MAP-RECOVERY-01 (the PO's Final Correction & Completion Authorization, 2026-12-02; a declared re-anchor): FIX-2 - the moment analysis is read through the additive 0211 v3 wrapper (v2 plus the topics' relations known at the moment's TC). Previous pin b5be7e5c.
  // SEMANTIC-ZOOM-RICHNESS-01 RE-ANCHOR (apps/api/src/replay/replay.repository.ts) - the Product Owner's CP-1 / CP-2 authorization, 2026-12-03; a declared
  // re-anchor: the moment read calls the additive v4 IN PLACE of v3 (0212; v1..v3 retired). Previous pin: 2d2048f1.
  ['apps/api/src/replay/replay.repository.ts', 'eaa0f9c6fec8c7312936ba000edd9e23dfc90eb3965930a81a6d91e150cf6948'],
  // S7-04 RE-ANCHOR (2026-10-20, Product Owner decision G-1): the conversation list's summary decoder reads 0169's
  // EXISTS answer `false` beside a null version as "no version yet" and leaves it as the wire's null; a contradiction
  // stays refused. Nothing else in the service changed; 0169 and the wire are unchanged.
  // S7-05 RE-ANCHOR (2026-10-20, Product Owner decision D1, F-2 Option B: a Reading's scope leaves as its class `CONVERSATION_SESSION` alone, its exact canonical form verified first, anything else refused whole).
  // S8B-07 CP1-A RE-ANCHOR (2026-11-05, the Product Owner's S-2 option (a)): the version decoder admits exactly the two
  // approved render contracts, V1 as 0102 and V2 as 0195 (D-04), value for value; any other schema, medium or policy is
  // refused whole. The wire, the G-1 summary decoder and the F-2 scope decoder are unchanged; nothing else in the service changed.
  // S8B-07 CP1-B RE-ANCHOR (2026-11-08, step 6, F-1 `1f82e769`, CA-07B-2 record): a mixed V2 version's moments are
  // readable. The one viewing answer covers the moments that are not original audio; an original-audio moment carries no
  // text, or the version is refused whole. MIXED, V1 and the wire are unchanged; nothing else in the service changed.
  // COSMOS E-2 CONTROLLED RE-ANCHOR (Product Owner directive "COMPLETE ALL CORRECTIONS BEFORE FINAL CI", 2026-11-21;
  // contract §31.10; migration 0200, PG-02 / INTEL-TM-01): a Replay moment is V1 again (PR #402 CI): its Threads leave without the V2 name / origin, and a Reading leaves without `evidenceChange` (a Reading carrying one, or no statement, is refused whole); the F-2 narrowing line, G-1 and the version decoders are unchanged. Previous pin: c473807a.
  // S8B-07 CP2-B G-1 RE-ANCHOR (the PO's "G-1 FINAL AUTHORIZATION", 2026-11-30; 0207 §10b; record §23.13, a declared
  // re-anchor): the four G-1 answers decoded exactly (bounded words, no service role), additive only; every existing read, decoder and route is unchanged. Previous pin: fd6f2f85.
  // S8B-07 CP2-B REPLAY-DIST-01 RE-ANCHOR (the PO's "FINAL IMPLEMENTATION AUTHORIZATION", 2026-11-30; 0208; record §23.23, a
  // declared re-anchor): the moment answer carries each World Thread's historical name ({text, source}, decoded exactly, one per Thread or the moment is refused whole) and the hint v2's publish state is decoded strictly; every other read, decoder and route is unchanged. Previous pin: 5dc774a6.
  // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0, a declared
  // re-anchor): the five step-by-step commands are retired and the one open act is decoded strictly (OPENED with its
  // finalized version, or one bounded word); the moments answer carries each moment's analytical state (OWN, HELD,
  // ABSENT); G-1, F-2, the render contracts and every other read are unchanged. Previous pin: fe23127c.
  // REPLAY-RECOVERY-01 FINAL-DECISIONS RE-ANCHOR (the Product Owner's final decisions, 2026-12-01; 0209; the controlled
  // amendment's §7, a declared re-anchor): each moment carries `voiceUnavailable` (a spoken message whose recording can no longer be read,
  // shown by its words: true only with ORIGINAL_TEXT, or the answer is refused whole); every other read, decoder and route is unchanged. Previous pin: 26c5f355.
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1, amendment R-8; a declared re-anchor): the Replay name source admits QANDEEL_NAME (the 0210 resolver branch). Previous pin a1249cdf.
  // RE-ANCHORED by MAP-RECOVERY-01 (the PO's Final Correction & Completion Authorization, 2026-12-02; a declared re-anchor): FIX-2 - the analysis row carries thread_relations, mapped strictly (disclosed topics, a < b, one per pair, a closed kind) onto the WORLD rung; null whenever the analysis is not available. Previous pin a27c2f18.
  // SEMANTIC-ZOOM-RICHNESS-01 RE-ANCHOR (apps/api/src/replay/replay.service.ts) - the Product Owner's CP-1 / CP-2 authorization, 2026-12-03; a declared
  // re-anchor: the v4 moment analysis is mapped by the same T-03C mapper and each Reading carries its reliance AT TC; its words leave only where H-2 shows them, refused otherwise. Previous pin: 1b7bd172.
  ['apps/api/src/replay/replay.service.ts', '0a92ed486eacfd94974c716ff6ef8273c2542445c3dce6f4b1c8f7fc38d5096b'],
  // S7-05 RE-ANCHOR (2026-10-20, Product Owner decision D1, F-2 Option B: the Replay Reading's scope is typed as its class alone).
  // COSMOS E-2 CONTROLLED RE-ANCHOR (Product Owner directive "COMPLETE ALL CORRECTIONS BEFORE FINAL CI", 2026-11-21;
  // contract §31.10; migration 0200, PG-02 / INTEL-TM-01): the Replay World rung keeps V1 Threads (no name / origin) and a Replay Reading omits `evidenceChange`; the scope is still typed as its class alone. Previous pin: 165fc747.
  // S8B-07 CP2-B G-1 RE-ANCHOR (the PO's "G-1 FINAL AUTHORIZATION", 2026-11-30; 0207 §10b; record §23.13, a declared
  // re-anchor): the four G-1 answer types, additive only; every existing read, decoder and route is unchanged. Previous pin: c5854aa5.
  // S8B-07 CP2-B REPLAY-DIST-01 RE-ANCHOR (the PO's "FINAL IMPLEMENTATION AUTHORIZATION", 2026-11-30; 0208; record §23.23, a
  // declared re-anchor): the historical name and the v2 hint's types (bounded words), additive only. Previous pin: b6a16a46.
  // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0, a declared
  // re-anchor): the draft and lifecycle command types are retired and the open act's request and answer types added
  // (bounded words); every read type is unchanged. Previous pin: 94e9240f.
  // REPLAY-RECOVERY-01 FINAL-DECISIONS RE-ANCHOR (the Product Owner's final decisions, 2026-12-01; 0209; the controlled
  // amendment's §7, a declared re-anchor): the moment type adds `voiceUnavailable` (a boolean), additive only; every other type is unchanged.
  // Previous pin: d2efdccf.
  // SEMANTIC-ZOOM-RICHNESS-01 RE-ANCHOR (apps/api/src/replay/replay.types.ts) - the Product Owner's CP-1 / CP-2 authorization, 2026-12-03; a declared
  // re-anchor: the Replay Reading carries `historicalEvidence` (H-2); its scope is still typed as its class alone. Previous pin: 1c789bf8.
  ['apps/api/src/replay/replay.types.ts', 'f0e72b7dce9e84d9a33a2ec33e07f3f7e3779347ce6830955ab393685deb376a'],
  ['database/migrations/0169_replay_personal_secure_integration_erasure_v1.sql', '319435d8514b8d4621667d75dbd62efb645ed4beb38e769fcc479066eb52fa2d'],
  // S7-05 RE-ANCHOR (2026-10-20, Product Owner decision D2: the English of every S7-02 row and of the count APPROVED word for word; no Arabic changed).
  ['apps/mobile/src/replay-entry/copy.ts', 'e3afc223476941ce0e7d060947a3138da2a2eefee1d0ebfb31b7773f88d6aeaa'],
  // S7-05 RE-ANCHOR (2026-10-20, Product Owner decision D2: the English of all 14 S7-03 rows APPROVED word for word; no Arabic changed).
  // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0, a declared
  // re-anchor): one comment marks the S7-03 no-analysis preview row as said by no surface (the preview refusal is
  // retired); every row, word and status is unchanged. Previous pin: 927c24f5.
  ['apps/mobile/src/replay-composite/copy.ts', 'efcf3bc9a5fced99a185ee4b3556caf5ecbcfeceea940bbc31fb4665479f7ae9'],
  // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0, a declared
  // re-anchor): the viewpoint's horizon is the version's last position or a later sealed one a moment holds
  // (`replayHorizon`), since a message whose analysis never committed has no position of its own; the store, the
  // depth law and the Replay key are unchanged. Previous pin: 56166095.
  ['apps/mobile/src/replay-composite/viewpoint-store.ts', '1cd1c3ae79204350c600641d8476866da1c04f919799a36a5668031f8114e8bd'],
  // S8B-07 CP1-B RE-ANCHOR (2026-11-08, step 5; the execution order's "the mobile V2 acceptance (mirror of the API tuple;
  // the S7-04 pin re-anchored, declared)"): the adapter honours exactly the two approved render contracts, V1 unchanged and
  // V2 as 0195 (D-04) value for value, and renders an ORIGINAL_AUDIO moment only under V2; MIXED and any other tuple stay
  // refused whole. The disclosure, the depth law and the viewpoint key are unchanged.
  // S8B-07 CP1-B RE-ANCHOR (2026-11-08, step 6, F-1 third place, r11 `feaad0fb`): `hasOwnReading` is added, and a moment
  // is disclosed when it has its own reading: its text, or its original audio (an audio moment carries no text). The
  // two approved render contracts, the depth law and the viewpoint key are unchanged.
  // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0, a declared
  // re-anchor): a moment's analysis is disclosed at `analysisTc` (its own sealed position, OWN, or the sealed one it
  // holds, HELD); an ABSENT moment discloses nothing; still only sealed analysis, never beyond the moment, never
  // outside the version; the render contracts and the depth law are unchanged. Previous pin: cc4b7a4f.
  ['apps/mobile/src/replay-composite/projection-adapter.ts', 'b3b3595f12fc559c15dc51e28e6db69875d7cbe2219cb940279942b5796b645c'],
  // S7-05 RE-ANCHOR (2026-10-20, Product Owner decision D1, F-2 Option B: a Reading's scope is decoded as exactly its class).
  // S8B-07 CP1-B RE-ANCHOR (2026-11-08, step 6, F-1 `1f82e769`): the moments decoder mirrors the API: the viewing answer
  // covers the text moments, an original-audio moment carries no text, or the answer is refused whole. The scope decoder
  // and the wire are unchanged.
  // COSMOS E-2 corrections, Slice A CONTROLLED RE-ANCHOR (Product Owner decisions D-3 / D-4 of 2026-11-20; contract §31): the
  // shared wire grows ADDITIVELY (a Thread's `name` and `origin`); the Replay history decoder states them honestly as
  // NONE / null, because the frozen Replay wire carries no name and Replay re-derives none. The moments and scope decoders,
  // every frozen field and the depth law are unchanged. Previous pins: replay-history-api f8996117, wire 7bc8f628.
  // COSMOS E-2 CONTROLLED RE-ANCHOR (Product Owner directive "COMPLETE ALL CORRECTIONS BEFORE FINAL CI", 2026-11-21;
  // contract §31.10; migration 0200, PG-02 / INTEL-TM-01): the Replay history decoder states a Reading's `evidenceChange` honestly as null (the frozen Replay wire carries none, and no key is accepted); the moments and scope decoders are unchanged. Previous pin: 06c0ae49.
  // S8B-07 CP2-B REPLAY-DIST-01 RE-ANCHOR (the PO's "FINAL IMPLEMENTATION AUTHORIZATION", 2026-11-30; 0208; record §23.23, a
  // declared re-anchor): the moment decoder carries the historical name to the Replay COSMOS (which already drew `name.text`); the routes are unchanged. Previous pin: cb36df37.
  // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0, a declared
  // re-anchor): the moments decoder reads each moment's analytical state (OWN, HELD, ABSENT) and `analysisTc`, a
  // moment may have no position of its own (a version's first and last positions null when none has), and a moment
  // never analysed reads NOT_ANALYZED; the routes and every other decoder are unchanged. Previous pin: 71a89e86.
  // REPLAY-RECOVERY-01 FINAL-DECISIONS RE-ANCHOR (the Product Owner's final decisions, 2026-12-01; 0209; the controlled
  // amendment's §7, a declared re-anchor): the moments decoder reads `voiceUnavailable` exactly (a boolean, true only with ORIGINAL_TEXT, or the
  // answer is refused whole); the routes and every other decoder are unchanged. Previous pin: c961b17b.
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1, amendment R-8; a declared re-anchor): the Replay client admits the QANDEEL_NAME source. Previous pin e1ad5509.
  // RE-ANCHORED by MAP-RECOVERY-01 (the PO's Final Correction & Completion Authorization, 2026-12-02; a declared re-anchor): FIX-2 - the Replay client decodes the WORLD rung's relations strictly and refuses the whole moment otherwise. Previous pin a7a83f41.
  // SEMANTIC-ZOOM-RICHNESS-01 RE-ANCHOR (apps/mobile/src/runtime-entry/replay-history-api.ts) - the Product Owner's CP-1 / CP-2 authorization, 2026-12-03; a declared
  // re-anchor: the Replay decoder decodes each Reading's reliance AT TC and refuses words H-2 withholds. Previous pin: d363fbb1.
  ['apps/mobile/src/runtime-entry/replay-history-api.ts', '68a6748dce7e1a72f6381c282837c899d2c77539a2fc42e3914100c84e56bd13'],
  // COSMOS E-2 CONTROLLED RE-ANCHOR (Product Owner directive "COMPLETE ALL CORRECTIONS BEFORE FINAL CI", 2026-11-21;
  // contract §31.10; migration 0200, PG-02 / INTEL-TM-01): each Reading carries its served reliance `evidenceChange`; a withheld Reading carries no words of its own and is refused whole otherwise; every frozen field keeps its meaning. Previous pin: 4c3fd718.
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1, amendment R-8; a declared re-anchor): the wire admits the QANDEEL_NAME source. Previous pin f2551300.
  // RE-ANCHORED by MAP-RECOVERY-01 (the PO's Final Correction & Completion Authorization, 2026-12-02; a declared re-anchor): FIX-2 - the disclosure wire decodes the WORLD rung's relations strictly (INCOHERENT_FAMILY otherwise). Previous pin a007deae.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, 2026-12-15; a declared re-anchor): a Thread's origin may be null (a topic kept after its founding conversation was deleted, migration 0256), and only when it is not established in this Session (INCOHERENT_FAMILY otherwise); every other field keeps its meaning. Previous pin f9cfa1fa.
  ['apps/mobile/src/projection/historical-projection-wire.ts', '71af37d640e439b0cb0b5d5b6119e47304d8f3cbb52cbd5050cca40dc6d8c0d1'],
  // COSMOS-INT-01 D-1 CONTROLLED RE-ANCHOR (Product Owner, 2026-11-15: controlled authority port of MAP-CLOSE-01 CA-Z1 / CA-O1 /
  // CA-O2, approved 2026-11-14): a pinch's step carries where the fingers were (CA-Z1: MapSurface passes them with its envelope to
  // the same ZOOM_SEMANTIC; the world view's step type gains the optional point); once the reader has acted, MapSurface holds its
  // anchor when only the band below the world changes (CA-O1, useSteadyEnvelope, presentation only); the Personal chrome band keeps
  // the end of its words in view so Back stays under the finger (CA-O2: LivingAnalysisSurface passes anchorEnd for a world with
  // time; nothing hidden, every word still reachable by scrolling and by every accessible route). Replay's chrome, the projection, the Map, every
  // act, word, route and refusal are unchanged. Previous pins: LivingAnalysisSurface 08687f8e, MapSurface 5f5d7551.
  // COSMOS-INT-01 CONTROLLED RE-ANCHOR (Product Owner D-2 / Slice B, 2026-11-15): the ONE Living Analysis surface gains the
  // STAGE presentation (`stage=`: the world drawn full-surface UNDER the same top band, frame and support band, the frame
  // reporting the glass), and the Personal composition draws the world through the COSMOS stage over the SAME runtime,
  // store, projection cache, acts, journey and spatial cause. The `world=` presentation this composite and the player use
  // is unchanged (G-5: Replay keeps MapSurface, REPLAY-COSMOS-01). Previous pins: LivingAnalysisSurface c54a90d7,
  // LivingAnalysisMap 20679fd4.
  // COSMOS-INT-01 Slice E D-3 CONTROLLED RE-ANCHOR (Product Owner CP4 review, 2026-11-19: "a controlled, narrowly documented
  // re-anchor of exactly the affected pins" once compatibility is shown): the COSMOS `stage=` presentation's top band is capped
  // at 40 % of the window and scrolls its own content past it (D-3, PO D-c / D-d). The cap is the stage's ONLY: the `world=`
  // presentation this composite and the player use keeps its band exactly as before D-3 (measured height, the same plain
  // band View, no scroller, no cap; proven by the surface tests, which fail on the uncapped-scope draft, and by the Replay
  // suites and the iOS Replay journey, contract §27). Replay's chrome, acts, words, routes and refusals are unchanged.
  // Previous pin: LivingAnalysisSurface 20655e20.
  ['apps/mobile/src/living-analysis/LivingAnalysisSurface.tsx', 'd9027f7c6ae3f99d9795f512cf6ded2d6df164f6cc46e6071d26df07ecb1a3e5'],
  ['apps/mobile/src/map/renderer/MapSurface.tsx', '80f43042d3d06066084d5fb9fbe2623222c7ce2be1fffb2d5448148a4c5aff62'],
  ['apps/mobile/src/state/store.ts', '3177b9b6a322dc506a5095018b4dd9b14dddacc21bcfd77297decd5dbe62fff3'],
  // S8B-07 CP1-B RE-ANCHOR (2026-11-08, the Product Owner's order on QAN-BL-MOB-05): a Map read whose fetch ENDED without an
  // answer (a failed read, a payload refused at the trust boundary, no credential) counts as settled, so the composition
  // reports its measured first state and the depth fades it in; before, the depth stayed half-crossed. The projection, its
  // cache, the Map, the chrome and every refusal are unchanged; a read still on its way is still not settled.
  // COSMOS-INT-01 Slice C CONTROLLED RE-ANCHOR (Product Owner, 2026-11-15; Contract v1.3 §15.5): the Personal composition
  // brings the stage's rail and contextual controls instead of the Timeline row and the chrome band; the Replay composite
  // and `MapSurface` are untouched (G-5). Previous pin: 81f37f58b44ba1f4773b2b2c78df364bc497289261cb9b93b29915d6bc8791b1.
  // COSMOS-INT-01 Slice D CP3 CONTROLLED RE-ANCHOR (Product Owner, 2026-11-17; Contract v1.7 §19.16): the Personal composition
  // lays the COSMOS Detail Sheet (PEEK only) over the inspection in the same stage, holds the rail beneath an open PEEK (inert,
  // never re-mounted) and gives T-04's context choice its one home in the PEEK. Protected and still asserted here: the Replay
  // composite and the player keep `MapSurface` and the `world=` presentation (G-5), no Replay map, no new read, no new route;
  // every other pin in this list is unchanged. Previous pin: 2eaa9efa532c90f46d47f722b9475df84007b636e287da45c440340f5b937e39.
  // COSMOS-FINAL-01 F-1 CONTROLLED RE-ANCHOR (2026-11-19; the Product Owner's binding Slice E requirement F-1, contract §20:
  // "the inspection-aware runtime request must be implemented through the existing authoritative disclosure architecture";
  // presented for the PO's ratification with the COSMOS-FINAL-01 report): the Personal composition also asks the ONE
  // coordinator for the current viewpoint's V WITH the inspection the reader holds (`V = Disclose(K(TC), depth, inspection)`,
  // held under its own key in the same one cache), and T-04's context and T-08's chrome read that inspected V once it is held
  // (`heldContextEntry`), the plain V otherwise. No Replay surface mounts or reads this composition (the composite and the
  // player have their own frozen reads, unchanged), so Replay's chrome, acts, words, routes and refusals are unchanged; the
  // frozen map authority files (map-scene, map-actions, entitlement), the wire and the store are untouched.
  // Previous pin: LivingAnalysisMap 70651062.
  // COSMOS E-2 corrections, Slice A CONTROLLED RE-ANCHOR (2026-11-20, D-3 / D-4): the Personal PEEK names the Thread and
  // offers Name this topic / Open where it began; no Replay surface reads this composition. Previous pin: 58c1adbf.
  // RE-ANCHORED by COSMOS E-2 Slice C (PO D-5, Option U, 2026-11-20): the Personal map gained its two mode chips and the
  // CURRENT-world stage / PEEK; the Replay entry, player and history composition it hosts are untouched (same hashes).
  // RE-ANCHORED by the COSMOS E-2 HONOR acceptance fix (2026-11-20): after a rename the Personal PEEK also re-reads its
  // inspected viewpoint, so it shows the new name; no Replay surface reads this composition. Previous pin: b32e6877.
  // RE-ANCHORED again by the COSMOS E-2 HONOR acceptance DEFECT-4 fix (PO decision 2026-11-20): the Personal PEEK's
  // scroller keeps handled taps, so Save works while the keyboard is open; no Replay surface reads it. Previous: d6b64a32.
  // RE-ANCHORED once more by the DEFECT-4 R2 fix (HONOR re-check, 2026-11-20): closing the topic-name editor also closes
  // the keyboard; no Replay surface reads it. Previous: 3f0a0633.
  // COSMOS E-2 CONTROLLED RE-ANCHOR (Product Owner directive "COMPLETE ALL CORRECTIONS BEFORE FINAL CI", 2026-11-21;
  // contract §31.10; migration 0200, PG-02 / INTEL-TM-01): the Personal Reading PEEK shows the Reading statement only when the server disclosed it relied on (evidenceChange NONE), else the approved INTEL-TM-01 line; no Replay surface mounts or reads this composition. Previous pin: 10c4a08c.
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1, amendment R-8; a declared re-anchor): the name hint says when ANDEEL named a topic (topicNameHint, one copy row). Previous pin b9504257.
  // RE-ANCHORED by MAP-RECOVERY-01 (PO execution authorization 2026-12-02; a declared re-anchor): M2 - the viewpoint's own depth is asked once more when a newer revision drops it, and a Live Focus transition at an unchanged Live Head re-reads the open head; M4 - ONE rename propagation for both Personal modes (every rung of the viewpoint and the inspected read re-read, other positions forgotten, the current world re-read). No Replay surface mounts or reads this composition. Previous pin 5fa7dfde.
  // RE-ANCHORED by MAP-RECOVERY-01 (the PO's Final Correction & Completion Authorization, 2026-12-02; a declared re-anchor): FIX-3 - both Personal PEEKs (this conversation's and the current world's) scroll above a spacer the height of an active call's box, so the topic-name row is never under it, and the open name editor stays with the same inspected topic across a live turn (its keyboard closed when it leaves; held as React state, by React's hook rules); no Replay surface mounts or reads this composition. Previous pin 6972af89.
  // RE-ANCHORED by LIVE-KNOWLEDGE-MOTION-01 (the PO's Final Correction & Completion Authorization, D-MOTION-02 APPROVED (LIMITED), 2026-12-03; a declared re-anchor): while «all my topics now» (CURRENT) is shown, the Personal composition attaches followCurrentWorldFreshness, which re-reads it through the existing controller only when the knowledge of the open-head disclosures the ONE cache already holds changed (no polling, no new read type); it detaches on leaving CURRENT. No Replay surface mounts or reads this composition. Previous pin 6762b3d0.
  // SEMANTIC-ZOOM-RICHNESS-01 RE-ANCHOR (apps/mobile/src/integration/composition/LivingAnalysisMap.tsx) - the Product Owner's CP-1 / CP-2 authorization, 2026-12-03; a declared
  // re-anchor: the Personal PEEK carries the inspected Reading's words (CP-1c, from the same disclosure by `sceneWordsOf`), holds «Go to this place» across the freshness window (QAN-BL-NAV-05), and a topic lands INSIDE its conversation's analysis with Back restoring the CURRENT context and the topic's conversations listed (CP-2 E-A / E-B); no Replay surface mounts or reads this composition. Previous pin: eacb31b2.
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 RE-ANCHOR (apps/mobile/src/integration/composition/LivingAnalysisMap.tsx) - the Product Owner's binding scope (directive §10,
  // 2026-12-05; a declared re-anchor): the open-head re-read predicate is widened by the ONE knowledge predicate (`knowledgeAhead`: the live driver's temporal v2
  // knowledge revision ahead of the held projection's `revision.worldVersion` - never on a poll, never on a mere retrieval, D-CTKL-11), and the CURRENT PEEK lists the
  // focused topic's Readings (E-C, `TopicKnowledgeList`) after its conversations (E-B), inside Task 5's existing PEEK - no new screen; no Replay surface mounts or reads
  // this composition. Previous pin 0802b8d6.
  // COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7, Work Package B) RE-ANCHOR (apps/mobile/src/integration/composition/LivingAnalysisMap.tsx) - the Product Owner's
  // Task 7 directive (unify COSMOS camera motion across Live, Replay and Export; a declared re-anchor): the Session-bound Personal stage passes `guided` and `reading={open}`
  // to its CosmosWorldView, so committed knowledge may guide the live camera while the person keeps it (an open PEEK is reading); the CURRENT stage is unchanged and
  // unguided. No Replay surface mounts or reads this composition. Previous pin bc726837.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (S1-D, the person's own deletion of a topic and a Reading behind migrations
  // 0237 / 0247, 2026-12-15; a declared re-anchor): in «all my topics now» (CURRENT) only, the PEEK offers Delete topic (confirmed
  // in place, PeekDeleteAct) and the topic's Reading list offers Delete Reading; after a DELETED answer both Personal worlds are
  // re-read through the ONE propagation a kept name already uses (rereadEverywhere, extracted from aliasThenPropagate unchanged).
  // The copy is PROPOSED (one file, the Product Copy Gate). No Replay surface mounts or reads this composition. Previous pin 95c6da28.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, 2026-12-15; a declared re-anchor): the Personal PEEK offers no «where it began» source for a topic kept after its founding conversation was deleted (its origin is null, migration 0256); nothing else changes, and no Replay surface mounts or reads this composition. Previous pin 6c666008.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (contract §2.5, migration 0282, 2026-12-20; a declared re-anchor): in «all my topics now» (CURRENT) only, and only when the server says the person's corrections exist (flag ANDEEL_KNOWLEDGE_CORRECTIONS, off by default), the PEEK offers «not a topic» and «same as another topic» (confirmed in place, TopicCorrectionActs) and the mode's rail shows the person's removals with their undo and ANDEEL's unseen quiet notes (QuietNotesStrip). The copy is PROVISIONAL (one file, the Stage 3 Copy Gate). No Replay surface mounts or reads this composition. Previous pin 9c5fcbf9.
  ['apps/mobile/src/integration/composition/LivingAnalysisMap.tsx', 'c24bea7338fabbfe31664130e2e8f09c8699a6950d20863dcc504ab31a7db654'],
];

const shipped = () => {
  const player = files(PLAYER).filter((path) => /\.(ts|tsx)$/u.test(path) && !/\/__(tests|fixtures)__\//u.test(path));
  return {
    player: Object.fromEntries(player.map((path) => [path.slice(PLAYER.length + 1), read(path)])),
    client: readIfPresent(CLIENT),
    fixture: read(`${PLAYER}/__fixtures__/player-wire.ts`),
    depth: read(DEPTH),
    runtime: read(RUNTIME),
    entry: read('apps/mobile/src/runtime-entry/mobile-runtime-entry.ts'),
    returnBar: read('apps/mobile/src/conversation/AnalysisReturnBar.tsx'),
    mobile: files('apps/mobile/src').filter((path) => /\.(ts|tsx)$/u.test(path) && !/\/__(tests|fixtures|validation)__\//u.test(path)).map((path) => [path, read(path)]),
    frozen: FROZEN.map(([path]) => [path, read(path)]),
    migrations: readdirSync(join(root, 'database/migrations')).filter((name) => /^\d{4}_/u.test(name)),
    composite: read('apps/mobile/src/replay-composite/ReplayMomentComposite.tsx'),
    glyphs: read('apps/mobile/src/conversation/visual/canonical-visual.generated.ts'),
    sig: read('docs/design/p2-iconography/QANDEEL_P2-A_FINAL_ICONOGRAPHY_INTEGRATED_VISUAL_PROOF/source/src/sig.mjs'),
    proofRoot: read('apps/mobile/src/integration/__validation__/S704ProofRoot.tsx'),
    proofWorld: read('apps/mobile/src/integration/__validation__/s704-proof-world.ts'),
    selector: read('apps/mobile/scripts/select-s704-proof-entry.mjs'),
    mobilePkg: read('apps/mobile/package.json'),
    pkg: read('package.json'),
    workflow: read('.github/workflows/api-ci.yml'),
    record: readIfPresent(RECORD),
    state: readIfPresent('ANDEEL_CURRENT_STATE.md'),
    map: readIfPresent('ANDEEL_PROJECT_MAP.md'),
  };
};

const DETECTORS = {
  graphicsViolations(w) {
    const out = [];
    const view = tsCode(w.player['ReplayPlayer.tsx'] ?? '');
    if (!/import \{ LivingAnalysisSurface, type LivingAnalysisTopBand \} from '\.\.\/living-analysis';/u.test(view)) out.push('the player is the ONE LivingAnalysisSurface');
    // REPLAY-RECOVERY-01: without `ReplayPreviewLimit` (the retired preview refusals).
    if (!/import \{ ReplayMomentComposite, replayCompositeCopy, type ReplayCompositeController, type ReplayMomentControls \} from '\.\.\/replay-composite';/u.test(view)) out.push('a moment is the S7-03 composite');
    if (/ReplayPreviewLimit/u.test(view)) out.push('no retired preview limit is shown by the player');
    // Option (b): nothing in the surface's temporal slot, from the player or the composite; the controls are the band's.
    const composite = tsCode(w.composite);
    if (/LivingAnalysisTimeline/u.test(view) || /timeline=\{(?!null\})/u.test(view)) out.push('the player puts nothing in the temporal slot');
    if (/LivingAnalysisTimeline/u.test(composite) || /timeline=\{(?!null\})/u.test(composite)) out.push('the composite is CHROME_ONLY in every state');
    if (!/<ReplayMomentComposite [^>]*controls=\{controls\}/u.test(view)) out.push("the moment controls are handed to the composite's band");
    if (!composite.includes('{controls.instrument}')) out.push('the composite stands the controls in the moment band');
    // CP2-A.1 correction round: no pace paragraph in the band (the pace is the timeline's hint).
    if (composite.includes('controls.note')) out.push('the pace is said on the timeline, never as a paragraph in the band');
    // P2's own play / pause, through the generated glyphs; never the Call Rail.
    if (!view.includes("<Glyph name={view.playing ? 'pause' : 'play'}")) out.push('play / pause are drawn by the canonical glyphs');
    if (/from '\.\.\/iconography'|CallRail|P2_CALL/u.test(view)) out.push("the Call Rail is the call's, not the transport's");
    // CP2-A.1 correction round (Product Owner, 2026-11-28): the Replay's ONE timeline, in place of the retired Spine.
    if (w.player['ReplaySpine.tsx'] !== undefined || /ReplaySpine|Aperture/u.test(view)) out.push('the Replay has ONE timeline: the Spine is retired');
    if (!/import \{ ReplayTimelineBar \} from '\.\/ReplayTimelineBar';/u.test(view) || (view.match(/<ReplayTimelineBar\b/gu) ?? []).length !== 1) out.push('the Replay is navigated on ONE timeline');
    if (!/onSeek=\{\(ms\) => \{\s*const target = presentation === null \? null : replayTimelineTarget\(presentation, ms\);\s*if \(target !== null\) controller\.seekTo\(target\.ordinal, target\.offsetMs\);/u.test(view)) out.push('a seek on the timeline is ONE place, handed to the player');
    const bar = tsCode(w.player['ReplayTimelineBar.tsx'] ?? '');
    if (!/import \{ Gesture, GestureDetector \} from 'react-native-gesture-handler';/u.test(bar)) out.push('the timeline is touched through the gesture handler');
    if (/LiveTerminal|LiveEdgeTarget|TemporalTargetLayer|useTemporalScrub|commitLiveEdge|returnLive|from '\.\.\/state'|from '\.\.\/timeline\/|from '\.\.\/iconography'|CallRail/u.test(bar)) out.push('the timeline has no Live, no T-06 scrub or layer, no store');
    if (/withTiming|withSpring|withDecay|withRepeat|withSequence|LayoutAnimation|\bCanvas\b|@shopify\/react-native-skia|react-native-reanimated|\bAnimated\b|setInterval|setTimeout|requestAnimationFrame/u.test(bar)) out.push('the timeline adds no motion, clock or drawing of its own');
    // Product Owner review (2026-10-20): P2's discontinuity keeps its one meaning; an omission is said in words, by the
    // composite's own historical disclosure, and never drawn on the timeline.
    if (/discontinuity|omittedBefore|P2_SPINE/u.test(bar)) out.push('the timeline draws no omission and reuses no P2 discontinuity');
    if (!/testID="andeel-replay-gap"/u.test(composite) || !composite.includes('words.gap(entry.count(moment.omittedBefore))')) out.push("an omission is said in the composite's own approved words");
    // The controls held in place: only the moment's reading scrolls under them, bounded by T-11's own cap, and only
    // when the player hands controls (an S7-03 consumer is composed exactly as before).
    if (!/<ScrollView ref=\{reader\} testID="andeel-replay-moment-reading"/u.test(composite)) out.push('the reading scrolls on its own under the controls');
    if (!composite.includes('reader.current?.scrollTo({ y: 0, animated: false });')) out.push('a different moment is read from its start, with no motion');
    if (!/onLayout=\{controls === null \? undefined : onRect\}/u.test(composite) || !/controls === null \|\| rect === null \? null/u.test(composite)) out.push('nothing is measured without controls');
    if (!/import \{ presentationSurface, recompositionPlan \} from '\.\.\/responsive';/u.test(composite) || !/recompositionPlan\(surface, \{ support: 'CHROME_ONLY' \}\)\.support\.chromePoints/u.test(composite)) out.push("the reading is bounded by T-11's own band cap");
    for (const glyph of ['play', 'pause']) {
      const drawn = new RegExp(`^  ${glyph}: \\(\\) => '(.*)',$`, 'mu').exec(w.sig)?.[1] ?? '';
      const first = /d="([^"]+)"|x="([0-9.]+)" y="([0-9.]+)"/u.exec(drawn);
      const expected = first === null ? null : first[1] !== undefined ? `"d": "${first[1]}"` : `"x": ${first[2]},\n          "y": ${first[3]},`;
      if (expected === null || !w.glyphs.includes(expected)) out.push(`the ${glyph} glyph is P2's own`);
    }
    if (!/<ReplayMomentComposite /u.test(view)) out.push('the S7-03 composite is what is played');
    for (const [name, text] of Object.entries(w.player)) {
      const code = tsCode(text);
      // CP2-A.1 correction round: with the Spine retired, no player file hosts Animated views.
      if (/@shopify\/react-native-skia|LayoutAnimation|\bCanvas\b|react-native-reanimated|\bAnimated\b/u.test(code)) out.push(`${name}: no drawing or motion of its own`);
      if (/expo-av|expo-audio|expo-video|react-native-video|react-native-sound|\bAudio\b|\bVideo\b|\bSound\b/u.test(code)) out.push(`${name}: no audio or video`);
      if (/from '\.\.\/map'|LivingAnalysisMap|MapSurface|WorldCanvas|world-chroma|world-visual|projection-adapter|mapHistorical/u.test(code)) out.push(`${name}: no graphics or analysis of its own`);
      if (/\bShare\b|Sharing|expo-sharing|expo-file-system|expo-media-library|exportReplay|exportFile|\/(?:share|export|publish|download|library)\b/u.test(code)) out.push(`${name}: no share, export, publish or library`);
    }
    return out;
  },

  apiViolations(w) {
    const out = [];
    // REPLAY-RECOVERY-01: the lifecycle client, its seam and every command of the player are retired.
    if (w.client !== null) out.push('the S7-04 lifecycle client is retired (REPLAY-RECOVERY-01)');
    if (/replayLifecycleFor|ReplayLifecycleApiClient/u.test(tsCode(w.entry))) out.push('the lifecycle seam is retired (REPLAY-RECOVERY-01)');
    const controller = tsCode(w.player['player-controller.ts'] ?? '');
    if (/\bcommands\b|\.(?:preview|finalize|reopen)\(|newCommandId|ReplayPlayerCommand/u.test(controller)) out.push('the player sends no command: it reads and plays what was opened (REPLAY-RECOVERY-01)');
    if (!/openOpened\(handoff\) \{/u.test(controller) || !/openSaved\(handoff\) \{/u.test(controller)) out.push('the player opens what the entry opened, and any Replay made before by its id');
    for (const [path, text] of w.frozen) {
      const expected = FROZEN.find(([candidate]) => candidate === path)?.[1];
      if (sha(text) !== expected) out.push(`${path}: changed`);
    }
    const service = w.frozen.find(([path]) => path === 'apps/api/src/replay/replay.service.ts')?.[1] ?? '';
    for (const line of G1_DECODE) if (!service.includes(line)) out.push('G-1: a fresh draft is listed with no version, and a contradiction is still refused');
    // Re-anchored by S8A-01 (0170): S7-04 adds no migration, and nothing after 0169 is a Replay migration.
    const later = w.migrations.filter((name) => name.slice(0, 4) > '0169');
    if (!w.migrations.some((name) => name.startsWith('0169_'))) out.push('0169 is missing');
    // RE-ANCHORED by S8B-07 CP1-A (2026-11-05, the Product Owner's S-1 option (a)): exactly one Replay migration may follow
    // 0169, the approved 0195 named in APPROVED_LATER_REPLAY_MIGRATIONS, matched by its whole file name. Any other is refused.
    for (const name of later) if (/replay/iu.test(name) && !APPROVED_LATER_REPLAY_MIGRATIONS.includes(name)) out.push(`a Replay migration follows 0169 (${name})`);
    return out;
  },

  navigationViolations(w) {
    const out = [];
    const depth = tsCode(w.depth);
    if (!depth.includes('const reachable = current && !settingsShown && !understandingShown;')) out.push('the depth beneath is kept, not rebuilt');
    if (!depth.includes('const personalOpen = personalReachable && !introductionsShown && !playerOpen;')) out.push('the depth beneath the passage is out of reach');
    // S8B-07 CP1-B RE-ANCHOR (2026-11-08, step 5): the player may carry this generation's original-audio surface (Sheet B),
    // and nothing else; it is still a passage of the Personal world only.
    // S8B-07 CP2-B G-1 RE-ANCHOR (the PO's "G-1 FINAL AUTHORIZATION" and the order to wire «إنشاء فيديو», 2026-11-30;
    // record §23.4 (6)): and, when this generation has a Replay Media origin, its «إنشاء فيديو» entry — nothing else.
    if (!/\{onSignOut !== undefined && area === 'MY_WORLD' \? <ReplayPlayer controller=\{replayPlayer\} language=\{locale\.language\} insets=\{edges\}(?: surface=\{replayAudioSurface\})?(?: \{\.\.\.\(replayVideoEntry === undefined \? \{\} : \{ video: replayVideoEntry \}\)\})? \/> : null\}/u.test(depth)) out.push('the player is a passage of the Personal world only');
    if (!/depth === 'ANALYSIS' \|\| playerOpen \? 'ANALYSIS'/u.test(depth)) out.push('the attention surface counts the passage as the Analysis');
    if (!/const openActivity = useCallback\(\(\) => \{\n\s+replayPlayer\.close\(\);/u.test(depth)) out.push('Activity closes the passage first');
    if ((depth.match(/replayPlayer\.close\(\);/gu) ?? []).length < 3) out.push('Direct Entry, Activity and public links each close the passage');
    for (const [name, text] of Object.entries(w.player)) {
      const code = tsCode(text);
      if (/expo-router|@react-navigation|useRouter|router\.push|Linking/u.test(code)) out.push(`${name}: no route and no link of its own`);
    }
    if (!/BackHandler\.addEventListener\('hardwareBackPress'/u.test(tsCode(w.player['ReplayPlayer.tsx'] ?? ''))) out.push('Android Back closes the passage');
    if (/replay/iu.test(tsCode(w.returnBar))) out.push('the Analysis return bar names no Replay');
    return out;
  },

  liveStateViolations(w) {
    const out = [];
    for (const [name, text] of Object.entries(w.player)) {
      const code = tsCode(text);
      if (/integration\/runtime|IntegrationRuntime|\.\.\/state'|useAndeelStore|createAndeelStore|createHistoricalProjectionCache|\.ingest\(|commitLiveEdge|conversation-session|ConversationSessionApiClient|setDraft|submitTurn/u.test(code)) {
        out.push(`${name}: nothing live enters, and no Replay state leaves`);
      }
      if (/createReplayViewpointStore|viewpoint-store/u.test(code)) out.push(`${name}: the viewpoint is the composite's own (T-13)`);
    }
    return out;
  },

  generationViolations(w) {
    const out = [];
    const runtime = tsCode(w.runtime);
    // S8B-07 CP1-B RE-ANCHOR (2026-11-08, step 5): the player may also take this generation's original-audio clock source
    // (Sheet B, the clock-source port), and nothing else; its transports are still that generation's own.
    // REPLAY-RECOVERY-01: without `commands` (the retired lifecycle); the reads and the history are still this generation's.
    if (!/replayPlayer: createReplayPlayerController\(\{\n\s+sessionId: bundle\.sessionId, reads: entry\.replayFor\(bundle\), history: entry\.replayHistoryFor\(bundle\), isCurrent,\n(?:\s+momentClock: replayAudio\.clockSource,\n)?\s+\}\),/u.test(runtime)) {
      out.push('one player per generation, on that generation\'s transports');
    }
    if (!/session\.replayPlayer\.retire\(\);\n\s+session\.replayEntry\.retire\(\);/u.test(runtime)) out.push('the player is retired with its generation');
    return out;
  },

  privacyViolations(w) {
    const out = [];
    for (const [name, text] of Object.entries(w.player)) {
      const code = tsCode(text);
      if (/\bscope\b|CONVERSATION_SESSION/u.test(code)) out.push(`${name}: F-2 - no Reading scope is read, shown or sent`);
      if (/console\.|telemetry|analytics|@sentry|crashlytics/iu.test(code)) out.push(`${name}: F-2 - nothing is logged or reported`);
    }
    const controller = tsCode(w.player['player-controller.ts'] ?? '');
    if (!controller.includes('export const REPLAY_READING_PACE = Object.freeze({ baseMs: 2500, perCharacterMs: 45, minMs: 3500, maxMs: 12000 });')) out.push('the declared reading pace');
    return out;
  },

  copyViolations(w) {
    const out = [];
    const copy = w.player['copy.ts'] ?? '';
    if (!copy.includes(COPY_GATE_CLOSED)) out.push("the S7-04 Copy Gate is CLOSED by the Product Owner's decision of 2026-10-20");
    const code = tsCode(copy).replace("export type ReplayPlayerCopyStatus = 'APPROVED' | 'LOCKED' | 'PROPOSED';", '');
    if (/status: 'PROPOSED'|enStatus: 'PROPOSED'|status: 'LOCKED'|enStatus: 'LOCKED'/u.test(code)
        || !code.includes("({ ar, en, status: 'APPROVED', enStatus: 'APPROVED', source:")) out.push('every S7-04 row is APPROVED, Arabic and English');
    const rows = [...code.matchAll(/^\s{2}(\w+): approved\(/gmu)].map((match) => match[1]);
    if (JSON.stringify(rows) !== JSON.stringify(COPY_ROWS)) out.push(`the 13 approved rows (found ${rows.join(', ')})`);
    // The words shown (each row's Arabic and English), not the rows' provenance notes.
    const shown = [...code.matchAll(/^\s{2}(\w+): approved\('([^']*)', (?:'([^']*)'|"([^"]*)")/gmu)].map((match) => [match[1], match[2], match[3] ?? match[4]]);
    if (JSON.stringify(shown) !== JSON.stringify(APPROVED_COPY)) out.push('every row says exactly the approved words');
    if (shown.some(([, ar, en]) => /صوت|فيديو|sound|audio|video/iu.test(`${ar} ${en}`))) out.push('no row claims sound or video');
    if (!copy.includes("'تُعرض الرسائل نصًّا بإيقاع مناسب للقراءة، لا بتوقيتها الأصلي.'")) out.push('the pacing line says the timing is not the original');
    for (const [name, text] of Object.entries(w.player)) {
      if (name !== 'copy.ts' && /[؀-ۿ]/u.test(tsCode(text))) out.push(`${name}: Arabic is written only in copy.ts`);
    }
    return out;
  },

  proofViolations(w) {
    const out = [];
    if (JSON.parse(w.mobilePkg).main !== 'expo-router/entry') out.push('the Product entry stays the Product entry');
    if (!w.selector.includes("process.env.S704_VISUAL_PROOF !== '1'")) out.push('the proof selector refuses without S704_VISUAL_PROOF=1');
    if (!/require\('\.\/replay-player-wire\.json'\)/u.test(w.fixture)) out.push('the proof serves the one real-path wire');
    if (!/playerServer\(\{ base: S704_PROOF_CONFIG\.apiBaseUrl, composition: true \}\)/u.test(w.proofWorld)) out.push('the proof build answers the Replay routes from the captured wire');
    if (!/<RuntimePhaseSurface runtime=\{runtime\} \/>/u.test(w.proofRoot)) out.push('the proof renders the production composition');
    for (const [path, text] of w.mobile) {
      if (/__fixtures__\/player-wire|replay-player-wire|S704ProofRoot|s704-proof/u.test(text)) out.push(`${path}: no production module reaches the proof`);
    }
    return out;
  },

  wiringViolations(w) {
    const out = [];
    const pkg = JSON.parse(w.pkg).scripts;
    if (pkg['test:s7-04-replay-player-navigation-contract'] !== 'node --test tests/s7-04-replay-player-navigation-contract.test.mjs') out.push('this contract script');
    if (!w.workflow.includes('run: npm run test:s7-04-replay-player-navigation-contract}')) out.push('CI runs this contract');
    return out;
  },

  recordViolations(w) {
    const out = [];
    if (w.record === null) return out;
    if (!w.record.includes('STOP — S7-04 FINAL MERGE REVIEW GATE')) out.push('the record stops at the final merge review gate');
    if (!w.record.includes('PRODUCT COPY GATE CLOSED')) out.push('the record carries the closed Copy Gate');
    for (const evidence of ['AUTOMATED TEST', 'RENDER PROOF ON THE REAL COMPOSITION', 'EMULATOR SCREENSHOT', 'REAL DEVICE TEST']) {
      if (!w.record.includes(evidence)) out.push(`the record names the evidence class ${evidence}`);
    }
    for (const finding of ['G-1', 'F-2', 'S7-05']) if (!w.record.includes(finding)) out.push(`the record carries ${finding}`);
    if (!/PR #349/u.test(w.record)) out.push('the record proves S7-03 merged via PR #349');
    if (w.state !== null && !/S7-03[^\n]*MERGED[^\n]*#349|#349[^\n]*S7-03/u.test(w.state)) out.push('Current State proves S7-03 merged via PR #349');
    // S7-05 RE-ANCHOR (2026-10-20): S7-04 merged through PR #350; the current task is S7-05, and S7-04 stands beneath it
    // as the previous task, as written at its closing change.
    // S8A-01 RE-ANCHOR (2026-10-21): S7-05 merged through PR #351; the current task is S8A-01, and S7-05 stands beneath it
    // as the previous task, as written at its closing change.
    // S8A-02 RE-ANCHOR (2026-10-23): S8A-01 merged through PR #353; the current task is S8A-02, and S8A-01 stands beneath it.
    // S8A-03 RE-ANCHOR (2026-10-23): S8A-02 merged through PR #354; the current task is S8A-03, and S8A-02 stands beneath it.
    // S8A-04 RE-ANCHOR (2026-10-24): S8A-03 merged through PR #355; the current task is S8A-04, and S8A-03 stands beneath it.
    // S8A-05 RE-ANCHOR (2026-10-26): S8A-04 merged through PR #358; the current task is S8A-05, and S8A-04 stands beneath it.
    // S8B-01 RE-ANCHOR (2026-10-28): S8A-05 merged through PR #363; Stage 8B starts and the current task is S8B-01, and
    // S8A-05 stands beneath it.
    // S8B-02 RE-ANCHOR (2026-10-30): S8B-01 merged through PR #366; the current task is S8B-02, and S8B-01 stands beneath it.
    // S8B-03 RE-ANCHOR (2026-10-31): S8B-02 merged through PR #368; the current task is S8B-03, and S8B-02 stands beneath it.
    if (w.map !== null && !/^> \*\*CURRENT IMPLEMENTATION TASK: S8B-03 — Personal Voice Notes\*\*/mu.test(w.map)) out.push('the Project Map names S8B-03 as current');
    if (w.map !== null && !/^> \*\(Previous, S8B-02, as written at its closing change; merged through PR #368:\)\* \*\*CURRENT IMPLEMENTATION TASK: S8B-02 — Voice Foundation\*\*/mu.test(w.map)) out.push('the Project Map keeps S8B-02 beneath S8B-03');
    if (w.map !== null && !/^> \*\(Previous, S8B-01, as written at its closing change; merged through PR #366:\)\* \*\*CURRENT IMPLEMENTATION TASK: S8B-01 — Voice Runtime Contract & Provider Evidence\*\*/mu.test(w.map)) out.push('the Project Map keeps S8B-01 beneath S8B-02');
    if (w.map !== null && /^> \*\*CURRENT IMPLEMENTATION TASK: S8B-01/mu.test(w.map)) out.push('the merged S8B-01 is no longer the current task');
    if (w.map !== null && !/^> \*\(Previous, S8A-05, as written at its closing change; merged through PR #363:\)\* \*\*CURRENT IMPLEMENTATION TASK: S8A-05 — Public World: Write Your Topic\*\*/mu.test(w.map)) out.push('the Project Map keeps S8A-05 beneath S8B-01');
    if (w.map !== null && !/^> \*\(Previous, S8A-04, as written at its closing change; merged through PR #358:\)\* \*\*CURRENT IMPLEMENTATION TASK: S8A-04 — Shared Social Understanding & Trusted Identity\*\*/mu.test(w.map)) out.push('the Project Map keeps S8A-04 beneath S8A-05');
    if (w.map !== null && !/^> \*\(Previous, S8A-03, as written at its closing change; merged through PR #355:\)\* \*\*CURRENT IMPLEMENTATION TASK: S8A-03 — Personal Understanding Reality\*\*/mu.test(w.map)) out.push('the Project Map keeps S8A-03 beneath S8A-04');
    if (w.map !== null && !/^> \*\(Previous, S8A-02, as written at its closing change; merged through PR #354:\)\* \*\*CURRENT IMPLEMENTATION TASK: S8A-02 — QANDEEL Conversational Personality & DeepSeek Real-Model Quality\*\*/mu.test(w.map)) out.push('the Project Map keeps S8A-02 as the previous task');
    if (w.map !== null && !/^> \*\(Previous, S8A-01, as written at its closing change; merged through PR #353:\)\* \*\*CURRENT IMPLEMENTATION TASK: S8A-01 — DeepSeek Production Integration & First Real Conversation\*\*/mu.test(w.map)) out.push('the Project Map keeps S8A-01 as the previous task');
    if (w.map !== null && !/^> \*\(Previous, S7-05, as written at its closing change; merged through PR #351:\)\* \*\*CURRENT IMPLEMENTATION TASK: S7-05 — Replay Final Integration, Device Proof & Stage Closure\*\*/mu.test(w.map)) out.push('the Project Map keeps S7-05 as the previous task');
    if (w.map !== null && !/^> \*\(Previous, S7-04, as written at its closing change; merged through PR #350:\)\* \*\*CURRENT IMPLEMENTATION TASK: S7-04 — Production Replay Player & Navigation\*\*/mu.test(w.map)) out.push('the Project Map keeps S7-04 as the previous task');
    if (w.state !== null && !/S7-04[^\n]*MERGED[^\n]*#350/u.test(w.state)) out.push('Current State proves S7-04 merged via PR #350');
    return out;
  },
};

test('S7-04 ships the player on the S7-03 composite and the one Living Analysis surface, with no API change, no route, no live state, and its gates in place', () => {
  const w = shipped();
  for (const [name, detector] of Object.entries(DETECTORS)) assert.deepEqual(detector(w), [], name);
});

const edit = (key, file, from, to) => () => {
  const w = shipped();
  if (file === '') {
    assert.ok(w[key].includes(from), `planted text not found in ${key}: ${from}`);
    return { ...w, [key]: w[key].replace(from, to) };
  }
  assert.ok(w[key][file].includes(from), `planted text not found in ${key}/${file}: ${from}`);
  return { ...w, [key]: { ...w[key], [file]: w[key][file].replace(from, to) } };
};
const editList = (key, path, from, to) => () => {
  const w = shipped();
  const entry = w[key].find(([candidate]) => candidate === path);
  assert.ok(entry && entry[1].includes(from), `planted text not found in ${path}`);
  return { ...w, [key]: w[key].map(([candidate, text]) => [candidate, candidate === path ? text.replace(from, to) : text]) };
};
const add = (key, path, text) => () => {
  const w = shipped();
  return Array.isArray(w[key]) ? { ...w, [key]: [...w[key], [path, text]] } : { ...w, [key]: { ...w[key], [path]: text } };
};

const PLANTED = [
  ['a Skia canvas in the player', 'graphicsViolations', add('player', 'Glow.tsx', "import { Canvas } from '@shopify/react-native-skia';")],
  ['an animation of its own', 'graphicsViolations', add('player', 'Fade.tsx', "import Animated from 'react-native-reanimated';")],
  ['an audio track', 'graphicsViolations', add('player', 'voice.ts', "import { Audio } from 'expo-av';")],
  ['a Replay map', 'graphicsViolations', add('player', 'ReplayMap.tsx', "import { MapSurface } from '../map';")],
  ['a share sheet', 'graphicsViolations', add('player', 'share.ts', "import { Share } from 'react-native';\nShare.share({ message: '' });")],
  ['the composite replaced', 'graphicsViolations', edit('player', 'ReplayPlayer.tsx', '<ReplayMomentComposite ', '<View ')],
  ['the transport back in the temporal slot', 'graphicsViolations', edit('player', 'ReplayPlayer.tsx', 'top={top} controls={controls}\n', 'top={top} controls={controls} timeline={rail}\n')],
  ['the composite given a Timeline', 'graphicsViolations', edit('composite', '', 'timeline={null}', 'timeline={controls}')],
  ['the Call Rail as the transport', 'graphicsViolations', edit('player', 'ReplayPlayer.tsx', "import { replayPlayerCopy } from './copy';", "import { replayPlayerCopy } from './copy';\nimport { CallRail } from '../iconography';")],
  ['a generic play glyph', 'graphicsViolations', edit('glyphs', '', '"d": "M8.4 6.6v10.8', '"d": "M8 5v14')],
  ['a generic pause glyph', 'graphicsViolations', edit('glyphs', '', '"x": 7,\n          "y": 6,', '"x": 6,\n          "y": 5,')],
  ['text labels again', 'graphicsViolations', edit('player', 'ReplayPlayer.tsx', "<Glyph name={view.playing ? 'pause' : 'play'}", "<Text>{label}</Text><Mark name={view.playing ? 'pause' : 'play'}")],
  // CP2-A.1 correction round re-anchor: the retired Spine's plants, carried to the one timeline.
  ['the Spine back on the Replay', 'graphicsViolations', edit('player', 'ReplayPlayer.tsx', "import { ReplayTimelineBar } from './ReplayTimelineBar';", "import { ReplayTimelineBar } from './ReplayTimelineBar';\nimport { ReplaySpine } from './ReplaySpine';")],
  ['a second timeline', 'graphicsViolations', edit('player', 'ReplayPlayer.tsx', '    <ReplayTimelineBar\n', '    <><ReplayTimelineBar {...props} /><ReplayTimelineBar\n')],
  ['a timeline seek that commits a TC', 'graphicsViolations', edit('player', 'ReplayPlayer.tsx', 'controller.seekTo(target.ordinal, target.offsetMs)', 'composite.commit(target.ordinal)')],
  ['a Live terminal on the timeline', 'graphicsViolations', edit('player', 'ReplayTimelineBar.tsx', "import type { ChromeLanguage } from '../orientation-chrome';", "import type { ChromeLanguage } from '../orientation-chrome';\nimport { LiveTerminal } from '../iconography';")],
  ['a motion of the timeline’s own', 'graphicsViolations', edit('player', 'ReplayTimelineBar.tsx', "import { Gesture, GestureDetector } from 'react-native-gesture-handler';", "import { Gesture, GestureDetector } from 'react-native-gesture-handler';\nimport Animated, { withTiming } from 'react-native-reanimated';")],
  ['a clock of the timeline’s own', 'graphicsViolations', edit('player', 'ReplayTimelineBar.tsx', 'const shownMs = Math.round(shown * total);', 'const shownMs = Math.round(shown * total);\n  setInterval(() => undefined, 100);')],
  ['the live store on the timeline', 'graphicsViolations', edit('player', 'ReplayTimelineBar.tsx', "import type { ChromeLanguage } from '../orientation-chrome';", "import type { ChromeLanguage } from '../orientation-chrome';\nimport { useAndeelStore } from '../state';")],
  ['an animation in the player', 'graphicsViolations', edit('player', 'ReplayPlayer.tsx', "import { ReplayTimelineBar } from './ReplayTimelineBar';", "import { ReplayTimelineBar } from './ReplayTimelineBar';\nimport Animated from 'react-native-reanimated';")],
  ['the three points reused for omissions', 'graphicsViolations', edit('player', 'ReplayTimelineBar.tsx', 'const RAIL = 3;', 'const RAIL = 3;\nconst { discontinuity } = P2_SPINE;')],
  ['the pace paragraph back in the band', 'graphicsViolations', edit('composite', '', '{controls.instrument}', '{controls.instrument}\n        {controls.note}')],
  ['the omission no longer said in words', 'graphicsViolations', edit('composite', '', 'testID="andeel-replay-gap"', 'testID="andeel-replay-omitted"')],
  ['the controls scrolled away with the message', 'graphicsViolations', edit('composite', '', '<ScrollView ref={reader} testID="andeel-replay-moment-reading"', '<View testID="andeel-replay-moment-reading"')],
  ['the reading scrolled to a new moment with motion', 'graphicsViolations', edit('composite', '', 'scrollTo({ y: 0, animated: false })', 'scrollTo({ y: 0, animated: true })')],
  ['an S7-03 consumer measured too', 'graphicsViolations', edit('composite', '', 'onLayout={controls === null ? undefined : onRect}', 'onLayout={onRect}')],
  ['a band cap guessed', 'graphicsViolations', edit('composite', '', "recompositionPlan(surface, { support: 'CHROME_ONLY' }).support.chromePoints", 'surface.height / 2')],
  // REPLAY-RECOVERY-01: the three lifecycle-client plants planted into a client that is retired; they become its return.
  ['the retired lifecycle client restored', 'apiViolations', () => ({ ...shipped(), client: "export class ReplayLifecycleApiClient { preview() { return this.command(replayId, 'preview', { commandId }, x); } }" })],
  ['the lifecycle seam restored', 'apiViolations', edit('entry', '', 'replayHistoryFor(bundle', 'replayLifecycleFor(bundle) { return new ReplayLifecycleApiClient(); },\n    replayHistoryFor(bundle')],
  ['a command back in the player', 'apiViolations', edit('player', 'player-controller.ts', 'openSaved(handoff) {', 'finalizeSaved(handoff) { void commands.finalize(handoff); },\n    openSaved(handoff) {')],
  ['a changed Replay service', 'apiViolations', editList('frozen', 'apps/api/src/replay/replay.service.ts', 'export class ReplayService', 'export class ReplayService2')],
  ['G-1 hidden as a success', 'apiViolations', editList('frozen', 'apps/api/src/replay/replay.service.ts', 'versionId === null ? row.current_version_finalized !== false :', 'versionId === null ? false :')],
  ['G-1 left failing', 'apiViolations', editList('frozen', 'apps/api/src/replay/replay.service.ts', 'versionId === null ? row.current_version_finalized !== false :', 'versionId === null ? finalized !== null :')],
  ['an S7-02 approved row reworded', 'apiViolations', editList('frozen', 'apps/mobile/src/replay-entry/copy.ts', "ar: 'هذا غير متاح الآن.'", "ar: 'غير متاح.'")],
  ['a new migration', 'apiViolations', () => ({ ...shipped(), migrations: [...shipped().migrations, '0170_replay_player_v1.sql'] })],
  // S8B-07 CP1-A: the S-1 exception admits the one approved file name and nothing near it.
  ['a later Replay migration after the approved 0195', 'apiViolations', () => ({ ...shipped(), migrations: [...shipped().migrations, '0196_s8b_07_replay_original_audio_source_truth_v2.sql'] })],
  ['a second Replay migration numbered 0195', 'apiViolations', () => ({ ...shipped(), migrations: [...shipped().migrations, '0195_replay_shared_surface_v1.sql'] })],
  ['the approved 0195 name with a suffix', 'apiViolations', () => ({ ...shipped(), migrations: [...shipped().migrations, '0195_s8b_07_replay_original_audio_source_truth_v1.sql.bak'] })],
  ['an unapproved Replay migration in upper case', 'apiViolations', () => ({ ...shipped(), migrations: [...shipped().migrations, '0197_REPLAY_render_v3.sql'] })],
  ['the depth beneath rebuilt', 'navigationViolations', edit('depth', '', 'const personalOpen = personalReachable && !introductionsShown && !playerOpen;', 'const personalOpen = personalReachable && !introductionsShown;')],
  ['the player in every world', 'navigationViolations', edit('depth', '', "{onSignOut !== undefined && area === 'MY_WORLD' ? <ReplayPlayer", "{onSignOut !== undefined ? <ReplayPlayer")],
  ['Activity opened beneath the passage', 'navigationViolations', edit('depth', '', 'const openActivity = useCallback(() => {\n    // S7-04: Activity is not entered from beneath the Replay passage; the passage closes first.\n    replayPlayer.close();', 'const openActivity = useCallback(() => {')],
  ['a route of its own', 'navigationViolations', add('player', 'route.ts', "import { useRouter } from 'expo-router';")],
  ['Back not handled', 'navigationViolations', edit('player', 'ReplayPlayer.tsx', "BackHandler.addEventListener('hardwareBackPress'", "BackHandler.addEventListener('blur'")],
  ['the live store in the player', 'liveStateViolations', add('player', 'live.ts', "import { useAndeelStore } from '../state';")],
  ['a viewpoint opened by the player', 'liveStateViolations', add('player', 'viewpoint.ts', "import { createReplayViewpointStore } from '../replay-composite/viewpoint-store';")],
  ['a draft written into the Conversation', 'liveStateViolations', add('player', 'quote.ts', 'export const quote = (c: { setDraft(t: string): void }) => c.setDraft("x");')],
  ['a player shared across generations', 'generationViolations', edit('runtime', '', 'reads: entry.replayFor(bundle), history: entry.replayHistoryFor(bundle)', 'reads: sharedReads, history: entry.replayHistoryFor(bundle)')],
  ['a player never retired', 'generationViolations', edit('runtime', '', '    session.replayPlayer.retire();\n', '')],
  ['the Reading scope read', 'privacyViolations', add('player', 'scope.ts', 'export const s = (r: { scope: string }) => r.scope;')],
  ['a log line', 'privacyViolations', add('player', 'log.ts', 'console.log("moment");')],
  ['a different pace', 'privacyViolations', edit('player', 'player-controller.ts', 'baseMs: 2500', 'baseMs: 900')],
  ['a reopened S7-04 Copy Gate', 'copyViolations', edit('player', 'copy.ts', COPY_GATE_CLOSED, 'S7-04 PRODUCT COPY GATE — OPEN')],
  ['the English left unapproved', 'copyViolations', edit('player', 'copy.ts', "status: 'APPROVED', enStatus: 'APPROVED', source:", "status: 'APPROVED', enStatus: 'PROPOSED', source:")],
  ['an approved word changed', 'copyViolations', edit('player', 'copy.ts', "'Replay moments'", "'The moments'")],
  ['the Arabic of reopenedNotice reworded', 'copyViolations', edit('player', 'copy.ts', "'أصبحت إعادة العرض مسودة يمكن تعديلها.'", "'عادت إعادة العرض مسودة.'")],
  ['a sound claim', 'copyViolations', edit('player', 'copy.ts', "play: approved('تشغيل',", "play: approved('تشغيل الصوت',")],
  ['Arabic written in the view', 'copyViolations', add('player', 'Label.tsx', "export const label = 'تشغيل';")],
  ['the Product entry replaced', 'proofViolations', edit('mobilePkg', '', '"main": "expo-router/entry"', '"main": "src/integration/__validation__/s704-proof-entry.tsx"')],
  ['a production module reaching the proof', 'proofViolations', add('mobile', 'apps/mobile/src/replay-player/x.ts', "import { playerServer } from './__fixtures__/player-wire';")],
  ['an unguarded selector', 'proofViolations', edit('selector', '', "process.env.S704_VISUAL_PROOF !== '1'", 'false')],
  ['this contract left out of CI', 'wiringViolations', edit('workflow', '', 'run: npm run test:s7-04-replay-player-navigation-contract}', 'run: true}')],
  ['a missing review gate', 'recordViolations', () => ({ ...shipped(), record: (shipped().record ?? 'STOP — S7-04 FINAL MERGE REVIEW GATE').replace('STOP — S7-04 FINAL MERGE REVIEW GATE', 'merged') })],
];

for (const [name, detector, plant] of PLANTED) {
  test(`the ${detector} detector catches ${name}`, () => {
    assert.notDeepEqual(DETECTORS[detector](plant()), [], name);
  });
}

test('S8B-07 CP1-A: the S-1 re-anchor admits exactly the approved 0195, and the guard still holds after 0169', () => {
  const w = shipped();
  assert.deepEqual([...APPROVED_LATER_REPLAY_MIGRATIONS], ['0195_s8b_07_replay_original_audio_source_truth_v1.sql',
    '0202_s8b_07_replay_historical_availability_v1.sql', '0205_intel_live_01_replay_attention_read_v1.sql',
  '0206_s8b_07_replay_export_audio_v1.sql', '0207_s8b_07_replay_distribution_delivery_v1.sql',
  '0208_s8b_07_replay_dist_01_v1.sql', '0209_replay_recovery_01_source_first_v1.sql',
  '0246_intel_semantic_review_01_replay_recording_erasure_v1.sql', '0254_intel_semantic_review_01_replay_public_erasure_v1.sql']);
  for (const name of APPROVED_LATER_REPLAY_MIGRATIONS) assert.ok(w.migrations.includes(name), name + ' is in the repository');
  assert.deepEqual(DETECTORS.apiViolations(w), [], 'the approved 0195 is admitted');
  const later = w.migrations.filter((name) => name.slice(0, 4) > '0169' && /replay/iu.test(name));
  assert.deepEqual(later, [...APPROVED_LATER_REPLAY_MIGRATIONS], 'no other Replay migration follows 0169');
  const refused = DETECTORS.apiViolations({ ...w, migrations: [...w.migrations, '0198_replay_any_v1.sql'] });
  assert.deepEqual(refused, ['a Replay migration follows 0169 (0198_replay_any_v1.sql)']);
});

test('this contract is registered at the root and runs once in API CI', () => {
  const w = shipped();
  assert.deepEqual(DETECTORS.wiringViolations(w), []);
  assert.equal(w.workflow.split('run: npm run test:s7-04-replay-player-navigation-contract}').length - 1, 1);
});
