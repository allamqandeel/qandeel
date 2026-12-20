// S7-03 - static contract for the Historical Replay composite visual proof (apps/mobile/src/replay-composite, the read-only
// client apps/mobile/src/runtime-entry/replay-history-api.ts, and the real-path proof chain behind tests/fixtures/
// s7-03-replay-history). The Jest suites prove behaviour; this contract pins the shape those proofs rely on:
//
//   - the composite renders through the EXISTING Living Analysis components (LivingAnalysisSurface, T-04 MapSurface,
//     T-04's own context derivation, T-06's own commitMoment) and has no map, canvas, Skia, animation or copy of
//     LivingAnalysisMap of its own (Product Owner: «الجرافيك ملك نظام Living Analysis الحالي»);
//   - no Replay state enters the live conversation and nothing live enters the Replay viewpoint: no integration runtime,
//     no projection cache, no ingestion, no Live act, and the viewpoint store has no Map, Temporal or Return authority;
//   - no model and no new analysis at display time; the client only GETs the three S7-01 reads;
//   - the Replay engine is independent of the graphics: the API module and migration 0169 name no composite or Living
//     Analysis code, and the adapter speaks the frozen T-03C `HistoricalDisclosure`;
//   - the frozen authority and privacy files are byte-identical to the branch base (criterion 12);
//   - the gap G-1 bridge stays sound: no T-04 consumer reads `scene.liveHead` or `scene.sealed`;
//   - the S7-03 Product Copy Gate is CLOSED (Product Owner, 2026-10-19): the 14 Arabic rows are APPROVED and pinned
//     word for word, and the S7-02 approved rows are reused, not rewritten. Re-anchored by S7-05 (Product Owner decision
//     D2, 2026-10-20): every English row, position and gap included, is APPROVED and pinned word for word;
//   - the proof build is validation-only and the derived gap specimen is labelled; the record stops at the review gate.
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

const COMPOSITE = 'apps/mobile/src/replay-composite';
const CLIENT = 'apps/mobile/src/runtime-entry/replay-history-api.ts';
const RECORD = 'docs/e2e/QANDEEL_S7_03_IMPLEMENTATION_RECORD_v1.md';
const COPY_GATE_CLOSED = 'S7-03 PRODUCT COPY GATE — CLOSED — 2026-10-19';
// The 14 Arabic rows the Product Owner APPROVED on 2026-10-19, exactly as proposed (the two counting templates by their
// source text). Not one character may change without a new decision.
const ARABIC_APPROVED = [
  "'هذه النسخة من إعادة العرض لم تعد الحالية.'",
  "'تغيّرت الرسائل الأصلية بطريقة لا تسمح بعرضها كما كانت.'",
  "'الرسائل الأصلية غير متاحة الآن.'",
  "'التحليل المحفوظ لهذه اللحظات غير مكتمل.'",
  "'الرسائل الأصلية: متاحة.'",
  "'الرسائل الأصلية: غير متاحة الآن.'",
  "'التحليل المحفوظ: محفوظ كما كان.'",
  "'التحليل المحفوظ: غير مكتمل.'",
  "'لا يُعرض التحليل من دون الرسائل التي يخصّها.'",
  "'التحليل كما كان عند هذه اللحظة غير متاح الآن.'",
  "'تعذّر عرض التحليل الآن. هذا لا يعني أنه غير موجود.'",
  "'لا يتوفر تحليل محفوظ لهذه المحادثة، فلا يمكن إعادة عرضها.'",
  'ar: (ordinal: number, count: number) => `في إعادة العرض: ${ordinal} من ${count}.`,',
  'ar: (count: string) => `لم تُعرض هنا ${count} من المحادثة.`,',
];
// S7-05 RE-ANCHOR (2026-10-20, Product Owner decision D2): the 14 English rows APPROVED word for word, the two counting
// templates by their source text (docs/e2e/QANDEEL_S7_05_IMPLEMENTATION_RECORD_v1.md). The Arabic above is unchanged.
const ENGLISH_APPROVAL = 'S7-05 ENGLISH COPY APPROVAL — 2026-10-20, Product Owner decision D2: the English of all 14 S7-03 rows (position and gap included) APPROVED word for word; no Arabic row changed';
const ENGLISH_APPROVED = [
  "'This version of the Replay is no longer current.'",
  `"The original messages have changed, so they can't be shown as they were."`,
  `"The original messages aren't available right now."`,
  "'The saved analysis of these moments is incomplete.'",
  "'Original messages: available.'",
  "'Original messages: not available right now.'",
  "'Saved analysis: kept as it was.'",
  "'Saved analysis: incomplete.'",
  `"The analysis isn't shown without the messages it belongs to."`,
  `"The analysis as it was at this moment isn't available right now."`,
  `"The analysis couldn't be displayed right now. This doesn't mean it doesn't exist."`,
  `"There's no saved analysis of this conversation, so it can't be replayed."`,
  'en: (ordinal: number, count: number) => `In the Replay: ${ordinal} of ${count}.`,',
  "en: (count: string) => `${count} of the conversation ${count.startsWith('1 ') ? 'is' : 'are'} not shown here.`,",
];

/** Criterion 12: the frozen authority and privacy files, byte-identical to the branch base 3ad4e414 (LF-normalised). */
const FROZEN = [
  // COSMOS-INT-01 D-1 CONTROLLED RE-ANCHOR (Product Owner, 2026-11-15: controlled authority port of MAP-CLOSE-01 CA-Z1 / CA-O1 /
  // CA-O2, approved 2026-11-14): a pinch's step carries where the fingers were (CA-Z1: MapSurface passes them with its envelope to
  // the same ZOOM_SEMANTIC; the world view's step type gains the optional point); once the reader has acted, MapSurface holds its
  // anchor when only the band below the world changes (CA-O1, useSteadyEnvelope, presentation only); the Personal chrome band keeps
  // the end of its words in view so Back stays under the finger (CA-O2: LivingAnalysisSurface passes anchorEnd for a world with
  // time; nothing hidden, every word still reachable by scrolling and by every accessible route). Replay's chrome, the projection, the Map, every
  // act, word, route and refusal are unchanged. Previous pins: LivingAnalysisSurface 08687f8e, MapSurface 5f5d7551, WorldViewSurface
  // f5ccf758.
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
  ['apps/mobile/src/map/renderer/WorldViewSurface.tsx', 'acf84151abbf02663b569fe2105f8dd85c40062f21f5e9d78b075ab9e6e3c645'],
  ['apps/mobile/src/map/projection/map-scene.ts', '786ebb669163840421450f388bce887cbc9212389d517fb41d43abb7d0867061'],
  ['apps/mobile/src/map/inspection/map-actions.ts', 'e740b74bbc239024858c6c5bfcbf7365c332f9d49e1f6b8e8fbc67c916f2cd2f'],
  ['apps/mobile/src/map/inspection/entitlement.ts', '797a1d7eb934b93c0671a6cd4c1648089840a8662ed61814d5f265b189fc25c1'],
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
  // COSMOS E-2 corrections, Slice A CONTROLLED RE-ANCHOR (Product Owner decisions D-3 / D-4 of 2026-11-20; contract §31): the
  // frozen wire grows ADDITIVELY — every disclosed Thread now carries its name (`name: { text, source }`, a user alias over the
  // grounding wording, else NONE) and where it was established (`origin: { sessionId, sp }`, null only on the frozen Replay
  // wire, whose decoder states NONE / null honestly: Replay re-derives no name). The Personal PEEK shows the name beneath the
  // family word and offers Name this topic / Open where it began; no Replay surface mounts or reads this composition, so
  // Replay's chrome, acts, words, routes and refusals are unchanged. Every frozen field keeps its meaning.
  // Previous pins: LivingAnalysisMap 58c1adbf, historical-projection-wire 7bc8f628, historical-projection.d.ts 17b9e915.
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
  // COSMOS E-2 CONTROLLED RE-ANCHOR (Product Owner directive "COMPLETE ALL CORRECTIONS BEFORE FINAL CI", 2026-11-21;
  // contract §31.10; migration 0200, PG-02 / INTEL-TM-01): each Reading carries its served reliance `evidenceChange`; a withheld Reading carries no words of its own and is refused whole otherwise; every frozen field keeps its meaning. Previous pin: 4c3fd718.
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1, amendment R-8; a declared re-anchor): the wire admits the QANDEEL_NAME source. Previous pin f2551300.
  // RE-ANCHORED by MAP-RECOVERY-01 (the PO's Final Correction & Completion Authorization, 2026-12-02; a declared re-anchor): FIX-2 - the disclosure wire decodes the WORLD rung's relations strictly (INCOHERENT_FAMILY otherwise). Previous pin a007deae.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, 2026-12-15; a declared re-anchor): a Thread's origin may be null (a topic kept after its founding conversation was deleted, migration 0256), and only when it is not established in this Session (INCOHERENT_FAMILY otherwise); every other field keeps its meaning. Previous pin f9cfa1fa.
  ['apps/mobile/src/projection/historical-projection-wire.ts', '71af37d640e439b0cb0b5d5b6119e47304d8f3cbb52cbd5050cca40dc6d8c0d1'],
  ['apps/mobile/src/state/store.ts', '3177b9b6a322dc506a5095018b4dd9b14dddacc21bcfd77297decd5dbe62fff3'],
  // COSMOS E-2 CONTROLLED RE-ANCHOR (Product Owner directive "COMPLETE ALL CORRECTIONS BEFORE FINAL CI", 2026-11-21;
  // contract §31.10; migration 0200, PG-02 / INTEL-TM-01): DisclosedReading gains `evidenceChange` (null only where the serving projection is the frozen V1 a Replay moment reads) and its `statement` is null exactly when withheld; every other field is unchanged. Previous pin: 8a7dd96e.
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1, amendment R-8; a declared re-anchor): the closed name-source set gains QANDEEL_NAME (below USER_ALIAS). Previous pin de40d62c.
  // RE-ANCHORED by MAP-RECOVERY-01 (the PO's Final Correction & Completion Authorization, 2026-12-02; a declared re-anchor): FIX-2 - DisclosedWorldRung.relations (ThreadRelationKind, DisclosedThreadRelation). Previous pin 9dc19efa.
  // SEMANTIC-ZOOM-RICHNESS-01 RE-ANCHOR (packages/runtime/src/historical-projection.d.ts) - the Product Owner's CP-1 / CP-2 authorization, 2026-12-03; a declared
  // re-anchor: the wire grows ADDITIVELY by `DisclosedHistoricalEvidence` (a Replay Reading's reliance AT TC, amendment H-2); every frozen field keeps its meaning. Previous pin: 3c5224d5.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, 2026-12-15; a declared re-anchor): DisclosedThread.origin's comment names the second reason it may be null (a topic kept after its founding conversation was deleted, migration 0256); the type is unchanged. Previous pin 1ab5fa03.
  ['packages/runtime/src/historical-projection.d.ts', '00f8c0d650155e2020e47c110c50b8ccb6022676fd7cbd032da531954170ec95'],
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
  // ABSENT); every other read, decoder and route is unchanged. Previous pin: fe23127c.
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
  // re-anchor): the four G-1 answers' types (bounded words), additive only; every existing read, decoder and route is unchanged. Previous pin: c5854aa5.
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
  // S7-04 RE-ANCHOR (2026-10-19): the S7-02 Replay read keeps the current version the S7-01 read already answered
  // (`currentVersion`: its id, its revision, whether it is the private copy) - no new server field, no new route.
  // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0, a declared
  // re-anchor): the draft commands are retired; the client's one command is the open act, whose body names only the
  // command, the Session and what is opened; the three reads are unchanged. Previous pin: 83df75fb.
  ['apps/mobile/src/runtime-entry/replay-api.ts', '1e5c5aeddbb55481170155506fcdf8e481a3bf76b31bd1f72d833838d344f1ef'],
  // S7-05 RE-ANCHOR (2026-10-20, Product Owner decision D2: the English of every S7-02 row and of the count APPROVED word for word; no Arabic changed).
  ['apps/mobile/src/replay-entry/copy.ts', 'e3afc223476941ce0e7d060947a3138da2a2eefee1d0ebfb31b7773f88d6aeaa'],
];

// REPLAY-COSMOS-01: the Replay's COSMOS stage.
const COSMOS_STAGE = 'apps/mobile/src/replay-cosmos';

const shipped = () => {
  const composite = files(COMPOSITE).filter((path) => /\.(ts|tsx)$/u.test(path) && !/\/__(tests|fixtures)__\//u.test(path));
  return {
    composite: Object.fromEntries(composite.map((path) => [path.slice(COMPOSITE.length + 1), read(path)])),
    cosmos: Object.fromEntries(files(COSMOS_STAGE).filter((path) => /\.(ts|tsx)$/u.test(path) && !/\/__(tests|fixtures)__\//u.test(path)).map((path) => [path.slice(COSMOS_STAGE.length + 1), read(path)])),
    client: read(CLIENT),
    fixture: read(`${COMPOSITE}/__fixtures__/replay-wire.ts`),
    mobile: files('apps/mobile/src').filter((path) => /\.(ts|tsx)$/u.test(path) && !/\/__(tests|fixtures|validation)__\//u.test(path)).map((path) => [path, read(path)]),
    frozen: FROZEN.map(([path]) => [path, read(path)]),
    api: files('apps/api/src/replay').filter((path) => /\.ts$/u.test(path) && !/\.spec\.ts$/u.test(path)).map((path) => [path, read(path)]),
    migration: read('database/migrations/0169_replay_personal_secure_integration_erasure_v1.sql'),
    proofRoot: read('apps/mobile/src/integration/__validation__/S703ProofRoot.tsx'),
    selector: read('apps/mobile/scripts/select-s703-proof-entry.mjs'),
    mobilePkg: read('apps/mobile/package.json'),
    pkg: read('package.json'),
    workflow: read('.github/workflows/api-ci.yml'),
    record: readIfPresent(RECORD),
    state: readIfPresent('ANDEEL_CURRENT_STATE.md'),
    map: readIfPresent('ANDEEL_PROJECT_MAP.md'),
  };
};

const DETECTORS = {
  rendererViolations(w) {
    const out = [];
    const view = tsCode(w.composite['ReplayMomentComposite.tsx'] ?? '');
    if (!/import \{ LivingAnalysisSurface \} from '\.\.\/living-analysis';/u.test(view)) out.push('the screen is the ONE LivingAnalysisSurface');
    // REPLAY-COSMOS-01 RE-ANCHOR (PO directive "REPLAY-LOCAL-02 Mandatory Scope Amendment", 2026-11-22; the G-5 graphics
    // assertion is replaced, not deleted): the world was T-04's MapSurface; it is now the production COSMOS stage of the
    // Replay, drawn only when T-04's own context for the viewpoint's moment is ok, and fed the SAME controller, version,
    // moments and viewpoint Session as the chrome (source truth). The COSMOS stage's own rules are `cosmosViolations`.
    if (!/import \{ mapInspectionContext, mapProjectionRequest \} from '\.\.\/map';/u.test(view)) out.push('the world is gated on T-04 context for the viewpoint');
    if (!/import \{ ReplayCosmosWorld \} from '\.\.\/replay-cosmos';/u.test(view)) out.push('the world is the Replay COSMOS stage');
    if (!/context === null \|\| !context\.ok \|\| request === null \? null : \(\s*<ReplayCosmosWorld controller=\{controller\} version=\{version\} moments=\{moments\} sessionId=\{request\.sessionId\}/u.test(view)) out.push('the COSMOS stage is given the composite controller, version, moments and viewpoint, only over T-04 context');
    if (/MapSurface/u.test(view)) out.push('no second world beside the COSMOS stage');
    if (!/import \{ commitMoment \} from '\.\.\/temporal-navigation';/u.test(view)) out.push('a moment change is T-06 commitMoment');
    if ((view.match(/timeline=\{null\}/gu) ?? []).length < 1) out.push('no Timeline: the player is S7-04');
    for (const [name, text] of Object.entries(w.composite)) {
      const code = tsCode(text);
      if (/@shopify\/react-native-skia|react-native-reanimated|\bAnimated\b|LayoutAnimation|\bCanvas\b/u.test(code)) out.push(`${name}: no drawing or motion of its own`);
      if (/integration\/composition|LivingAnalysisMap|WorldCanvas|MapCanvas|placeScene|world-chroma|world-visual/u.test(code)) out.push(`${name}: no copy or reach into the Map's graphics`);
      if (/function\s+\w*Map\w*\s*\(|const\s+\w*Map\w*\s*=\s*\(/u.test(code)) out.push(`${name}: no Replay map`);
    }
    return out;
  },

  // REPLAY-COSMOS-01: the Replay's COSMOS stage. The production engine only, no gesture, no wall clock, nothing live,
  // and every disclosure behind the S7-03 adapter and the no-future guards.
  cosmosViolations(w) {
    const out = [];
    const c = (name) => tsCode(w.cosmos[name] ?? '');
    const frame = c('frame.tsx');
    if (!/import \{ Lens, PlateFill, RungDraws, VOID \} from '\.\.\/cosmos\/skia\/parts';/u.test(frame)) out.push('the frame is drawn by the production COSMOS parts');
    // RE-ANCHORED by SEMANTIC-ZOOM-RICHNESS-01 CP-1 (the Product Owner's CP-1 / CP-2 authorization, 2026-12-03; a declared
    // re-anchor): the frame also takes the word labels' line height from the SAME production label module.
    // RE-ANCHORED by SEMANTIC-ZOOM-RICHNESS-01 Knowledge Bloom (directive 2026-12-04; a declared re-anchor): and each
    // label's faint leader (`leaderOf`), from the same module.
    // RE-ANCHORED again (Knowledge Bloom clarification, 2026-12-04; declared): the leaders and the words' veils come from
    // the same module's one underlay (`bloomUnderlayOf`, drawn by `bloomUnderlayElements` in BLOOM_LEADER / BLOOM_VEIL).
    if (!/import \{ BLOOM_LEADER, BLOOM_VEIL, bloomUnderlayElements, bloomUnderlayOf, placeLabels, WORD_LINE_HEIGHT, type BloomVeil, type PlacedLabel \} from '\.\.\/cosmos\/skia\/CosmosCanvas';/u.test(frame)) out.push('labels are laid out by the production placeLabels');
    if (!/knowledgeAt\(scene\.timeline, t\)/u.test(frame)) out.push('the knowledge drawn at t is the timeline knowledge');
    const history = c('history.ts');
    if (!/discloseReplayMoment\(version, moment, analysis\.analysis\)/u.test(history) || !/mapInspectionContext\(disclosed\.entry,/u.test(history)) out.push('every stage passes the S7-03 adapter and the T-04 scene derivation');
    // RE-ANCHORED by MAP-RECOVERY-01 FIX-2 (PO 2026-12-02; a declared re-anchor): the chain also draws the relations known
    // at the moment's TC (the existing strand); still no inspection focus.
    // RE-ANCHORED by SEMANTIC-ZOOM-RICHNESS-01 CP-1 (2026-12-03; a declared re-anchor): each rung also carries its own
    // moment read's words (amendment H-2), through the same production chain; still no inspection focus, still no track.
    if (!/personalScene\(scene, null, rtl, ORIGIN, names, relations, undefined, words\[rung\] \?\? undefined\)/u.test(c('stages.ts'))) out.push('the production Personal chain, with no inspection focus');
    // PR #404 RB-1 RE-ANCHOR (PO RB-1 S1–S3 authorisation, 2026-11-23: NO ANALYSIS BEFORE SPEECH): the guard gains the
    // moment's completion (an audio window's END), and a missing availability is never filled in. Previous pin:
    // Math.max(available, m.windowStartMs, previous) with `recorded ?? m.windowStartMs`.
    const timeline = c('timeline.ts');
    // RE-ANCHORED by RECOVERY-01 Task 10 (QRE-02, the closing sequence): the instant also takes notBefore (a trailing
    // AFTER_END moment of a certifying run is never shown before the recordings' end). Every earlier bound is kept.
    if (!/Math\.max\(available, notBefore, m\.windowStartMs, m\.completeAtMs, previous\)/u.test(timeline)) out.push('a disclosure never precedes its availability, its moment, its speech, or the knowledge it contains');
    if (!/const available = recorded \?\? -Infinity;/u.test(timeline)) out.push('a missing availability is never filled in with a time');
    // RB-2 / S4 RE-ANCHOR (PO S4 execution directive, 2026-11-24; RB-2 contract v1.1 §6.2 / §7): availability is typed
    // (RECORDED{atMs} | AFTER_END | UNRECORDED) and the policy is the caller's `mode`. Previous pin:
    // `availability: d.recorded === null ? options.unrecorded : 'RECORDED'`. The label of an uncertified disclosure is now
    // the one named policy written out; its plant (passed off as RECORDED) is kept, and the certified path gains its own.
    if (!/availability: d\.recorded === null \? 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' : 'RECORDED'/u.test(timeline)) out.push('a missing availability is named, never RECORDED');
    // S4-CORRECTION-01 RE-ANCHOR (the Product Owner's decision of 2026-11-24 on PR #413, superseding S4's display policy):
    // a disclosure at the PRESENTATION's end is the closing knowledge (drawn only at t = durationMs); one at or after the end
    // of a shorter scope is still listed after it. Previous pin: `if (d.at >= endMs) { afterEnd.push(d.m.ordinal); continue; }`.
    if (!/if \(d\.at >= endMs\) \{\n\s+if \(endMs === totalMs\) \{ closing\.push\(d\.m\.ordinal\); if \(d\.recorded === null\) unrecorded\.push\(d\.m\.ordinal\); \} else afterEnd\.push\(d\.m\.ordinal\);/u.test(timeline)) out.push('a disclosure at or after the end is listed (the closing knowledge at the presentation\'s end), never pulled back into the last frame');
    // RE-ANCHORED by RECOVERY-01 Task 10 (QRE-02, the closing sequence; the Product Owner's decision of 2026-12-09): the
    // closing knowledge is stepped through AFTER the presentation's end, so the guard lives in closingIndexAt: no closing
    // disclosure has an index before the end. Previous pin: `if (t >= timeline.durationMs && timeline.closing.length > 0)`.
    if (!/if \(n === 0 \|\| !\(t >= timeline\.durationMs\)\) return -1;/u.test(timeline)) out.push('the closing knowledge is visible at the presentation\'s end and never before');
    // S4-CORRECTION-01: CERTIFIED means every moment RECORDED (AFTER_END — no certified position inside the recordings — refuses
    // it like UNRECORDED), and no moment without a certified instant is ever given one. Previous pins: the refusal tested
    // `=== 'UNRECORDED'`, and AFTER_END was `Infinity` (never inside the Replay; one such moment blanked every later one).
    if (!/if \(options\.mode === 'CERTIFIED' && moments\.some\(\(m\) => m\.availability\.kind !== 'RECORDED'\)\) return \{ ok: false, reason: UNRECORDED_IN_CERTIFIED \};/u.test(timeline)) out.push('a certified timeline refuses a moment without a certified instant');
    if (!/const recorded = a\.kind === 'RECORDED' \? a\.atMs : null;/u.test(timeline)) out.push('a moment without a certified instant is never given one');
    const neutral = /export function neutralReplayCosmosTimeline\([\s\S]*?\n\}\n/u.exec(timeline)?.[0] ?? '';
    if (neutral === '' || !/initialOrdinal: null, steps: \[\]/u.test(neutral) || !/afterEnd: \[\], closing: \[\]/u.test(neutral)) out.push('the neutral stage discloses nothing');
    // S4-CORRECTION-01: on the audio clock a certified instant PLACES; its absence (pending, refused, unavailable, no source, no
    // map, or an uncertified moment) is SOURCE ORDER, never neutral; NOT_FOUND alone (not this person's current version) is
    // neutral. Previous pins: anything but BOUND and no map returned `neutral(`, and the source-order mode appeared once.
    const stageTimeline = c('stage-timeline.ts');
    if (!/if \(availability\?\.kind === 'NOT_FOUND'\) \{\n[\s\S]*?neutralReplayCosmosTimeline\(/u.test(stageTimeline)
        || !/if \(availability\.kind !== 'BOUND'\) \{\n\s+return sourceOrder\(/u.test(stageTimeline) || !/if \(presentation === null\) return sourceOrder\(windows, 'NO_MAP'\);/u.test(stageTimeline)
        || !/sourceOrder\(inputs, UNRECORDED_IN_CERTIFIED, presentation\.durationMs\)/u.test(stageTimeline)
        || (stageTimeline.match(/mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY'/gu) ?? []).length !== 2 || !/if \(basis\.kind === 'TEXT_ONLY'\) \{/u.test(stageTimeline)) {
      out.push('on the audio clock, a certified instant places the analysis and its absence never withholds it (NOT_FOUND alone is neutral)');
    }
    // S4-CORRECTION-01: the world reaches the presentation's end — the closing knowledge — only the audio allowance after the
    // clock's end report (a delay, never an advance).
    if (!/useSettledAfter\(followed\?\.kind === 'END' \? clockRevision : null, REPLAY_STAGE_AUDIO_LAG_MS\)/u.test(c('ReplayCosmosWorld.tsx')) || !/followed\.kind === 'END' && !settled \? followed\.t - REPLAY_STAGE_AUDIO_LAG_MS : followed\.t/u.test(c('ReplayCosmosWorld.tsx'))) {
      out.push('the closing knowledge waits for the audio allowance after the end report');
    }
    if (!/replayStageTimeline\(windows, scope, stageClock === null \? \{ kind: 'TEXT_ONLY' \} : \{ kind: 'AUDIO', presentation, availability \}, REPLAY_COSMOS_FPS\)/u.test(c('ReplayCosmosWorld.tsx'))) {
      out.push('the world draws the stage timeline the availability decides');
    }
    if (!/const t0 = Math\.max\(atMs, free\);/u.test(c('camera-plan.ts'))) out.push('a camera segment never starts before its disclosure');
    // RB-1 S1–S2: with an audio plan the stage's ONE time authority is the audio clock's place, through the presentation
    // clock laid out from the map the clock holds — never the reading pace, never a wall clock.
    const world = c('ReplayCosmosWorld.tsx');
    if (!/replayPresentationClock\(audioPlan, moments, windowMs\)/u.test(world) || !/if \(presentation !== null\) return presentation\.inputs;/u.test(world)) out.push('with an audio plan, the timeline is the presentation clock\'s, not the reading pace');
    const follow = /function useAudioStageTime\([\s\S]*?\n\}\n/u.exec(world)?.[0] ?? '';
    if (follow === '' || !/replayStageTime\(presentation, ordinal, \{ phase: state\.phase, ordinal: state\.ordinal, place: stageClock\.place\(\) \}\)/u.test(follow)) out.push('the audio stage time is the clock\'s place');
    if (/Date\.now|performance\.now|setTimeout|setInterval/u.test(follow)) out.push('the audio stage time reads no wall clock');
    const clock = c('presentation-clock.ts');
    if (!/import \{ boundaryPauseMs, type PresentationBoundary, type PresentationSpan, type PresentationTrack \} from '\.\.\/original-audio\/presentation-map';/u.test(clock)) out.push('the presentation clock reads the CP1-B map and the pause the clock holds, nothing of its own');
    if (/Date\.now|performance\.now|requestAnimationFrame|readingPaceMs/u.test(clock)) out.push('the presentation clock times nothing itself');
    // RB-1 (emulator proof): the stage runs behind what the player reports by the stated allowance — on the audio, and in a
    // text block of an audio plan (the player shows it on the previous file's end report, which leads what is heard).
    if (!/return \{ kind: 'AUDIO', t: Math\.max\(0, Math\.min\(t, end\) - REPLAY_STAGE_AUDIO_LAG_MS\) \};/u.test(clock)) out.push('the audio stage time runs the stated allowance behind the place');
    if (!/return \{ kind: 'PACED', startMs: text\.startMs, endMs: text\.endMs, behindMs: REPLAY_STAGE_AUDIO_LAG_MS \};/u.test(clock) || !/pacedRange !== null \? Math\.max\(0, paced - behind\)/u.test(world)) out.push('a text block of an audio plan is drawn the same allowance behind');
    // FC-0 (PO, 2026-11-23; RB1_REPORT §13, HONOR speaker): the allowance covers the measured 201.65 ms lead of the reported
    // place over the heard sound after a restart — never below 300 ms — and a text-only Replay (no audio clock) gets none.
    const lag = Number(/export const REPLAY_STAGE_AUDIO_LAG_MS = (\d+);/u.exec(clock)?.[1] ?? NaN);
    if (!(lag >= 300)) out.push('the stage allowance covers the HONOR-measured lead after a restart (FC-0: at least 300 ms)');
    if (!/const behind = followed\?\.kind === 'PACED' \? followed\.behindMs : 0;/u.test(world)) out.push('a text-only Replay is drawn with no allowance (the reading pace unchanged)');
    for (const [name, text] of Object.entries(w.cosmos)) {
      const code = tsCode(text);
      if (/drawAtlas|drawPath|drawPaint|drawRect|MakeRadialGradient|MakeLinearGradient|makeShader/u.test(code)) out.push(name + ': no drawing code of its own (no second engine)');
      // RE-ANCHORED by COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7, the Product Owner's directive: meaningful
      // free-camera exploration of the knowledge at the selected moment; a declared re-anchor): the STAGE alone may attach
      // the reader's pan / pinch, on the JS thread (`runOnJS(true)`), reporting a camera the world holds as presentation
      // state; the guided camera is still the plan (no other file may attach a gesture, and none a UI-thread camera).
      // EVERY gesture the stage builds carries `.runOnJS(true)` in its own chain; a composition builds none of its own.
      const built = [...code.matchAll(/Gesture\.(\w+)\(([^;]*)/gu)].filter((m) => !/^(?:Simultaneous|Race|Exclusive)$/u.test(m[1]));
      const gestureAllowed = name === 'ReplayCosmosStage.tsx' && built.length > 0 && built.every((m) => /\.runOnJS\(true\)/u.test(m[2]))
        && !/react-native-reanimated|useFrameCallback/u.test(code);
      if (!gestureAllowed && /GestureDetector|Gesture\.|react-native-gesture-handler|react-native-reanimated|useFrameCallback/u.test(code)) out.push(name + ': no gesture and no UI-thread camera, the guided camera is the plan');
      if (name !== 'ReplayCosmosWorld.tsx' && /Date\.now|performance\.now|requestAnimationFrame/u.test(code)) out.push(name + ': nothing drawn reads a clock but presentation time');
      if (/integration\/runtime|IntegrationRuntime|createHistoricalProjectionCache|projection\.ensure|\.ingest\(|LIVE_HEAD_ADVANCED|commitLiveEdge|conversation-session|owners\/personal|createPersonalCosmosOwner|viewpoint-store|liveFocus/u.test(code)) out.push(name + ': nothing live enters');
      if (/map\/renderer|MapSurface|LivingAnalysisMap|integration\/composition/u.test(code)) out.push(name + ': no reach into the T-04 graphics');
    }
    return out;
  },

  liveStateViolations(w) {
    const out = [];
    for (const [name, text] of Object.entries(w.composite)) {
      const code = tsCode(text);
      if (/integration\/runtime|IntegrationRuntime|createHistoricalProjectionCache|projection\.ensure|\.ingest\(|LIVE_HEAD_ADVANCED|commitLiveEdge|COMMIT_LIVE_EDGE|conversation-session|ConversationSessionApiClient/u.test(code)) {
        out.push(`${name}: nothing live enters, and no Replay state leaves`);
      }
    }
    const store = tsCode(w.composite['viewpoint-store.ts'] ?? '');
    if (/mapActionAuthority|temporalActionAuthority|returnActionAuthority|MAP_ACTION_AUTHORITY|TEMPORAL_ACTION_AUTHORITY|RETURN_ACTION_AUTHORITY/u.test(store)) out.push('the viewpoint store authorises no promoted act');
    if (!/session: \{ id: replayViewpointKey\(version\) \}/u.test(store)) out.push('the viewpoint is keyed by the Replay version, never the conversation Session');
    if (!/LF: \{ value: \{ kind: 'NONE' \}, atSp: null \}/u.test(store)) out.push('no live Live Focus in the viewpoint');
    if (!/temporal: \{ kind: 'PINNED', at: sessionPosition\(tc\) \}/u.test(store)) out.push('the viewpoint is pinned at a moment');
    return out;
  },

  modelViolations(w) {
    const out = [];
    for (const [name, text] of [...Object.entries(w.composite), ['client', w.client]]) {
      const code = tsCode(text);
      if (/understanding|model-router|ModelRouter|openai|anthropic|provider|UnderstandingApiClient/iu.test(code)) out.push(`${name}: no model at display time`);
    }
    const client = tsCode(w.client);
    if (/method: '(?!GET')/u.test(client)) out.push('the history client only GETs');
    const routes = [...client.matchAll(/this\.read\(\s*`([^`]*)`/gu)].map((m) => m[1].replace(/\$\{[^}]+\}/gu, ':x'));
    const allowed = ['/replay/:x/versions/:x', '/replay/:x/versions/:x/moments', '/replay/:x/versions/:x/moments/:x/analysis?depth=:x'];
    if (routes.length !== allowed.length || routes.some((route) => !allowed.includes(route))) out.push(`only the three S7-01 reads: ${routes.join(', ')}`);
    if (/userId|ownerId|sessionId/u.test(client.replace(/sessionId: replayViewpointKey/gu, ''))) out.push('the client sends no identity and names no Session');
    return out;
  },

  engineViolations(w) {
    const out = [];
    for (const [path, text] of w.api) {
      if (/replay-composite|LivingAnalysis|MapSurface|apps\/mobile/u.test(text)) out.push(`${path}: the Replay engine knows nothing of the graphics`);
    }
    if (/replay-composite|LivingAnalysis|MapSurface/u.test(w.migration)) out.push('migration 0169 knows nothing of the graphics');
    const adapter = tsCode(w.composite['projection-adapter.ts'] ?? '');
    if (!/import type \{ HistoricalDisclosure, HistoricalSemanticDepth \} from '@andeel\/runtime';/u.test(adapter)) out.push('the adapter speaks the frozen T-03C disclosure');
    if (/\b(?:color|colour|opacity|radius|fontSize|transform|easing|duration)\b|\b[xy]: /u.test(adapter)) out.push('the adapter decides no graphics');
    if (!/moments: \[\], emergingFocuses: analysis\.session\.value\.emergingFocuses, questionAppearances: \[\]/u.test(adapter)) out.push('the narrowed families are carried empty, never fabricated');
    // Gap G-1 guard: the bridge's horizon and seal reach no reader.
    for (const [path, text] of w.mobile) {
      if (path.startsWith(`${COMPOSITE}/`)) continue;
      if (/\bscene\.(?:liveHead|sealed)\b|context\.scene\.(?:liveHead|sealed)\b/u.test(tsCode(text))) out.push(`${path}: a T-04 consumer reads scene.liveHead / scene.sealed (gap G-1)`);
    }
    return out;
  },

  frozenViolations(w) {
    const out = [];
    for (const [path, text] of w.frozen) {
      const expected = FROZEN.find(([candidate]) => candidate === path)?.[1];
      if (sha(text) !== expected) out.push(`${path}: changed (criterion 12)`);
    }
    return out;
  },

  copyViolations(w) {
    const out = [];
    const copy = w.composite['copy.ts'] ?? '';
    if (!copy.includes(COPY_GATE_CLOSED)) out.push('the S7-03 Copy Gate is CLOSED by the Product Owner (2026-10-19)');
    const code = tsCode(copy);
    // S7-05 (D2, 2026-10-20): the English of every row is APPROVED word for word; none is PROPOSED.
    if (/enStatus: 'PROPOSED'/u.test(code)) out.push('every English row is APPROVED (S7-05 D2)');
    if (!copy.includes(ENGLISH_APPROVAL)) out.push('the copy records the S7-05 English approval');
    for (const row of ENGLISH_APPROVED) if (!copy.includes(row)) out.push(`the approved English row is exactly the Product Owner's: ${row}`);
    if (/status: 'PROPOSED'|status: 'LOCKED'/u.test(code.replace(/enStatus: '[A-Z]+'/gu, ''))) out.push('every Arabic row is APPROVED');
    for (const row of ARABIC_APPROVED) if (!copy.includes(row)) out.push(`the approved Arabic row is unchanged: ${row}`);
    const arabicLiterals = [...code.matchAll(/'[^'\n]*[\u0600-\u06FF][^'\n]*'|`[^`\n]*[\u0600-\u06FF][^`\n]*`/gu)].length;
    if (arabicLiterals !== ARABIC_APPROVED.length) out.push(`exactly the 14 approved Arabic rows are written here (found ${arabicLiterals})`);
    for (const [name, text] of Object.entries(w.composite)) {
      if (name === 'copy.ts') continue;
      if (/[؀-ۿ]/u.test(tsCode(text))) out.push(`${name}: every reader-facing word comes from a copy owner`);
    }
    const view = tsCode(w.composite['ReplayMomentComposite.tsx'] ?? '');
    // REPLAY-RECOVERY-01 RE-ANCHOR (2026-12-01; 0209; the Product Owner's D-02 / D-03 and architectural clarification,
    // principle 3): the preview limits are retired with the preview command, so the composite no longer says the S7-02
    // open-head row or the S7-03 no-analysis row; both stay in their closed copy registers as history. Previous pin: the
    // composite reused `replayEntryCopy(language).openHead`. Now: no Replay surface says either retired limit.
    for (const reused of ['replayEntryCopy(language).notAvailable', 'replayEntryCopy(language).failed', 'turns.userTurnName(text)', 'turns.replyTurnName(text)',
      'sharedCopy(language).you', 'temporalSentence(language', 'spatialSentence(language']) {
      if (!view.includes(reused)) out.push(`the approved row is reused: ${reused}`);
    }
    if (/\.openHead\b|\.previewAnalysisUnavailable\b|\bReplayPreviewLimit\b|MOMENT_NOT_SEALED/u.test(view)) out.push('no Replay surface says a retired preview limit (REPLAY-RECOVERY-01)');
    return out;
  },

  proofViolations(w) {
    const out = [];
    if (JSON.parse(w.mobilePkg).main !== 'expo-router/entry') out.push('the Product entry stays the Product entry');
    if (!w.selector.includes("process.env.S703_VISUAL_PROOF !== '1'")) out.push('the proof selector refuses without S703_VISUAL_PROOF=1');
    if (!/derivedGap \(DERIVED SPECIMEN — not the real path\)/u.test(w.fixture)) out.push('the derived gap specimen is labelled');
    if (!/DERIVED SPECIMEN/u.test(w.proofRoot)) out.push('the proof build says the derived specimen on screen');
    if (!/require\('\.\/replay-wire\.json'\)/u.test(w.fixture)) out.push('the proof serves the one real-path wire');
    for (const [path, text] of w.mobile) {
      if (/__fixtures__\/replay-wire|S703ProofRoot|s703-proof/u.test(text)) out.push(`${path}: no production module reaches the proof`);
    }
    return out;
  },

  wiringViolations(w) {
    const out = [];
    const pkg = JSON.parse(w.pkg).scripts;
    if (pkg['test:s7-03-replay-composite-visual-proof-contract'] !== 'node --test tests/s7-03-replay-composite-visual-proof-contract.test.mjs') out.push('this contract script');
    if (!w.workflow.includes('run: npm run test:s7-03-replay-composite-visual-proof-contract')) out.push('CI runs this contract');
    return out;
  },

  recordViolations(w) {
    const out = [];
    if (w.record === null) return out;
    if (!w.record.includes('STOP — S7-03 INDEPENDENT VISUAL & TECHNICAL REVIEW GATE')) out.push('the record stops at the review gate');
    for (const evidence of ['AUTOMATED TEST', 'RENDER PROOF ON THE REAL COMPONENTS', 'REVIEWED SCREENSHOT', 'REAL DEVICE TEST']) {
      if (!w.record.includes(evidence)) out.push(`the record names the evidence class ${evidence}`);
    }
    if (!/PR #348/u.test(w.record)) out.push('the record proves S7-02 merged via PR #348');
    if (w.state !== null && !/S7-02[^\n]*MERGED[^\n]*#348|#348[^\n]*S7-02/u.test(w.state)) out.push('Current State proves S7-02 merged via PR #348');
    // S7-04 RE-ANCHOR (2026-10-19): S7-03 merged through PR #349; the Project Map's current task is S7-04, and S7-03 stands
    // beneath it as the previous task, as written at its closing change.
    // S7-05 RE-ANCHOR (2026-10-20): S7-04 merged through PR #350; the current task is S7-05.
    // S8A-01 RE-ANCHOR (2026-10-21): S7-05 merged through PR #351; the current task is S8A-01.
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
    if (w.map !== null && !/^> \*\(Previous, S7-03, as written at its closing change; merged through PR #349:\)\* \*\*CURRENT IMPLEMENTATION TASK: S7-03 — Historical Replay Composite Visual Proof\*\*/mu.test(w.map)) out.push('the Project Map keeps S7-03 as the previous task');
    return out;
  },
};

test('S7-03 ships a composite on the existing Living Analysis components, with no Replay map, no live state, no model, and its gates in place', () => {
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
  ['the retired open-head limit said again (REPLAY-RECOVERY-01)', 'copyViolations', () => {
    const w = shipped();
    return { ...w, composite: { ...w.composite, 'ReplayMomentComposite.tsx': `${w.composite['ReplayMomentComposite.tsx']}\nconst said = replayEntryCopy(language).openHead;\n` } };
  }],
  ['a Replay map of its own', 'rendererViolations', add('composite', 'ReplayMap.tsx', 'export function ReplayMap() { return null; }')],
  ['a Skia canvas in the composite', 'rendererViolations', add('composite', 'Glow.tsx', "import { Canvas } from '@shopify/react-native-skia';")],
  ['a copy of LivingAnalysisMap', 'rendererViolations', add('composite', 'Copied.tsx', "import { LivingAnalysisMap } from '../integration/composition/LivingAnalysisMap';")],
  ['an animation of its own', 'rendererViolations', add('composite', 'Fade.tsx', "import Animated from 'react-native-reanimated';")],
  ['the COSMOS stage replaced', 'rendererViolations', edit('composite', 'ReplayMomentComposite.tsx', '<ReplayCosmosWorld controller={controller}', '<View controller={controller}')],
  ['MapSurface back beside the stage', 'rendererViolations', edit('composite', 'ReplayMomentComposite.tsx', '<ReplayCosmosWorld controller={controller}', '<MapSurface store={store} /><ReplayCosmosWorld controller={controller}')],
  ['a stage drawn without T-04 context', 'rendererViolations', edit('composite', 'ReplayMomentComposite.tsx', 'context === null || !context.ok || request === null ? null', 'request === null ? null')],
  ['a painter of its own', 'cosmosViolations', add('cosmos', 'painter.ts', 'export const p = (canvas) => canvas.drawAtlas(a, b, c, d);')],
  ['a gesture on the Replay camera', 'cosmosViolations', add('cosmos', 'pan.tsx', "import { Gesture, GestureDetector } from 'react-native-gesture-handler';")],
  // S8B-07 CP2-A.2 CP-β RE-ANCHOR (the PO's CP-α decisions, 2026-11-28, record §22.8: the export's frozen-hold drift): the
  // drift clock is the frame's `driftMs` input, presentation time `t` by default. Previous plant anchor: 'const clock = t / 1000;'.
  ['a frame reading the wall clock', 'cosmosViolations', edit('cosmos', 'frame.tsx', 'const clock = driftMs / 1000;', 'const clock = Date.now() / 1000;')],
  ['the live Personal owner in the Replay', 'cosmosViolations', add('cosmos', 'owner.ts', "import { createPersonalCosmosOwner } from '../cosmos/product/owners/personal';")],
  // RE-ANCHORED by RECOVERY-01 Task 10 (QRE-02, the closing sequence): the disclosure instant also takes `notBefore` (a
  // trailing AFTER_END moment of a certifying run is not shown before the recordings' end), and the closing is indexed by
  // `closingIndexAt`. The same three negatives, planted in the lines as they now read.
  ['a disclosure at its moment, not its availability', 'cosmosViolations', edit('cosmos', 'timeline.ts', 'Math.max(available, notBefore, m.windowStartMs, m.completeAtMs, previous)', 'Math.max(notBefore, m.windowStartMs, m.completeAtMs, previous)')],
  // PR #404 RB-1 plants: each must be caught.
  ['analysis before speech (the window start again)', 'cosmosViolations', edit('cosmos', 'timeline.ts', 'Math.max(available, notBefore, m.windowStartMs, m.completeAtMs, previous)', 'Math.max(available, notBefore, m.windowStartMs, previous)')],
  ['a missing availability filled in with the window start', 'cosmosViolations', edit('cosmos', 'timeline.ts', 'const available = recorded ?? -Infinity;', 'const available = recorded ?? m.windowStartMs;')],
  ['a missing availability passed off as RECORDED', 'cosmosViolations', edit('cosmos', 'timeline.ts', "availability: d.recorded === null ? 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' : 'RECORDED'", "availability: 'RECORDED'")],
  // RB-2 / S4 plants: each must be caught.
  ['a certified timeline drawing an uncertified moment', 'cosmosViolations', edit('cosmos', 'timeline.ts', "if (options.mode === 'CERTIFIED' && moments.some", "if (options.mode === 'NEVER' && moments.some")],
  ['an AFTER_END moment given an instant it never had', 'cosmosViolations', edit('cosmos', 'timeline.ts', "const recorded = a.kind === 'RECORDED' ? a.atMs : null;", "const recorded = a.kind === 'RECORDED' ? a.atMs : a.kind === 'AFTER_END' ? m.completeAtMs : null;")],
  ['the closing knowledge pulled into the last frame', 'cosmosViolations', edit('cosmos', 'timeline.ts', 'if (d.at >= endMs) {\n      if (endMs === totalMs)', 'if (d.at > endMs) {\n      if (endMs === totalMs)')],
  ['the closing knowledge shown before the end', 'cosmosViolations', edit('cosmos', 'timeline.ts', 'if (n === 0 || !(t >= timeline.durationMs)) return -1;', 'if (n === 0 || !(t >= timeline.durationMs - 1000)) return -1;')],
  ['a neutral stage that opens on knowledge', 'cosmosViolations', edit('cosmos', 'timeline.ts', 'initialOrdinal: null, steps: [],', 'initialOrdinal: moments[0]!.ordinal, steps: [],')],
  ['a timing gap made neutral again (the superseded policy)', 'cosmosViolations', edit('cosmos', 'stage-timeline.ts', "if (availability.kind !== 'BOUND') {\n    return sourceOrder(", "if (availability.kind !== 'BOUND') {\n    return neutral(")],
  ['a NOT_FOUND version drawn by source order', 'cosmosViolations', edit('cosmos', 'stage-timeline.ts', "if (availability?.kind === 'NOT_FOUND') {", "if (availability?.kind === 'NEVER') {")],
  ['an audio version with no map left undrawn', 'cosmosViolations', edit('cosmos', 'stage-timeline.ts', "if (presentation === null) return sourceOrder(windows, 'NO_MAP');", "if (presentation === null) return null;")],
  ['the closing knowledge drawn on the end report without the allowance', 'cosmosViolations', edit('cosmos', 'ReplayCosmosWorld.tsx', "followed.kind === 'END' && !settled ? followed.t - REPLAY_STAGE_AUDIO_LAG_MS : followed.t", "followed.t")],
  ['an audio version drawn as text only', 'cosmosViolations', edit('cosmos', 'ReplayCosmosWorld.tsx', "stageClock === null ? { kind: 'TEXT_ONLY' } : { kind: 'AUDIO', presentation, availability }", "{ kind: 'TEXT_ONLY' }")],
  // S4-CORRECTION-01 RE-ANCHOR: the end branch now splits the closing knowledge from `afterEnd`; the plant pulls both back.
  ['a disclosure after the end pulled into the last frame', 'cosmosViolations', edit('cosmos', 'timeline.ts', 'if (d.at >= endMs) {\n      if (endMs === totalMs)', 'if (d.at >= endMs) {\n      d.at = endMs - 1;\n      if (endMs === totalMs)')],
  ['the reading pace while an audio plan exists', 'cosmosViolations', edit('cosmos', 'ReplayCosmosWorld.tsx', 'if (presentation !== null) return presentation.inputs;', 'if (presentation === undefined) return presentation.inputs;')],
  ['the audio stage time on the wall clock', 'cosmosViolations', edit('cosmos', 'ReplayCosmosWorld.tsx', 'place: stageClock.place() });', 'place: { kind: \'RUN\', runIndex: 0, positionMs: Date.now() } });')],
  ['a presentation clock that paces by reading', 'cosmosViolations', edit('cosmos', 'presentation-clock.ts', 'const length = Math.max(1, paceMs(moment));', 'const length = Math.max(1, readingPaceMs(moment.text ?? \'\'));')],
  ['the audio stage time without its allowance', 'cosmosViolations', edit('cosmos', 'presentation-clock.ts', 'Math.min(t, end) - REPLAY_STAGE_AUDIO_LAG_MS)', 'Math.min(t, end))')],
  ['a text block after a run drawn on the end report', 'cosmosViolations', edit('cosmos', 'ReplayCosmosWorld.tsx', 'Math.max(0, paced - behind)', 'paced')],
  ['the 100 ms allowance the HONOR proof refuted', 'cosmosViolations', edit('cosmos', 'presentation-clock.ts', 'export const REPLAY_STAGE_AUDIO_LAG_MS = 300;', 'export const REPLAY_STAGE_AUDIO_LAG_MS = 100;')],
  ['an allowance on a text-only Replay', 'cosmosViolations', edit('cosmos', 'ReplayCosmosWorld.tsx', "const behind = followed?.kind === 'PACED' ? followed.behindMs : 0;", "const behind = followed?.kind === 'PACED' ? followed.behindMs : 300;")],
  ['a camera ahead of its disclosure', 'cosmosViolations', edit('cosmos', 'camera-plan.ts', 'const t0 = Math.max(atMs, free);', 'const t0 = free;')],
  ['a stage around the adapter', 'cosmosViolations', edit('cosmos', 'history.ts', 'discloseReplayMoment(version, moment, analysis.analysis)', "({ status: 'DISCLOSED', entry: analysis.analysis })")],
  ['an inspection focus drawn', 'cosmosViolations', edit('cosmos', 'stages.ts', 'personalScene(scene, null, rtl, ORIGIN, names, relations, undefined, words[rung] ?? undefined)', 'personalScene(scene, focus, rtl, ORIGIN, names, relations, undefined, words[rung] ?? undefined)')],
  ['the live runtime in the composite', 'liveStateViolations', add('composite', 'live.ts', "import type { IntegrationRuntime } from '../integration/runtime/integration-runtime';")],
  ['an authorised Map act on the viewpoint', 'liveStateViolations', edit('composite', 'viewpoint-store.ts', '    camera: initialCameraIntent(WORLD_ORIGIN, undefined, depth),\n  });', '    camera: initialCameraIntent(WORLD_ORIGIN, undefined, depth),\n  }, { mapActionAuthority: MAP_ACTION_AUTHORITY });')],
  ['the conversation Session as the viewpoint', 'liveStateViolations', edit('composite', 'viewpoint-store.ts', 'session: { id: replayViewpointKey(version) }', 'session: { id: sessionId }')],
  ['a model at display time', 'modelViolations', add('composite', 'explain.ts', "import { UnderstandingApiClient } from '../runtime-entry';")],
  ['a command route in the history client', 'modelViolations', edit('client', '', 'async moments(replayId: string, versionId: string): Promise<ReplayMomentsResult> {', 'async preview(replayId: string) { return this.read(`/replay/${replayId}/preview`); }\n\n  async moments(replayId: string, versionId: string): Promise<ReplayMomentsResult> {')],
  ['a POST in the history client', 'modelViolations', edit('client', '', "{ method: 'GET',", "{ method: 'POST',")],
  ['graphics in the Replay engine', 'engineViolations', editList('api', 'apps/api/src/replay/replay.service.ts', "import { ReplayRepository", "// replay-composite\nimport { ReplayRepository")],
  ['a colour decided by the adapter', 'engineViolations', edit('composite', 'projection-adapter.ts', 'inspection: null,', "inspection: null, color: '#fff',")],
  ['a fabricated Session Moment', 'engineViolations', edit('composite', 'projection-adapter.ts', 'moments: [], emergingFocuses', 'moments: [{ id: moment.ordinal }], emergingFocuses')],
  ['a T-04 consumer reading the bridged horizon', 'engineViolations', add('mobile', 'apps/mobile/src/map/renderer/Horizon.ts', 'export const h = (context) => context.scene.liveHead;')],
  ['a frozen file changed', 'frozenViolations', editList('frozen', 'apps/mobile/src/map/renderer/MapSurface.tsx', "export const MAP_SURFACE_TEST_ID = 'andeel-map-surface';", "export const MAP_SURFACE_TEST_ID = 'andeel-replay-map';")],
  ['an S7-02 approved row reworded', 'frozenViolations', editList('frozen', 'apps/mobile/src/replay-entry/copy.ts', "ar: 'هذا غير متاح الآن.'", "ar: 'غير متاح.'")],
  ['a reopened S7-03 Copy Gate', 'copyViolations', edit('composite', 'copy.ts', COPY_GATE_CLOSED, 'S7-03 PRODUCT COPY GATE — OPEN')],
  ['an approved Arabic row reworded', 'copyViolations', edit('composite', 'copy.ts', "'الرسائل الأصلية: متاحة.'", "'الرسائل الأصلية متاحة.'")],
  ['an approved counting rule changed', 'copyViolations', edit('composite', 'copy.ts', '`لم تُعرض هنا ${count} من المحادثة.`', '`لم يُعرض هنا ${count} من المحادثة.`')],
  ['an English row back to PROPOSED', 'copyViolations', edit('composite', 'copy.ts', "status: 'APPROVED', enStatus: 'APPROVED', source:", "status: 'APPROVED', enStatus: 'PROPOSED', source:")],
  ['an approved English row reworded', 'copyViolations', edit('composite', 'copy.ts', "'Saved analysis: incomplete.'", "'The saved analysis: incomplete.'")],
  ['an English counting rule changed', 'copyViolations', edit('composite', 'copy.ts', "count.startsWith('1 ') ? 'is' : 'are'", "'are'")],
  ['an Arabic row left PROPOSED', 'copyViolations', edit('composite', 'copy.ts', "  status: 'APPROVED' as ReplayCompositeCopyStatus,", "  status: 'PROPOSED' as ReplayCompositeCopyStatus,")],
  ['Arabic written in the view', 'copyViolations', edit('composite', 'ReplayMomentComposite.tsx', "const speaker = moment.sourceRole === 'USER' ? sharedCopy(language).you : turns.product;", "const speaker = moment.sourceRole === 'USER' ? 'أنت' : turns.product;")],
  ['the Product entry replaced', 'proofViolations', edit('mobilePkg', '', '"main": "expo-router/entry"', '"main": "src/integration/__validation__/s703-proof-entry.tsx"')],
  ['an unlabelled derived specimen', 'proofViolations', edit('fixture', '', 'derivedGap (DERIVED SPECIMEN — not the real path)', 'derivedGap')],
  ['a production module reaching the proof', 'proofViolations', add('mobile', 'apps/mobile/src/replay-composite/x.ts', "import { replayScene } from './__fixtures__/replay-wire';")],
  ['this contract left out of CI', 'wiringViolations', edit('workflow', '', 'run: npm run test:s7-03-replay-composite-visual-proof-contract', 'run: true')],
  ['a missing review gate', 'recordViolations', () => ({ ...shipped(), record: (shipped().record ?? 'STOP — S7-03 INDEPENDENT VISUAL & TECHNICAL REVIEW GATE').replace('STOP — S7-03 INDEPENDENT VISUAL & TECHNICAL REVIEW GATE', 'merged') })],
];

for (const [name, detector, plant] of PLANTED) {
  test(`the ${detector} detector catches ${name}`, () => {
    assert.notDeepEqual(DETECTORS[detector](plant()), [], name);
  });
}
