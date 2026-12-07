// S8B-07 CP2-A.2 CP-β — Continuous Replay Video, the contract of what CP-β.1 ships (record §22.10):
//   - option (a): React Native Skia 2.7.0's `fontVariations` patch, applied reproducibly at install (root postinstall),
//     fail-closed on any other version or content, idempotent, and native-impacting (built and fingerprinted);
//   - live COSMOS typography untouched: only the Replay frame and its calibrator use the patched path;
//   - the in-app Replay draws K1V + READ-01 F2; the frozen-hold drift and the two-second closing are the export's alone.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { NATIVE_PATCHES, applyNativePatch, applyUnifiedDiff } from '../apps/mobile/scripts/apply-native-patches.mjs';
import { isNativeImpactPath } from '../scripts/classify-mobile-native-impact.mjs';
import { classifyBuildInput } from '../scripts/phase-m/native-build-fingerprint.mjs';
import { createHarnessMirror, removeHarnessMirror } from './harness-temp-dir.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const files = (dir) => readdirSync(join(root, dir)).flatMap((name) => {
  const path = `${dir}/${name}`;
  return statSync(join(root, path)).isDirectory() ? files(path) : [path];
});
const [SKIA] = NATIVE_PATCHES;
const SKIA_DIR = join(root, 'node_modules', '@shopify', 'react-native-skia');

/** A throwaway install holding the given header (and the installed package.json, or a version of our choosing). */
function sandbox(header, version = SKIA.version) {
  const dir = createHarnessMirror('qandeel-native-patch-');
  const pkg = join(dir, 'node_modules', '@shopify', 'react-native-skia');
  mkdirSync(join(pkg, 'cpp', 'api'), { recursive: true });
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: SKIA.pkg, version }));
  writeFileSync(join(pkg, 'cpp', 'api', 'JsiSkTextStyle.h'), header);
  return { dir, header: join(pkg, 'cpp', 'api', 'JsiSkTextStyle.h') };
}
/** The original header, whether or not this install's postinstall already patched it. */
function originalHeader() {
  const installed = readFileSync(join(SKIA_DIR, SKIA.file), 'utf8');
  if (sha(installed) === SKIA.originalSha256) return installed;
  assert.equal(sha(installed), SKIA.patchedSha256, 'the installed header is the original or the patched file, nothing else');
  // Reverse the one add-only hunk: the original is the patched file without the added lines.
  const added = readFileSync(SKIA.patch, 'utf8').replace(/\r\n/g, '\n').split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1));
  const out = installed.replace(`${added.join('\n')}\n`, '');
  assert.equal(sha(out), SKIA.originalSha256);
  return out;
}

test('option (a) is installed reproducibly: the root postinstall applies it, pinned to the installed RN Skia version', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.postinstall, 'node apps/mobile/scripts/apply-native-patches.mjs');
  assert.equal(NATIVE_PATCHES.length, 1, 'one native patch: option (a) only');
  assert.equal(JSON.parse(read('apps/mobile/package.json')).dependencies[SKIA.pkg], SKIA.version, 'the mobile app pins the version the patch is for');
  assert.equal(JSON.parse(read('package-lock.json')).packages[`node_modules/${SKIA.pkg}`].version, SKIA.version, 'the lockfile installs it');
  // CI installs with `npm ci`, so its postinstall must have run; a local install may be shared with another checkout.
  const state = applyNativePatch(SKIA, root, { check: true }).state;
  if (process.env.CI === 'true') assert.equal(state, 'patched', 'the CI install carries the patched header');
  else assert.ok(['patched', 'unpatched'].includes(state));
});

test('the patch is the smallest correction: one add-only hunk in JsiSkTextStyle.h, behind fontVariations, onto setFontArguments', () => {
  const diff = readFileSync(SKIA.patch, 'utf8').replace(/\r\n/g, '\n');
  assert.deepEqual(diff.split('\n').filter((l) => /^(---|\+\+\+) /u.test(l)), ['--- a/cpp/api/JsiSkTextStyle.h', '+++ b/cpp/api/JsiSkTextStyle.h']);
  assert.equal((diff.match(/^@@ /gmu) ?? []).length, 1);
  assert.equal(diff.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---')).length, 0, 'nothing of the library is removed or changed');
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  assert.match(added, /if \(object\.hasProperty\(runtime, "fontVariations"\)\) \{/u, 'a style without fontVariations is built as before');
  assert.match(added, /arguments\.setVariationDesignPosition\(/u);
  assert.match(added, /retVal\.setFontArguments\(arguments\);/u);
  assert.match(added, /if \(axis\.size\(\) != 4\) \{\n\+\s+throw jsi::JSError/u, 'a malformed axis tag is refused, never read out of bounds');
});

test('the applier: original → patched by exact context; patched → unchanged; anything else fails closed and is left untouched', () => {
  const original = originalHeader();
  const a = sandbox(original);
  try {
    assert.equal(applyNativePatch(SKIA, a.dir, { check: true }).state, 'unpatched');
    assert.equal(readFileSync(a.header, 'utf8'), original, '--check never writes');
    assert.equal(applyNativePatch(SKIA, a.dir).state, 'applied');
    assert.equal(sha(readFileSync(a.header, 'utf8')), SKIA.patchedSha256);
    assert.equal(applyNativePatch(SKIA, a.dir).state, 'patched', 'idempotent');
    assert.equal(sha(readFileSync(a.header, 'utf8')), SKIA.patchedSha256);
  } finally { removeHarnessMirror(a.dir); }

  const tampered = original.replace('retVal.setFontSize(propValue.asNumber());', 'retVal.setFontSize(propValue.asNumber() * 2);');
  const b = sandbox(tampered);
  try {
    assert.throws(() => applyNativePatch(SKIA, b.dir), /neither the original nor the patched file/u);
    assert.equal(readFileSync(b.header, 'utf8'), tampered);
  } finally { removeHarnessMirror(b.dir); }

  const c = sandbox(original, '2.7.1');
  try {
    assert.throws(() => applyNativePatch(SKIA, c.dir), /re-decide the patch/u);
    assert.equal(readFileSync(c.header, 'utf8'), original);
  } finally { removeHarnessMirror(c.dir); }

  const d = createHarnessMirror('qandeel-native-patch-');
  try { assert.equal(applyNativePatch(SKIA, d).state, 'absent', 'an install without the mobile workspace is skipped'); } finally { removeHarnessMirror(d); }

  assert.throws(() => applyUnifiedDiff('a\nb\n', readFileSync(SKIA.patch, 'utf8')), /does not match its context/u);
});

test('the patch is native build input: the gate classifies it native-impacting and the build fingerprint includes it', () => {
  for (const path of ['apps/mobile/patches/react-native-skia-2.7.0-fontVariations.patch', 'apps/mobile/scripts/apply-native-patches.mjs']) {
    assert.equal(isNativeImpactPath(path), true, path);
    assert.equal(classifyBuildInput(path).included, true, path);
  }
});

test('live COSMOS typography is untouched: only the Replay frame and its calibrator use the patched path', () => {
  const shipped = files('apps/mobile/src').filter((p) => /\.tsx?$/u.test(p) && !/\/__(tests|fixtures|validation)__\//u.test(p));
  const users = shipped.filter((p) => /fontVariations/u.test(read(p)));
  assert.deepEqual(users.sort(), ['apps/mobile/src/replay-cosmos/ReplayLabelCalibrator.tsx', 'apps/mobile/src/replay-cosmos/frame.tsx', 'apps/mobile/src/replay-cosmos/label-typography.ts']);
  for (const p of shipped.filter((x) => x.startsWith('apps/mobile/src/cosmos/'))) {
    assert.doesNotMatch(read(p), /fontVariations|READ_LIFT|liftTowardWhite|PLATFORM_CALIBRATED|ReplayLabel|replay-cosmos/u, `${p} carries no Replay typography`);
  }
});

test('the in-app Replay draws K1V + F2; the frozen-hold drift and the two-second closing are the export\'s alone', () => {
  assert.match(read('apps/mobile/src/replay-composite/ReplayMomentComposite.tsx'), /<ReplayCosmosWorld [^>]*typography="PLATFORM_CALIBRATED"/u);
  const world = read('apps/mobile/src/replay-cosmos/ReplayCosmosWorld.tsx');
  // The PO's clarification (2026-11-28): the accepted opening speed is protected. The faces are prepared ahead, with the
  // always-mounted player; a Replay reads what is settled when it opens, never waits, and never switches while shown.
  assert.match(world, /const faces = useReplayLabelFaces\(typography === 'PLATFORM_CALIBRATED'\);/u);
  assert.match(world, /if \(timeline === null \|\| stages === null \|\| prepared === null\) return null;/u, 'the first frame waits for nothing new');
  const calibrator = read('apps/mobile/src/replay-cosmos/ReplayLabelCalibrator.tsx');
  assert.match(calibrator, /const \[faces\] = useState\(\(\) => \(enabled \? settledReplayLabelFaces\(\) \?\? null : null\)\);/u, 'read once, at open, and kept');
  assert.doesNotMatch(calibrator, /setTimeout|CALIBRATION_TIMEOUT/u, 'no timeout stands between an open and its first frame');
  assert.match(calibrator, /const idle = requestIdleCallback\(\(\) => setReady\(true\)\);/u, 'the warm-up waits for an idle JS thread, never a timer');
  assert.match(read('apps/mobile/src/replay-player/ReplayPlayer.tsx'), /if \(open === null\) return <ReplayLabelWarmup \/>;/u, 'prepared while no Replay is open');
  const frame = read('apps/mobile/src/replay-cosmos/frame.tsx');
  assert.match(frame, /const color = liftTowardWhite\(label\.color, READ_LIFT\); color\[3\] \*= alpha;/u);
  assert.match(frame, /const shadows = \[halo, halo, glow\];/u);
  assert.match(frame, /export const READ_LIFT = 0\.6;/u);
  assert.match(frame, /labels = true, driftMs = t\): ReactElement \{/u, 'the app\'s drift clock is presentation time');
  // RE-ANCHORED by COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7; declared): the stage draws the guided frame,
  // or the same frame at the reader's free camera (`replayCosmosViewFrame`, whose drift clock is t) - neither passes a
  // drift clock of its own. Previous pin: /\{replayCosmosFrame\(scene, images, t, width, height\)\}/u.
  assert.match(read('apps/mobile/src/replay-cosmos/ReplayCosmosStage.tsx'), /\{view === null \? replayCosmosFrame\(scene, images, t, width, height\) : replayCosmosViewFrame\(scene, images, t, width, height, view\)\}/u, 'the app passes no drift clock of its own');
  assert.match(frame, /return frameElements\(framePlanAt\(scene, images, t, width, height, true, t, paragraphs, view\), images, width, height, true\);/u, 'the free camera\'s frame keeps presentation time as its drift clock');
  const schedule = read('apps/mobile/src/replay-cosmos/export-schedule.ts');
  assert.match(schedule, /export const CLOSING_HOLD_MS = 2000;/u);
  assert.match(schedule, /if \(!reuse && previous !== null\) drawn \+= 1;/u);
  const shipped = files('apps/mobile/src').filter((x) => /\.tsx?$/u.test(x) && !/\/__tests__\//u.test(x));
  const exportOwn = (x) => x.startsWith('apps/mobile/src/replay-export/');
  for (const p of shipped.filter((x) => !exportOwn(x) && x !== 'apps/mobile/src/replay-cosmos/index.ts' && x !== 'apps/mobile/src/replay-cosmos/export-schedule.ts')) {
    assert.doesNotMatch(read(p), /replayExportSchedule|CLOSING_HOLD_MS/u, `${p}: the export schedule reaches no app surface (CP2-B owns any save / share)`);
  }
  // RE-ANCHORED by S8B-07 CP2-B (the PO's execution authorization, 2026-11-30; a declared re-anchor): CP2-B's delivery code
  // (`src/replay-distribution/`) may name the export module's TYPES, nothing more — it delivers a finished copy and never
  // starts an export. Every other shipped surface still names nothing of it.
  // RE-ANCHORED again by S8B-07 CP2-B G-1 (the PO's "G-1 FINAL AUTHORIZATION" and the order to wire «إنشاء فيديو» end to
  // end, 2026-11-30; record §23.4 (6), a declared re-anchor): ONE product entry starts an export, the Replay Player's
  // «إنشاء فيديو» (`src/replay-video/`), and only its controller calls the engine; its runtime factory assembles the
  // export's ports. The runtime entry names the audio seam's type only. Every other shipped surface (the integration
  // owner included: it obtains the controller from `replay-video`) still names nothing of it.
  const deliveryOwn = (x) => x.startsWith('apps/mobile/src/replay-distribution/');
  const videoOwn = (x) => x.startsWith('apps/mobile/src/replay-video/');
  const ENTRY = 'apps/mobile/src/runtime-entry/mobile-runtime-entry.ts';
  for (const p of shipped.filter((x) => !exportOwn(x) && !deliveryOwn(x) && !videoOwn(x) && x !== ENTRY)) {
    assert.doesNotMatch(read(p), /replay-export['/]|QandeelReplayExport|startReplayVideoExport/u, `${p}: no product surface starts an export (CP2-B; QAN-BL-PRIV-06)`);
  }
  const starters = shipped.filter((x) => !exportOwn(x) && /startReplayVideoExport\(/u.test(read(x)));
  assert.deepEqual(starters, ['apps/mobile/src/replay-video/video-controller.ts'], 'the ONE product entry that starts an export');
  const entry = read(ENTRY);
  assert.doesNotMatch(entry, /startReplayVideoExport|loadReplayExportNative|QandeelReplayExport/u, 'the runtime entry starts no export');
  for (const line of entry.split('\n').filter((l) => /replay-export['/]/u.test(l))) assert.match(line, /^import type /u, `${ENTRY}: types only from the export module`);
  for (const p of shipped.filter(videoOwn)) assert.doesNotMatch(read(p), /QandeelReplayExport|requireOptionalNativeModule/u, `${p}: the native module only through the export module's loader`);
  for (const p of shipped.filter(deliveryOwn)) {
    const text = read(p);
    assert.doesNotMatch(text, /startReplayVideoExport|loadReplayExportNative|QandeelReplayExport/u, `${p}: the delivery code never starts an export`);
    for (const line of text.split('\n').filter((l) => /from '\.\.\/replay-export/u.test(l))) assert.match(line, /^import type /u, `${p}: types only from the export module`);
  }
});

const EXPORT_MODULE = 'apps/mobile/modules/qandeel-replay-export';
const EXPORT_KOTLIN = `${EXPORT_MODULE}/android/src/main/java/expo/modules/qandeelreplayexport`;

test('CP-β.2: the export runs on the phone\'s hardware encoder, with the server audio\'s own delay, and keeps only a verified file', () => {
  // RE-ANCHORED by CP-β.4 (the PO's authorization, 2026-11-29: the iOS writer behind the same interface; a declared re-anchor): both platforms.
  assert.deepEqual(JSON.parse(read(`${EXPORT_MODULE}/expo-module.config.json`)).platforms, ['android', 'apple'], 'Android, and iOS\'s writer (CP-β.4)');
  const encoder = read(`${EXPORT_KOTLIN}/ReplayVideoEncoder.kt`);
  assert.match(encoder, /it\.isEncoder && it\.supportedTypes\.contains\(AVC\) && it\.isHardwareAccelerated && !it\.isSoftwareOnly/u, 'hardware only');
  assert.match(encoder, /if \(Build\.VERSION\.SDK_INT < Build\.VERSION_CODES\.Q\) return null/u, 'no name-based hardware guess before API 29');
  assert.doesNotMatch(encoder, /allowSoftware|createEncoderByType|OMX\.google|c2\.android/u, 'never a software encoder');
  assert.match(encoder, /BITRATE_MODE_VBR/u);
  assert.doesNotMatch(encoder, /BITRATE_MODE_CBR|BITRATE_MODE_CQ/u, '§22.3: never CBR');
  assert.match(encoder, /KEY_PROFILE, MediaCodecInfo\.CodecProfileLevel\.AVCProfileMain\)/u, 'WP0 §5: Main');
  assert.match(encoder, /KEY_LEVEL, MediaCodecInfo\.CodecProfileLevel\.AVCLevel4\)/u, 'WP0 §5: Level 4.0');
  assert.match(encoder, /const val KEY_ENCODER_DELAY = "encoder-delay"/u);
  // Re-anchored at CP-γ (HONOR): the extractor's statement, else the file's own edit list (AacEditList); never a guess.
  assert.match(encoder, /val stated = if \(f\.containsKey\(KEY_ENCODER_DELAY\)\) f\.getInteger\(KEY_ENCODER_DELAY\) else AacEditList\.delaySamples\(part\.file, audioRate\)\n\s+val audioDelay = AacPriming\.delayOf\(stated, audioRate\)/u, 'the delay is read from the file');
  assert.match(read(`${EXPORT_KOTLIN}/AacPriming.kt`), /if \(stated == null\) throw IllegalStateException/u, 'never guessed');
  // Only what the extractor has not already applied from the file's edit list is removed (HONOR: twice = 21.5 ms early).
  // RE-ANCHORED by CP-β.3 (the PO's Q-1 / Q-2, 2026-11-29; 0206 D: the audio in parts; a declared re-anchor, the same rule): each part's own delay, each part's own shift.
  assert.match(encoder, /shifts\[k\] = AacPriming\.remainingUs\(x\.sampleTime, audioDelay, audioRate\)/u);
  assert.match(encoder, /val local = AacPriming\.retimedUs\(x\.sampleTime, audioShiftsUs\[audioPart\]\)/u);
  assert.match(read(`${EXPORT_KOTLIN}/AacPriming.kt`), /firstUnitUs == 0L -> delayUs\n\s+kotlin\.math\.abs\(firstUnitUs \+ delayUs\) <= oneSampleUs -> 0L\n\s+else -> throw IllegalStateException/u);
  // §22.4: the server's audio is an intermediate, deleted once muxed whatever the outcome (HONOR: it outlived a DONE).
  // RE-ANCHORED by CP-β.3 (the PO's Q-1 / Q-2, 2026-11-29; 0206 D: the audio in parts; a declared re-anchor, the same rule): every part is deleted.
  assert.match(encoder, /val muxed = release\(\)\n(\s+\/\/.*\n)?\s+o\.audio\.forEach \{ it\.file\.delete\(\) \}/u);
  // RE-ANCHORED by S8B-07 CP2-B (2026-11-30; declared): a discard also deletes the sanitized marker beside the file.
  assert.match(encoder, /fun discardFiles\(\) \{ partial\.delete\(\); ready\.delete\(\); out\.delete\(\); ReplayExportFiles\.markerOf\(out\)\.delete\(\); o\.audio\.forEach \{ it\.file\.delete\(\) \} \}/u);
  assert.doesNotMatch(encoder, /MediaCodec\.createEncoderByType\("audio|KEY_AAC_PROFILE/u, 'the audio is copied, never re-encoded');
  assert.match(encoder, /val fine = ended && error == null && muxed && started && framesIn > 0 && framesOut == framesIn/u);
  // Q-5: the frames are uploaded and encoded on the encoder's OWN render thread, in a context shared with nothing.
  assert.match(encoder, /private val glThread = HandlerThread\("qrx-gl"\)/u);
  assert.match(encoder, /eglCreateContext\(dpy, cfgs\[0\], EGL14\.EGL_NO_CONTEXT,/u, 'its own EGL context');
  assert.doesNotMatch(encoder, /eglGetCurrentContext|eglGetCurrentDisplay/u, 'never the calling thread\'s GL context');
  assert.match(encoder, /slot\.clear\(\); slot\.put\(pixels\.toDirectBuffer\(\)\); slot\.flip\(\)/u, 'the pixels are copied at once into a fixed slot');
  assert.match(encoder, /private val slots = ArrayBlockingQueue<ByteBuffer>\(SLOTS\)/u, 'a bounded queue');
  assert.match(encoder, /if \(!gl\.post \{ try \{ if \(!closing\) draw\(ptsUs\) \}/u, 'B′0: a repeat draws the last frame again, never a new upload');
  // Q-4: heat and a stall stop the export from a thread of its own, whatever the render thread or the codec is doing.
  assert.match(encoder, /watch\.scheduleAtFixedRate\(\{ check\(\) \}, ExportWatch\.PERIOD_MS, ExportWatch\.PERIOD_MS, TimeUnit\.MILLISECONDS\)/u);
  assert.match(encoder, /ExportWatch\.verdict\(status, \(System\.nanoTime\(\) - lastProgressNs\) \/ 1_000_000, expecting && stopped == null\)\?\.let \{ stop\(it\) \}/u);
  assert.match(encoder, /Thread\(\{ release\(\); discardFiles\(\) \}, "qrx-stop"\)\.start\(\)/u, 'the codec is released off the caller');
  const watchRule = read(`${EXPORT_KOTLIN}/ExportWatch.kt`);
  assert.match(watchRule, /ExportCapability\.mustStop\(thermalStatus\) -> "THERMAL"/u);
  assert.match(watchRule, /expectingFrames && sinceProgressMs >= STALL_MS -> "STALL"/u);
  assert.match(encoder, /Faststart\.apply\(partial, ready\)/u);
  const module = read(`${EXPORT_KOTLIN}/QandeelReplayExportModule.kt`);
  assert.match(module, /ctx\.noBackupFilesDir/u, 'app-private and never backed up');
  assert.match(module, /OnCreate \{ try \{ ReplayExportFiles\.sweep\(root\) \}/u, 'a crash leaves nothing: swept at app start');
  assert.match(module, /ReplayExportFiles\.inside\(root, it\)/u, 'it reads nothing outside its own folder');
  assert.match(module, /power\(\)\.addThermalStatusListener\(heatExecutor, l\)/u, 'PowerManager\'s thermal listener');
  // RE-ANCHORED by S8B-07 CP2-B (2026-11-30; declared): the delivery's upload progress is the module's second event.
  assert.match(module, /Events\("onStop", "onUploadProgress"\)/u);
  assert.match(module, /AsyncFunction\("finish"\)/u, 'the end of stream and faststart never block the JS thread');
  // The server's audio is fetched natively into the export folder (the JS side cannot write there), off the JS thread,
  // https only, and a discard (a cancel, a live call, a failure) cancels it and leaves no file of it.
  // RE-ANCHORED by CP-β.3 (the PO's Q-1 / Q-2, 2026-11-29; 0206 D: the audio in parts; a declared re-anchor, the same rule): one file per part.
  assert.match(module, /AsyncFunction\("fetchAudio"\) \{ url: String, headers: Map<String, String>, part: Int, promise: Promise ->/u);
  assert.match(module, /Executors\.newSingleThreadExecutor \{ r -> Thread\(r, "qrx-fetch"\)/u, 'on a thread of its own');
  assert.match(module, /AudioFetch\.fetch\(url, headers, ReplayExportFiles\.dir\(root\), AudioFetch\.nameOf\(part\), fetchLock, opened = \{ fetching = it \}, isCurrent = \{ fetchGeneration == gen \}\)/u);
  assert.match(module, /Function\("discard"\) \{\n\s+cancelFetch\(\)/u, 'a discard cancels the fetch first');
  assert.match(module, /synchronized\(fetchLock\) \{ ReplayExportFiles\.sweep\(root\) \}/u, 'and sweeps under the lock the rename takes');
  const fetch = read(`${EXPORT_KOTLIN}/AudioFetch.kt`);
  assert.match(fetch, /"https" -> true\n\s+"http" -> u\.host == "127\.0\.0\.1" \|\| u\.host == "localhost" \|\| u\.host == "\[::1\]" \|\| u\.host == "::1"\n\s+else -> false/u);
  assert.match(fetch, /require\(allowed\(url\)\)/u);
  assert.match(fetch, /c\.instanceFollowRedirects = false/u, 'a redirect never leaves https');
  assert.match(fetch, /synchronized\(lock\) \{\n\s+if \(!isCurrent\(\)\) throw IllegalStateException\("cancelled"\)\n\s+if \(!partial\.renameTo\(done\)\)/u, 'a cancelled fetch never places its file');
  assert.match(read('apps/mobile/src/replay-export/native.ts'), /fetchAudio\(url: string, headers: Readonly<Record<string, string>>, part: number\): Promise<string>;/u);
  // RE-ANCHORED by S8B-07 CP2-B (the PO's execution authorization, 2026-11-30; declared): CP2-B is the owner this pin
  // waited for. The gallery (MediaStore) and the share (ACTION_SEND) live in ReplayDelivery.kt alone, and the manifest
  // only names them; shared external storage stays forbidden everywhere.
  const deliveryFile = (p) => p.endsWith('/ReplayDelivery.kt') || p.endsWith('/AndroidManifest.xml');
  for (const p of files(`${EXPORT_MODULE}/android/src/main`)) {
    const code = read(p);
    assert.doesNotMatch(code, deliveryFile(p) ? /getExternalFilesDir|Environment\.getExternal/u : /MediaStore|getExternalFilesDir|Environment\.getExternal|ACTION_SEND|Intent\(/u, `${p}: no gallery, shared storage or share outside CP2-B's delivery`);
    assert.doesNotMatch(code, /\bLog\.[deiwv]\(|println\(|printStackTrace\(/u, `${p}: nothing is logged`);
  }
  assert.equal(isNativeImpactPath(`${EXPORT_KOTLIN}/ReplayVideoEncoder.kt`), true);
  const native = read('.github/workflows/s8b-07-replay-export-native-tests.yml');
  assert.match(native, /\.\/gradlew :qandeel-replay-export:testDebugUnitTest --no-daemon/u);
  assert.match(native, /- 'apps\/mobile\/modules\/qandeel-replay-export\/\*\*'/u);
});

test('CP-β.2: the engine yields to Live Voice, the heat and the server\'s re-check, and deletes everything it does not commit', () => {
  const engine = read('apps/mobile/src/replay-export/export-engine.ts');
  assert.match(engine, /if \(liveCall\.isLive\(\)\) return \{ kind: 'REFUSED', reasons: \['LIVE_CALL'\] \};/u, 'D-5: none during a call');
  assert.match(engine, /liveCall\.subscribe\(\(\) => \{ if \(liveCall\.isLive\(\)\) halt\('LIVE_CALL'\); \}\)/u, 'D-5: a call that begins stops it');
  assert.match(engine, /if \(!capability\.capable\) return \{ kind: 'REFUSED', reasons: capability\.reasons \};/u, 'D-7');
  assert.match(engine, /native\.thermal\(\) >= REPLAY_EXPORT_STOP_THERMAL\) halt\('THERMAL'\)/u);
  assert.match(engine, /if \(frame\.reuse && drawn\) \{\n\s+if \(await until\(native\.ready\(\)\) === STOPPED\) return stopNow\(\);\n\s+native\.repeat\(ptsUs\);/u, 'B′0: the encoder repeats the last frame');
  assert.match(engine, /const pixels = await until\(renderer\.draw\(frame\)\);/u);
  assert.match(engine, /Promise\.race\(\[work, stopped\]\)/u, 'Q-4 / Q-5: a stop never waits on a draw, a slot or an encode');
  assert.match(engine, /native\.addListener\('onStop', \(event\) => onStop\(event\.reason\)\)/u, 'the native watchdog stops it');
  assert.match(engine, /const current = await until\(ports\.revalidate\(\)\.catch\(\(\) => false\)\);/u, 'PRIV-02: re-checked before the commit');
  assert.ok(engine.indexOf('ports.revalidate()') < engine.indexOf('native.commit()'));
  assert.match(engine, /if \(touched && !committed\) \{ try \{ native\.discard\(\); \}/u, 'PRIV-03 / PRIV-05: nothing uncommitted is kept');
  // The server audio is fetched into the export folder only after its sweep (which would delete it), raced like the rest.
  // RE-ANCHORED by CP-β.3 (the PO's Q-1 / Q-2, 2026-11-29; 0206 D: the audio in parts; a declared re-anchor, the same rule): the port answers the parts.
  assert.match(engine, /const audioParts = await until\(ports\.audio\(native\.folder\(\)\)\.catch\(/u, 'the audio fetch is raced');
  assert.ok(engine.indexOf('native.sweep();') < engine.indexOf('ports.audio(native.folder())'), 'the audio is fetched after the sweep');
  assert.ok(engine.indexOf('ports.audio(native.folder())') < engine.indexOf('native.begin('), 'and before the encode begins');
  assert.doesNotMatch(engine, /audioPath: string/u, 'no audio written before the sweep');
  assert.doesNotMatch(engine, /console\.|setTimeout|setInterval|Date\.now|performance\.now/u, 'no log, no timer, no wall clock');
});

test('CP-β.2 (Q-5): the frames are drawn off the UI and JS threads, from the one frame plan, with the in-app Replay\'s faces', () => {
  const worker = read('apps/mobile/src/replay-export/worker-renderer.ts');
  assert.match(worker, /createWorkletRuntime\(\{ name: 'qrx-render' \}\)/u, 'a worklet runtime of its own');
  assert.doesNotMatch(worker, /scheduleOnUI|runOnUI|getUIRuntime|UIRuntimeId/u, 'never the UI runtime');
  assert.match(worker, /runOnRuntimeAsync\(runtime, drawOnWorker, wire, w\.scale\)/u);
  // Recorded as a picture and played, as the app's on-screen Canvas (RN Skia's native recorder) draws its frame: the
  // export's pixels are the app's exactly (HONOR 2026-11-29: drawn straight onto the surface, up to 3 / 255 apart).
  assert.match(worker, /drawReplayWireFrame\(Skia, recorder\.beginRecording\(state\.bounds\), state\.store, frame, scale\);\n\s+const picture = recorder\.finishRecordingAsPicture\(\);\n\s+recorder\.dispose\(\);\n\s+const canvas = state\.surface\.getCanvas\(\);\n\s+canvas\.clear\(Float32Array\.of\(0, 0, 0, 0\)\);\n\s+canvas\.drawPicture\(picture\);\n\s+picture\.dispose\(\);\n\s+state\.surface\.flush\(\);\n\s+const snapshot = state\.surface\.makeImageSnapshot\(\);\n\s+const raster = snapshot\.makeNonTextureImage\(\);\n\s+snapshot\.dispose\(\);/u, 'drawn and read back from the GPU on the worker');
  // Portability (the PO, 2026-11-29): the shared export code has no platform branch; the platform is the native module.
  for (const p of ['export-engine.ts', 'frame-executor.ts', 'worker-renderer.ts']) {
    const code = read(`apps/mobile/src/replay-export/${p}`).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gmu, '');
    assert.doesNotMatch(code, /Platform\.|from 'react-native'|requireOptionalNativeModule|NativeModules|'android'|'ios'/u, `${p}: shared, no platform branch`);
  }
  // The app's own images, drawn as they are: RN Skia's makeNonTextureImage is makeRasterImage, a decoded copy.
  assert.match(worker, /if \(!\(image as unknown as SkImageTexture\)\.isTextureBacked\(\)\) return image;/u);
  // Q-4 memory (HONOR 2026-11-29: a typed array per frame was never collected, +2.7 GB): one buffer for the export's life.
  assert.match(worker, /const pixels = new Uint8Array\(pw \* ph \* 4\);\n/u);
  assert.match(worker, /if \(\(image as SkImageInto\)\.readPixels\(0, 0, info, pixels, pw \* 4\) === null\) throw new Error\('READBACK'\);\n\s+return pixels;\n\s+\} finally \{ image\.dispose\(\); \}/u, 'each frame image released at once');
  assert.equal((worker.match(/new Uint8Array\(/gu) ?? []).length, 1, 'no typed array per frame');
  // Typography: the scene the in-app Replay draws, so the same faces — or the live weights in both, the fallback.
  assert.match(worker, /replayFramePlan\(scene, images, frame\.t, w\.width, w\.height, true, frame\.driftMs, cache\)/u);
  assert.doesNotMatch(worker, /faces:|typography:|settledReplayLabelFaces|useReplayLabelFaces/u, 'the export never picks faces of its own');
  const frame = read('apps/mobile/src/replay-cosmos/frame.tsx');
  assert.match(frame, /const plan = replayFramePlan\(scene, images, t, width, height, labels, driftMs\);/u, 'the app draws the same plan');
  const executor = read('apps/mobile/src/replay-export/frame-executor.ts');
  // RE-ANCHORED by SEMANTIC-ZOOM-RICHNESS-01 (Knowledge Bloom KB-8, 2026-12-04; a declared re-anchor): the executor draws
  // the plan's leaders at the plan's one alpha, still computing nothing a frame shows.
  // RE-ANCHORED again (SEMANTIC-ZOOM-RICHNESS-01, Knowledge Bloom clarification 2026-12-04; declared): it also draws the
  // plan's veils and two-stroke leaders with the plan's one underlay look (REPLAY_UNDERLAY) - still deciding nothing.
  assert.match(executor, /import \{ REPLAY_LEADER_ALPHA, REPLAY_PLATE_DRAWS, REPLAY_UNDERLAY, type ReplayFramePlan, type ReplayFrameImages \} from '\.\.\/replay-cosmos';/u);
  assert.doesNotMatch(executor, /cameraAt|knowledgeAt|attentionAt|plateOffsetOf|layerAlphaAt|placeLabels/u, 'the executor computes nothing a frame shows');
  assert.doesNotMatch(executor, /\.layout\(/u, 'no paragraph is laid out again off the JS thread');
  // Raw-render parity is against the app's ON-SCREEN frame: RN Skia's native recorder (an on-screen <Canvas> with
  // Reanimated 3) samples a plate as `makeShader(sampling)`, linear. (Offscreen `drawAsImage` uses the JS recorder, which
  // passes a linear sampling's filter / mipmap to makeShaderCubic as B / C: never the parity reference.)
  assert.match(executor, /image\.makeShaderOptions\(TileMode\.Repeat, TileMode\.Repeat, PLATE_SAMPLING\.filter, PLATE_SAMPLING\.mipmap, lm\)/u);
  assert.match(read('apps/mobile/src/cosmos/skia/parts.tsx'), /<ImageShader image=\{image\} tx="repeat" ty="repeat" fit="none" transform=\{transform\} sampling=\{PLATE_SAMPLING\} \/>/u);
  assert.doesNotMatch(executor, /makeShaderCubic/u);
});

test('CP-β.3 (0206): the server makes the video\'s audio in parts on the phone\'s clock; the phone muxes every part as it is', () => {
  // The server: a third transient kind, 48 kHz AAC-LC 96 kb/s (Q-1 / Q-2), behind the export gate, through the one request path.
  const sql = read('database/migrations/0206_s8b_07_replay_export_audio_v1.sql');
  assert.match(sql, /owner_kind = 'REPLAY_EXPORT' AND recording_id IS NULL AND replay_version_id IS NOT NULL/u);
  assert.match(sql, /voice_private\.capability_enabled_v1\('REPLAY_AUDIO_DISTRIBUTION'\)/u, 'behind the export gate');
  assert.match(sql, /z\.distribution_state = 'AUTHORIZED_FOR_DELIVERY'/u, 'an I-06C package authorized for delivery');
  assert.match(sql, /p\.destination_action IN \('DOWNLOAD', 'SHARE_EXTERNALLY'\)/u);
  assert.match(sql, /c_part_max bigint := 1200000;\n\s+c_grid bigint := 64;/u, 'AR-07: parts of at most 20 minutes, cut on the 64 ms grid');
  assert.match(sql, /RETURN QUERY SELECT \* FROM public\.server_request_transient_media_v1\(p_user_id, 'REPLAY_EXPORT', p_package_id, p_command_id\);/u, 'the one request path');
  const plan = read('apps/api/src/replay-media/transient-mix-plan.ts');
  assert.match(plan, /export const EXPORT_AUDIO: AudioFormat = Object\.freeze\(\{ rate: 48_000, bitrate: '96k' \}\);/u);
  assert.match(plan, /export const OUTPUT_RATE = 24_000;/u);
  assert.match(plan, /export const PLAYBACK_AUDIO: AudioFormat = Object\.freeze\(\{ rate: OUTPUT_RATE, bitrate: '32k' \}\);/u, 'playback unchanged');
  assert.match(read('apps/api/src/replay-media/replay-ffmpeg.ts'), /'-c:a', 'aac', '-profile:a', 'aac_low', '-b:a', format\.bitrate, '-ar', String\(format\.rate\), '-ac', '1'/u);
  assert.match(read('apps/api/src/replay-media/transient-media.controller.ts'), /@Post\('voice\/transient\/export\/:packageId\/:commandId'\)/u);
  // The phone: one file per part, each at its start; a part's trailing flush unit dropped; every part to its end, deleted once muxed.
  const encoder = read(`${EXPORT_KOTLIN}/ReplayVideoEncoder.kt`);
  assert.match(encoder, /val t = AacPriming\.placedUs\(local, part\.startUs, o\.audio\.getOrNull\(audioPart \+ 1\)\?\.let \{ it\.startUs - part\.startUs \}, audioRate\)/u);
  assert.match(encoder, /if \(t <= lastAudioUs\) throw IllegalStateException\("audio out of order"\)/u);
  assert.match(encoder, /if \(audioPart != o\.audio\.size\) error = "mux audio"/u, 'every part, to its end');
  assert.match(encoder, /private fun nextAudioPart\(\) \{\n\s+try \{ extractor\?\.release\(\) \} catch \(e: Exception\) \{\}\n\s+extractor = null\n\s+o\.audio\[audioPart\]\.file\.delete\(\)/u, 'a muxed part is deleted at once');
  assert.match(encoder, /AacPriming\.sameStream\(/u, 'the parts are one stream');
  assert.doesNotMatch(encoder, /MediaCodec\.createEncoderByType\("audio|KEY_AAC_PROFILE/u, 'never re-encoded');
  assert.match(read(`${EXPORT_KOTLIN}/AacPriming.kt`), /if \(lengthUs != null && \(lengthUs - localUs\) \* sampleRate < UNIT_SAMPLES \/ 2 \* 1_000_000L\) return null/u);
  const engine = read('apps/mobile/src/replay-export/export-engine.ts');
  assert.match(engine, /if \(finish\.audioParts !== audioParts\.length \|\| \(audioParts\.length > 0 && finish\.audioUnits === 0\)\) return \{ kind: 'FAILED', reason: 'AUDIO' \};/u);
  // The port: the phone's own paces, the parts end to end or nothing, the bearer in a header, nothing logged, no Replay route.
  const port = read('apps/mobile/src/replay-export/export-audio.ts');
  assert.match(port, /\/voice\/transient\/export\/\$\{encodeURIComponent\(options\.packageId\)\}\/\$\{encodeURIComponent\(options\.commandId\)\}/u);
  assert.match(port, /JSON\.stringify\(\{ textPaceMs: presentation\.textPaceMs \}\)/u);
  assert.match(port, /if \(set\.parts\.reduce\(\(sum, p\) => sum \+ p\.durationMs, 0\) !== presentation\.durationMs\) throw new ReplayExportAudioError\('LENGTH_MISMATCH'\);/u);
  assert.match(port, /textPaceMs: clock\.blocks\.filter\(\(b\) => b\.kind === 'TEXT'\)\.map\(\(b\) => b\.endMs - b\.startMs\)/u, 'the paces are the clock\'s own');
  const code = port.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gmu, '');
  assert.doesNotMatch(code, /console\.|setTimeout|setInterval|Date\.now|\/replay\/|Platform\.|from 'react-native'/u, 'no log, no timer, no Replay route, no platform branch');
});

test('CP-β.3 acceptance (the PO, 2026-11-29): a cut through sound is inaudible and loses nothing; no imposed maximum duration', () => {
  // The encoders' overlap at every cut: a later part's lead, stated as encoder delay; an earlier part's tail, dropped.
  const plan = read('apps/api/src/replay-media/transient-export-plan.ts');
  assert.match(plan, /export const EXPORT_LEAD_SAMPLES = 4 \* AAC_UNIT_SAMPLES;/u);
  assert.match(plan, /export const EXPORT_TAIL_SAMPLES = 1 \* AAC_UNIT_SAMPLES;/u);
  assert.match(plan, /const lead = partFrom > 0 \? EXPORT_LEAD_SAMPLES : 0;\n\s+const tail = partTo < presentationEnd \? EXPORT_TAIL_SAMPLES : 0;/u);
  assert.match(plan, /at: \(shift \+ timeline\.fileMs\(a\)\) \* spm \+ lead \}, totalSamples\)/u);
  const ffmpeg = read('apps/api/src/replay-media/replay-ffmpeg.ts');
  assert.match(ffmpeg, /const lead = leadSamples > 0 \? \['-output_ts_offset', \(-leadSamples \/ format\.rate\)\.toFixed\(6\)\] : \[\];/u);
  // The stated delay is read back from the written file, never assumed from the arguments.
  assert.match(read('apps/api/src/replay-media/transient-mixer.ts'),
    /if \(plan\.ownerKind === 'REPLAY_EXPORT' && await editListStart\(output\) !== AAC_ENCODER_PRIMING_SAMPLES \+ \(plan\.leadSamples \?\? 0\)\) \{/u);
  // 0206 F reads every run reaching into the encoded span, and names the presentation's end.
  const sql = read('database/migrations/0206_s8b_07_replay_export_audio_v1.sql');
  assert.match(sql, /WHERE o\.off < v_to \+ 22 AND o\.off \+ r\.expected_duration_ms > v_from - 86/u);
  assert.match(sql, /SELECT 'JOB'::text, v_job\.run_ordinal, v_layout\.part_ends_ms\[cardinality\(v_layout\.part_ends_ms\)\], v_job\.storage_key,/u);
  assert.match(plan, /EXPORT_LEAD_MS_CEIL = Math\.ceil\(EXPORT_LEAD_SAMPLES \/ EXPORT_SAMPLES_PER_MS\);/u);
  // The proofs that hold it: the plan's property test, the verifier's grid-only cut and re-ask, the real-ffmpeg junction.
  assert.match(read('apps/api/src/replay-media/transient-export-plan.spec.ts'), /at any cut on the grid, the kept samples of the parts are the presentation exactly, end to end/u);
  const verifier = read('database/verify-migration-0206.mjs');
  assert.match(verifier, /'the one run sounding across the cut is read by both parts'/u);
  assert.match(verifier, /E5 the revalidation before the commit/u);
  const worker = read('database/prove-0196-media-worker.mjs');
  assert.match(worker, /await w13ExportJunction\(report\);/u);
  assert.match(worker, /assert\.ok\(coldJunction\.max > noise && coldJunction\.snrDb < snr - 3,/u, 'the criterion is shown to catch a click');
  // The phone is unchanged: a stated delay of any whole number of units is dropped as priming (JUnit), the tail by the half-unit rule.
  assert.match(read(`${EXPORT_KOTLIN.replace('/main/', '/test/')}/ReplayExportPartsTest.kt`), /CP-beta-3 a part after a cut states its lead as encoder delay/u);
  // No imposed maximum: the revalidation re-asks the SOURCE under the same command; the parts' lifetime is no criterion.
  const port = read('apps/mobile/src/replay-export/export-audio.ts');
  assert.match(port, /try \{ set = await ask\(\); \} catch \{ return false; \}/u);
  assert.match(port, /if \(set\.state === 'EXPIRED' \|\| set\.state === 'RELEASED'\) return true;/u);
  assert.doesNotMatch(port.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gmu, ''), /\/status/u, 'no status read decides the commit');
});

test('CP-γ (the PO, 2026-11-29): the parts\' naming imposes no duration limit — no cap on the count of parts, server or phone', () => {
  const sql = read('database/migrations/0206_s8b_07_replay_export_audio_v1.sql');
  assert.match(sql, /cardinality\(run_offsets_ms\) >= 1 AND cardinality\(part_ends_ms\) >= 1\n/u);
  assert.doesNotMatch(sql, /cardinality\(part_ends_ms\) (BETWEEN|<|<=)/u, 'the layout caps no count of parts');
  const kotlin = read(`${EXPORT_KOTLIN}/AudioFetch.kt`);
  const kmodule = read(`${EXPORT_KOTLIN}/QandeelReplayExportModule.kt`);
  const swiftFetch = read(`${EXPORT_MODULE}/ios/Core/AudioFetch.swift`);
  const smodule = read(`${EXPORT_MODULE}/ios/Expo/QandeelReplayExportModule.swift`);
  assert.match(kotlin, /require\(part >= 0\) \{ "bad audio part" \}\n\s+return "audio-%03d\.m4a"\.format\(part\)/u);
  assert.match(kmodule, /if \(part < 0\) promise\.reject\("ERR_REPLAY_EXPORT_AUDIO", "bad audio part", null\)/u);
  assert.match(swiftFetch, /guard part >= 0 else \{ throw Refusal\.badPart \}\n\s+return String\(format: "audio-%03d\.m4a", part\)/u);
  assert.match(smodule, /guard part >= 0 else \{ promise\.reject\("ERR_REPLAY_EXPORT_AUDIO", "bad audio part"\); return \}/u);
  for (const [name, text] of [['AudioFetch.kt', kotlin], ['module.kt', kmodule], ['AudioFetch.swift', swiftFetch], ['module.swift', smodule]]) {
    assert.doesNotMatch(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gmu, ''), /0\.\.999|0\.\.\.999|\b999\b/u, `${name} caps the part index`);
  }
  assert.match(read(`${EXPORT_KOTLIN.replace('/main/', '/test/')}/ReplayExportPartsTest.kt`), /assertEquals\("audio-123456\.m4a", AudioFetch\.nameOf\(123_456\)\)/u);
  assert.match(read(`${EXPORT_MODULE}/ios/Tests/ReplayExportRulesTests.swift`), /XCTAssertEqual\(try AudioFetch\.nameOf\(123_456\), "audio-123456\.m4a"\)/u);
});

test('CP-γ (HONOR, 2026-11-29): a part whose edit list carries the lead states its delay in the file; the extractor\'s silence is no guess', () => {
  // The platform extractor states no `encoder-delay` for the lead part (elst 5120): the delay is then read from the
  // file's own edit list — only the one sound track's single edit, in its own rate — and still checked against the
  // first unit; anything else stays null and is refused as before.
  const encoder = read(`${EXPORT_KOTLIN}/ReplayVideoEncoder.kt`);
  assert.match(encoder, /val stated = if \(f\.containsKey\(KEY_ENCODER_DELAY\)\) f\.getInteger\(KEY_ENCODER_DELAY\) else AacEditList\.delaySamples\(part\.file, audioRate\)\n\s+val audioDelay = AacPriming\.delayOf\(stated, audioRate\)\n\s+shifts\[k\] = AacPriming\.remainingUs\(x\.sampleTime, audioDelay, audioRate\)/u);
  const list = read(`${EXPORT_KOTLIN}/AacEditList.kt`);
  assert.match(list, /val trak = sound\.singleOrNull\(\) \?: return null/u, 'exactly one sound track');
  assert.match(list, /if \(timescale != sampleRate\.toLong\(\)\) return null/u, 'in the track\'s own rate');
  assert.match(list, /moov\.getInt\(elst\.start \+ 4\) != 1\) return null/u, 'exactly one edit');
  assert.match(list, /return if \(mediaTime in 0\.\.Int\.MAX_VALUE\.toLong\(\)\) mediaTime\.toInt\(\) else null/u, 'no empty edit');
  assert.doesNotMatch(list.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gmu, ''), /Log\.|println|\b5120\b|\b4096\b/u, 'no log line, no assumed delay');
  assert.match(read(`${EXPORT_KOTLIN.replace('/main/', '/test/')}/AacEditListTest.kt`), /the server's own lead part \(the iOS fixture, made with the server's flags\) states 5120, the first part 1024/u);
  assert.match(AacPrimingDelayRule(), /if \(stated == null\) throw IllegalStateException\("the audio states no encoder delay \(refused: never guessed\)"\)/u);
});
function AacPrimingDelayRule() { return read(`${EXPORT_KOTLIN}/AacPriming.kt`); }

test('CP-γ (CI, macOS host): iOS carries the first part\'s priming as the pre-roll, its trim stated; AVAssetWriter adds none of its own', () => {
  // Left out, or stated as a zero or a positive trim alone, AVAssetWriter assumed its AAC priming (2112): it added units
  // and wrote an edit at 960 (CI 2026-11-29, three rounds). The CI diagnostic (rounds 4-6) found what Apple's own
  // passthrough copy carries: every unit states AAC's one-unit pre-roll (GradualDecoderRefresh 1, authoritative). With
  // it and the server's priming unit as the pre-roll (a positive trim), the track is the server's units exactly and the
  // edit is the server's delay; a later part's priming and lead are still dropped.
  const writer = read(`${EXPORT_MODULE}/ios/Core/ReplayVideoWriter.swift`);
  assert.match(writer, /CMSetAttachment\(sample, key: kCMSampleBufferAttachmentKey_GradualDecoderRefresh, value: 1 as CFNumber, attachmentMode: kCMAttachmentMode_ShouldPropagate\)/u);
  assert.match(writer, /static let preRollKey = "IsGradualDecoderRefreshAuthoritative" as CFString/u);
  assert.match(writer, /packetDescriptions: &packet, sampleBufferOut: &sample\) == noErr, let sample else \{ throw Refused\(reason: "mux audio"\) \}\n\s+statesPreRoll\(sample\)\n\s+return sample/u, 'every unit states its pre-roll');
  assert.ok(!existsSync(join(root, `${EXPORT_MODULE}/ios/Tests/AudioPrimingDiagnosticTests.swift`)), 'the CI diagnostic is gone');
  assert.match(writer, /if audioPart == 0 \{\n\s+let before = unit\.mediaTime - Int64\(partDelays\[0\]\)\n\s+let sample = try Self\.audioSample\(currentBytes, unit, format, at: before, rate: audioRate\)\n\s+try Self\.statesTrim\(sample, samples: min\(AacPriming\.unitSamples, -before\), rate: audioRate\)/u);
  assert.match(writer, /\} else \{\n\s+lock\.lock\(\); primingDropped \+= 1; lock\.unlock\(\)\n\s+\}/u, 'a later part\'s priming and lead are dropped');
  assert.match(writer, /guard samples > 0, let trim = CMTimeCopyAsDictionary\(CMTime\(value: samples, timescale: CMTimeScale\(rate\)\), allocator: kCFAllocatorDefault\)/u, 'never a zero trim');
  assert.match(writer, /CMSetAttachment\(sample, key: kCMSampleBufferAttachmentKey_TrimDurationAtStart, value: trim, attachmentMode: kCMAttachmentMode_ShouldPropagate\)/u);
  assert.doesNotMatch(writer, /statesNoPriming/u);
  // The writer test requires the muxed track to be the server's units exactly, its edit the server's delay.
  const test = read(`${EXPORT_MODULE}/ios/Tests/ReplayVideoWriterTests.swift`);
  assert.match(test, /XCTAssertEqual\(muxed\.statedDelay, 1024, "the server's delay, stated as its file states it"\)/u);
  assert.match(test, /let expected = src0\.units\[0\.\.\.48\]\.map .* \+ src1\.units\[5\.\.\.52\]\.map/u);
  assert.match(test, /XCTAssertEqual\(muxed\.units\.map \{ Array\(bytes\[\$0\.offset\.\.<\(\$0\.offset \+ \$0\.size\)\]\) \}, expected\)/u);
  assert.match(test, /XCTAssertEqual\(r\["primingCarried"\] as\? Int, 1,/u);
});

const EXPORT_SWIFT = `${EXPORT_MODULE}/ios`;

test('CP-β.4 (the PO, 2026-11-29): iOS\'s writer implements the same interface with the same rules; the platform stays behind it', () => {
  const config = JSON.parse(read(`${EXPORT_MODULE}/expo-module.config.json`));
  assert.deepEqual(config.apple, { modules: ['QandeelReplayExportModule'], podspecPath: ['ios/QandeelReplayExport.podspec'], swiftModuleName: 'QandeelReplayExport' });
  assert.match(read(`${EXPORT_SWIFT}/QandeelReplayExport.podspec`), /s\.source_files = 'Core\/\*\*\/\*\.swift', 'Expo\/\*\*\/\*\.swift'/u);
  // The boundary opens to iOS and nowhere else; the shared engine still has no platform branch (the CP-β.2 pin above).
  assert.match(read('apps/mobile/src/replay-export/native.ts'), /return Platform\.OS === 'android' \|\| Platform\.OS === 'ios' \? requireOptionalNativeModule<ReplayExportNative>\('QandeelReplayExport'\) : null;/u);
  const writer = read(`${EXPORT_SWIFT}/Core/ReplayVideoWriter.swift`);
  // Hardware only: required, then read back; before iOS 17.4 the platform cannot say, so there is none (as Android < API 29).
  assert.match(writer, /guard #available\(iOS 17\.4, macOS 10\.9, \*\) else \{ throw Refused\(reason: "no hardware H\.264 encoder \(software fallback refused\)"\) \}\n\s+spec\[kVTVideoEncoderSpecification_RequireHardwareAcceleratedVideoEncoder as String\] = true/u);
  assert.match(writer, /VTSessionCopyProperty\(session, key: kVTCompressionPropertyKey_UsingHardwareAcceleratedVideoEncoder, allocator: kCFAllocatorDefault, valueOut: &using\)/u, 'read back, never assumed');
  assert.match(writer, /try set\(kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_Main_4_0, /u, 'Main@4.0');
  assert.match(writer, /try set\(kVTCompressionPropertyKey_AverageBitRate, NSNumber\(value: o\.bitrateCeiling\)/u, 'VBR at the ceiling');
  assert.doesNotMatch(writer, /ConstantBitRate|kVTCompressionPropertyKey_Quality\b/u, '§22.3: never CBR');
  assert.match(writer, /try set\(kVTCompressionPropertyKey_MaxKeyFrameIntervalDuration, NSNumber\(value: o\.iframeSec\)/u, 'the GOP');
  // The audio is the server's AAC, read from each part's own tables, its delay stated by the file, copied, never re-encoded.
  assert.match(writer, /let delay = try AacPriming\.delayOf\(stated: track\.statedDelay, sampleRate: track\.sampleRate\)/u);
  assert.match(writer, /AVAssetWriterInput\(mediaType: \.audio, outputSettings: nil, sourceFormatHint: audioFormat\)/u, 'passthrough');
  assert.doesNotMatch(writer, /AVAudioConverter|AudioConverterNew|AVAssetReader|kAudioFormatLinearPCM|AVAudioPCMBuffer/u, 'the audio is copied, never decoded or re-encoded');
  assert.match(writer, /guard let local = AacPriming\.retimedUs\(unit\.mediaTime \* 1_000_000 \/ rate, shiftUs: audioShiftsUs\[audioPart\]\)/u);
  assert.match(writer, /guard let t = try AacPriming\.placedUs\(localUs: local, startUs: part\.startUs, lengthUs: length, sampleRate: audioRate\)/u);
  assert.match(writer, /if audioPart != o\.audio\.count \{ audioError = true \}/u, 'every part, to its end');
  assert.match(writer, /let muxed = release\(\)\n(\s+\/\/.*\n)?\s+o\.audio\.forEach \{ try\? FileManager\.default\.removeItem\(at: \$0\.file\) \}/u, '§22.4: every part deleted');
  // Only a verified file is kept, faststarted by the same rule as Android's (AVAssetWriter's own network optimisation is off).
  assert.match(writer, /let fine = ended && clean && muxed && started && counts\.0 > 0 && counts\.1 == counts\.0/u);
  assert.match(writer, /assetWriter\.shouldOptimizeForNetworkUse = false/u);
  assert.match(writer, /chunks = try Faststart\.apply\(src: partial, dst: ready\)/u);
  // Q-4 / Q-5: its own queues, a bounded slot queue, a repeat of the same buffer, a watchdog of its own, a stop off the caller.
  assert.match(writer, /private let videoQueue = DispatchQueue\(label: "qrx-video"\)/u);
  assert.match(writer, /static let slots = 3/u);
  assert.match(writer, /guard let slot = free\.popLast\(\) else \{ throw Refused\(reason: "no free slot \(await ready\)"\) \}/u);
  assert.match(writer, /guard let buffer = lastBuffer else \{ fail\("render"\); return \}\n\s+do \{ try encode\(buffer, ptsUs\) \}/u, 'B′0: the same buffer again');
  assert.match(writer, /timer\.schedule\(deadline: \.now\(\) \+ \.milliseconds\(Int\(ExportWatch\.periodMs\)\), repeating: \.milliseconds\(Int\(ExportWatch\.periodMs\)\)\)/u);
  assert.match(writer, /ExportWatch\.verdict\(thermalStatus: status, sinceProgressMs: since, expectingFrames: expectingFrames\)/u);
  assert.match(writer, /let t = Thread \{ \[self\] in _ = release\(\); discardFiles\(\) \}\n\s+t\.name = "qrx-stop"/u);
  // The same rules, the same numbers.
  const kotlin = (name) => read(`${EXPORT_KOTLIN}/${name}`);
  const swift = (name) => read(`${EXPORT_SWIFT}/Core/${name}`);
  assert.match(kotlin('ExportCapability.kt'), /MIN_AVAILABLE_MEMORY = 512L \* 1024 \* 1024/u);
  assert.match(swift('ExportCapability.swift'), /static let minAvailableMemory: Int64 = 512 \* 1024 \* 1024/u);
  assert.match(swift('ExportCapability.swift'), /static let startThermalMax = 1/u);
  assert.match(swift('ExportCapability.swift'), /static let stopThermalAt = 3/u);
  assert.match(swift('ExportCapability.swift'), /static let bytesPerMsBound: Int64 = 2 \* 1000/u);
  assert.match(swift('ExportWatch.swift'), /static let stallMs: Int64 = 15_000/u);
  assert.match(swift('ExportWatch.swift'), /static let periodMs: Int64 = 500/u);
  assert.match(swift('ExportCapability.swift'), /case 2: return 3\n\s+default: return 4/u, 'serious stops it; an unknown state is never cool');
  assert.match(swift('AacPriming.swift'), /guard let stated else \{ throw Refusal\.noEncoderDelay \} \/\/ never guessed/u);
  assert.match(swift('AacPriming.swift'), /if firstUnitUs == 0 \{ return delayUs \}\n\s+if abs\(firstUnitUs \+ delayUs\) <= oneSampleUs \{ return 0 \}\n\s+throw Refusal\.delayDisagrees/u);
  assert.match(swift('AacPriming.swift'), /if let lengthUs, \(lengthUs - localUs\) \* Int64\(sampleRate\) < unitSamples \/ 2 \* 1_000_000 \{ return nil \}/u);
  assert.match(swift('Mp4.swift'), /guard objectType == 2 else \{ throw Refusal\.bad\("not AAC-LC"\) \}/u);
  assert.match(swift('AudioFetch.swift'), /case "https": return true\n\s+case "http": return host == "127\.0\.0\.1" \|\| host == "localhost" \|\| host == "\[::1\]" \|\| host == "::1"\n\s+default: return false/u);
  assert.match(swift('AudioFetch.swift'), /newRequest request: URLRequest, completionHandler: @escaping \(URLRequest\?\) -> Void\) \{\n\s+completionHandler\(nil\)/u, 'a redirect never leaves https');
  assert.match(swift('AudioFetch.swift'), /let config = URLSessionConfiguration\.ephemeral/u, 'no cookie, no URL cache');
  assert.match(swift('AudioFetch.swift'), /lock\.lock\(\)\n\s+defer \{ lock\.unlock\(\) \}\n\s+guard isCurrent\(\) else \{ throw AudioFetch\.Refusal\.cancelled \}/u, 'a cancelled fetch never places its file');
  assert.match(swift('ReplayExportFiles.swift'), /values\.isExcludedFromBackup = true/u, 'never in a backup');
  // The module: the same functions and event; app-private; swept at start; the heat heard; a discard cancels the fetch first.
  const module = read(`${EXPORT_SWIFT}/Expo/QandeelReplayExportModule.swift`);
  for (const fn of ['capability', 'sweep', 'folder', 'thermal', 'begin', 'frameRgba', 'repeat', 'commit', 'discard']) assert.match(module, new RegExp(`Function\\("${fn}"\\)`, 'u'), fn);
  for (const fn of ['fetchAudio', 'ready', 'finish']) assert.match(module, new RegExp(`AsyncFunction\\("${fn}"\\)`, 'u'), fn);
  // RE-ANCHORED by S8B-07 CP2-B (2026-11-30; declared): the delivery's upload progress is the module's second event.
  assert.match(module, /Events\("onStop", "onUploadProgress"\)/u);
  assert.match(module, /FileManager\.default\.urls\(for: \.applicationSupportDirectory, in: \.userDomainMask\)\[0\]/u);
  assert.match(module, /OnCreate \{ _ = try\? ReplayExportFiles\.sweep\(self\.root\) \}/u);
  assert.match(module, /ProcessInfo\.thermalStateDidChangeNotification/u);
  assert.match(module, /Function\("discard"\) \{ \(\) throws -> Int in\n\s+self\.cancelFetch\(\)/u);
  assert.match(module, /self\.fetchLock\.lock\(\)\n\s+defer \{ self\.fetchLock\.unlock\(\) \}\n\s+return try ReplayExportFiles\.sweep\(self\.root\)/u);
  assert.match(module, /try ReplayExportFiles\.inside\(self\.root, path: path\)/u, 'it reads nothing outside its own folder');
  assert.doesNotMatch(module, /hardwareOnly/u, 'the app never lifts the hardware requirement');
  for (const p of files(EXPORT_SWIFT).filter((x) => /\.swift$/u.test(x) && !x.includes('/Tests/'))) {
    const code = read(p);
    // RE-ANCHORED by S8B-07 CP2-B (2026-11-30; declared): the Photos add-only save and the share sheet live in the module
    // alone (CP2-B's delivery); a shared folder and the legacy save stay forbidden everywhere.
    assert.doesNotMatch(code, p.endsWith('/Expo/QandeelReplayExportModule.swift')
      ? /UIDocumentInteractionController|\.documentDirectory|UISaveVideoAtPathToSavedPhotosAlbum/u
      : /PHPhotoLibrary|UIActivityViewController|UIDocumentInteractionController|\.documentDirectory|UISaveVideoAtPathToSavedPhotosAlbum/u, `${p}: no gallery, shared folder or share outside CP2-B's delivery`);
    assert.doesNotMatch(code, /\bprint\(|NSLog\(|os_log\(|\bLogger\(|debugPrint\(/u, `${p}: nothing is logged`);
  }
  assert.equal(isNativeImpactPath(`${EXPORT_SWIFT}/Core/ReplayVideoWriter.swift`), true);
  // Its tests: the Kotlin cases mirrored, the writer end to end, on the host and on the simulator.
  const tests = read(`${EXPORT_SWIFT}/Tests/ReplayExportRulesTests.swift`);
  for (const name of ['testTheAacEncoderDelayIsReadFromTheFileNeverGuessedAndPrimingUnitsAreDropped', 'testCPBeta3APartAfterACutStatesItsLeadAsEncoderDelayEveryUnitBeforeItsStartIsDroppedNoneAfter',
    'testTheServersPartIsReadFromItsOwnSampleTablesWithItsStatedDelay', 'testFaststartMovesMoovBeforeMdatAndShiftsEveryChunkOffsetByMoovsSize']) assert.match(tests, new RegExp(`func ${name}\\(`, 'u'), name);
  const writerTests = read(`${EXPORT_SWIFT}/Tests/ReplayVideoWriterTests.swift`);
  assert.match(writerTests, /func testTwoServerPartsAreMuxedUnitForUnitWithoutReencodeAtTheirStartsAndEveryFrameCameOut\(\)/u);
  assert.match(writerTests, /XCTAssertEqual\(muxed\.units\.map \{ Array\(bytes\[\$0\.offset\.\.<\(\$0\.offset \+ \$0\.size\)\]\) \}, expected\)/u, 'byte for byte');
  const fixtures = { 'part-0.m4a': 'e2a74fdd3ccd44b9e7173a59f1bf5317895f9b6da2f2a4272f2c1e14399a73f0', 'part-1.m4a': '9c71f3d3f98d8c5ab241e41b2cb116d85ad7d3b68b83b663a97e1133da61a373' };
  // Kept as base64 text: no audio file ships under the app (the S8B-06 CP3 rule; the call module's text fixture precedent).
  for (const [name, sha] of Object.entries(fixtures)) {
    const bytes = Buffer.from(read(`${EXPORT_SWIFT}/Tests/Fixtures/${name}.base64.txt`).replace(/\s/gu, ''), 'base64');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha, `${name}: the server-format fixture is unchanged`);
  }
  const workflow = read('.github/workflows/s8b-07-replay-export-native-tests.yml');
  assert.match(workflow, /working-directory: apps\/mobile\/modules\/qandeel-replay-export\/ios\n\s+run: swift test 2>&1/u);
  assert.match(workflow, /xcodebuild test -scheme "\$scheme" -destination "id=\$\{\{ steps\.sim\.outputs\.udid \}\}"/u);
});
