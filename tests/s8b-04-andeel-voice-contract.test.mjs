import assert from 'node:assert/strict';
import { rebrandHistoricalCopy, rebrandApproved } from './brand-identity-migration.mjs';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// S8B-04 — QANDEEL's Voice (CP1: Server & Intelligence, migration 0187). This static contract proves, with no database
// and nothing sent off the machine:
//   - every Copy Gate row the Product Owner APPROVED verbatim for CP1 on 2026-11-01 (TM-01 … TM-03, S-01 … S-06,
//     K-01 … K-15, F-01) is byte-identical in the implementation record and the code that uses it; the consent text
//     0187 installs is K-01 … K-15 under the digests its deploy guard requires, and V1 stays history;
//   - the record states CP1 UNDER REVIEW (not CLOSED), H26 pending, and the VA-11R amendment exists;
//   - 0187 opens no voice gate and is wired into CI with its verifier and its Listen proof (pg and PostgREST);
//   - the ONE speech route: Google Cloud (aiplatform) through ADC, gemini-3.8-flash-tts, Achird, a closed request body;
//     no AI Studio, no Gemini SDK, no API key, no fallback;
//   - Listen: the GET reads the 15-minute store only and never starts paid work; no mobile Listen surface in CP1;
//   - TM-01 reaches the model on a VOICE_NOTE turn only (the Voice Note runner alone passes it), TM-03 only when the
//     hint policy is not OFF (CP1: OFF), TM-02 is wired nowhere; the lexicon candidates stay disabled until P-1;
//   - nothing in ANDEEL's voice code logs.
// The behaviour itself is proven by verify-migration-0187, prove-0187 (pg locally and in CI; PostgREST in CI), the API
// specs (speech-rendering, the reply channel, the Vertex adapter against its fake server, Listen) the record names.
//
// CP2 (the automatic voice reply and the Fast Voice Path, S8B-04's closing change, 2026-11-02; record §11) adds:
//   - T2-01 … T2-07 and R-01 APPROVED verbatim in the record and the phone; VOICE_RECORDING_V3 (V2 with K-07, K-08 and
//     K-13 replaced) current in the API and the phone, installed by 0188 under its guarded digests, with V2 and V1 kept as
//     unchanged history; the record states S8B-04's closing state and the FVP amendment exists;
//   - 0188 opens no voice gate and its verifier runs in CI;
//   - one consent vocabulary across the layers (D4), and a released player stopped and released.

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/gu, '\n');
const RECORD = 'docs/e2e/QANDEEL_S8B_04_QANDEEL_VOICE_IMPLEMENTATION_RECORD_v1.md';
const AMENDMENT = 'docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8B-04_VA-11R_TTS_ABUSE_MONITORING_CONTROLLED_AMENDMENT_v1.0.md';
const M0187 = 'database/migrations/0187_s8b_04_qandeel_voice_v1.sql';
const M0188 = 'database/migrations/0188_s8b_04_fast_voice_path_v1.sql';
const M0234 = 'database/migrations/0234_recovery_01_task_11_permanent_voice_messages_v1.sql';
const FVP = 'docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8B-04_FAST_VOICE_PATH_CONTROLLED_AMENDMENT_v1.0.md';
const MOBILE_COPY = 'apps/mobile/src/voice-note/voice-note-copy.ts';
const POLICY = 'apps/api/src/conversation/behavioral-response-policy.service.ts';
const CONSENT = 'apps/api/src/voice-media/voice-consent-text.ts';
const codeOnly = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/gu, '$1');
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const unescape = (s) => s.replace(/\\'/gu, "'");
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === 'node_modules' || name === 'dist') return [];
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
const files = (dir) => walk(join(root, dir)).map((p) => relative(root, p).replaceAll('\\', '/'));

/** The APPROVED rows as the record states them: `| ID | APPROVED | a | b |` (TM rows: `| ID | APPROVED | text |`); `\|` is a literal bar. */
function approvedRows() {
  const rows = new Map();
  for (const line of read(RECORD).split('\n')) {
    if (!/^\| (?:TM|S|K|F)-\d{2} \| APPROVED \|/u.test(line)) continue;
    const cells = line.slice(1, -1).split(/(?<!\\)\|/u).map((c) => c.trim().replace(/\\\|/gu, '|'));
    rows.set(cells[0], { a: cells[2], b: cells[3] });
  }
  return rows;
}
/** CP2's APPROVED rows as the record states them: `| V3 K-07 | APPROVED | a | b |`, `| T2-01 | … |`, `| R-01 | … |`. */
function approvedRowsCp2() {
  const rows = new Map();
  for (const line of read(RECORD).split('\n')) {
    if (!/^\| (?:V3 K-\d{2}|T2-\d{2}|R-01) \| APPROVED \|/u.test(line)) continue;
    const cells = line.slice(1, -1).split(/(?<!\\)\|/u).map((c) => c.trim().replace(/\\\|/gu, '|'));
    rows.set(cells[0], { a: cells[2], b: cells[3] });
  }
  return rows;
}
/** `id: 'K-..', ar: '…', en: '…'` rows of a slice of a source file (single-quoted literals), unescaped. */
const kRows = (text) => [...text.matchAll(/id: '(K-\d{2})',\s*ar: '((?:[^'\\]|\\')*)',\s*en: '((?:[^'\\]|\\')*)'/gu)]
  .map((m) => ({ id: m[1], ar: unescape(m[2]), en: unescape(m[3]) }));
const between = (text, from, to) => {
  const start = text.indexOf(from);
  assert.ok(start >= 0, `${from} is present`);
  return text.slice(start, to ? text.indexOf(to, start) : undefined);
};
const ids = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`);
const constant = (text, name) => {
  const m = new RegExp(`export const ${name} = '((?:[^'\\\\]|\\\\')*)';`, 'u').exec(text);
  assert.ok(m, `${name} is a single-quoted literal`);
  return unescape(m[1]);
};

test('the record carries every CP1 and CP2 Copy Gate row APPROVED and states S8B-04\'s closing state (BG-09); H26 stays pending', () => {
  const rows = approvedRows();
  assert.deepEqual([...rows.keys()].sort(), [...ids('TM', 3), ...ids('S', 6), ...ids('K', 15), 'F-01'].sort());
  assert.deepEqual([...approvedRowsCp2().keys()].sort(), ['R-01', ...ids('T2', 7), 'V3 K-07', 'V3 K-08', 'V3 K-13'].sort());
  const record = read(RECORD);
  assert.doesNotMatch(record, /^\| (?:TM|S|K|F|T2|R|V3 K)-\d{2} \| PROPOSED \|/mu, 'no Copy Gate row is left PROPOSED');
  const banner = /^\*\*Status:\*\* (.+)$/mu.exec(record)[1];
  assert.match(banner, /^`S8B-04 CLOSED \/ READY FOR THE PRODUCT OWNER'S MERGE DECISION \(2026-11-02, the CP2 closing change/u);
  assert.match(banner, /CP1 MERGED THROUGH PR #372 AS 54b5333e/u);
  assert.match(banner, /NOT MERGED \(MERGE ONLY ON THE PRODUCT OWNER'S EXPLICIT «ادمج»\)/u);
  assert.match(banner, /THE PAID RUNS \(D-S5, SPEECHMATICS REALTIME QUALITY, P-1\) NOT RUN, NOT AUTHORIZED/u);
  assert.match(banner, /MIGRATIONS 0187 AND 0188 NOT HOSTED — ALL FOUR VOICE GATES DISABLED — NO PAID PROVIDER CALL/u);
  assert.doesNotMatch(banner, /UNDER REVIEW|\bFROZEN\b/u, 'neither a review banner nor frozen');
  assert.match(record, /\| H26 \| PENDING \|/u, 'H26 stays pending (carried by QAN-BL-VOICE-05)');
  assert.match(record, /## 11\. CP2 — the automatic voice reply and the Fast Voice Path \(S8B-04's closing change\)/u);
  assert.match(record, /### 11\.11 S8B-04's closure \(BG-08 \/ BG-09\)/u);
  assert.match(record, /\| D9 \| NOT AUTHORIZED/u);
  assert.match(read(FVP), /^\*\*Status:\*\* `APPROVED BY THE PRODUCT OWNER \(2026-11-02/mu);
  for (const rule of Array.from({ length: 10 }, (_, i) => `FVP-${i + 1}`)) assert.match(read(FVP), new RegExp(`^\\| ${rule} \\|`, 'mu'), `${rule} is stated`);
  for (const check of ['V-1', 'V-2', 'V-7']) assert.match(record, new RegExp(`^\\| ${check} \\|`, 'mu'), `${check} is recorded`);
  assert.match(record, /## Approvals needed before CP2/u);
  assert.match(read(AMENDMENT), /^\*\*Status:\*\* `APPROVED BY THE PRODUCT OWNER \(2026-11-01/mu);
  assert.match(read(AMENDMENT), /90 days/u);
});

// RE-ANCHORED by RECOVERY-01 Task 8 (Dynamic Vocal Performance, 2026-12-07; a declared re-anchor): TM-01 (the delivery
// line, one of six expressions) and S-01 … S-06 (the six style sentences) are SUPERSEDED - they stay APPROVED history in the
// S8B-04 record, and are in no code path: the brain writes a free performance direction (TM-04) and the speech route
// composes ANDEEL's identity with it. The six sentences survive verbatim only in 0232's one conversion of stored rows,
// which verify-migration-0232 (C1) pins to these record rows. TM-02 and TM-03 are unchanged and verbatim.
test('TM-02 and TM-03 are verbatim in the code; TM-01 and S-01 … S-06 are history, in no code path (RECOVERY-01 Task 8)', () => {
  const rows = approvedRows();
  const policy = read(POLICY);
  assert.equal(constant(policy, 'VOICE_SPOKEN_REPLY_GUIDANCE_TM_02'), rows.get('TM-02').a);
  assert.equal(constant(policy, 'VOICE_PRONUNCIATION_HINT_GUIDANCE_TM_03'), rows.get('TM-03').a);
  assert.doesNotMatch(codeOnly(policy), /VOICE_DELIVERY_LINE_GUIDANCE_TM_01/u, 'TM-01 is retired');
  assert.equal(policy.includes(rows.get('TM-01').a), false, 'TM-01\'s text is in no code');
  assert.throws(() => read('apps/api/src/speech-rendering/speech-styles.ts'), /ENOENT/u, 'the six-expression module is gone');
  for (const path of files('apps/api/src').filter((p) => !p.endsWith('.spec.ts'))) {
    const code = codeOnly(read(path));
    for (const id of ids('S', 6)) assert.equal(code.includes(rows.get(id).b), false, `${path}: ${id} is in no code path`);
  }
  const conversion = read('database/migrations/0232_voice_recovery_01_task_08_dynamic_vocal_performance_v1.sql');
  for (const id of ids('S', 6)) assert.ok(conversion.includes(`WHEN '${rows.get(id).a}' THEN '${rows.get(id).b}'`), `0232 converts ${id} verbatim`);
});

test('K-01 … K-15 (V2): the code equals the record, 0187 installs exactly it under the guarded digests; V2 and V1 stay history', () => {
  const rows = approvedRows();
  const code = read(CONSENT);
  // RE-ANCHORED by CP2 (migration 0188): V2 is history under its own constant; V3 is current (the next test).
  assert.match(code, /export const VOICE_CONSENT_V2_VERSION = 'VOICE_RECORDING_V2';/u);
  assert.match(code, /export const VOICE_CONSENT_V1_VERSION = 'VOICE_RECORDING_V1';/u);
  // RE-ANCHORED by RECOVERY-01 Task 11 (0234): V3's constants now follow V2's block (V4 is the current version).
  const inCode = kRows(between(code, 'export const VOICE_CONSENT_V2_ROWS', 'export const VOICE_CONSENT_V3_VERSION'));
  assert.deepEqual(inCode.map((r) => r.id), ids('K', 15));
  for (const r of inCode) assert.deepEqual([r.ar, r.en], [rows.get(r.id).a, rows.get(r.id).b], `${r.id} is verbatim`);
  assert.match(code, /export function consentText[\s\S]*VOICE_CONSENT_ROWS\.map/u, 'the served text is the current version');
  const migration = read(M0187);
  const ar = /\$consent_ar\$([\s\S]*?)\$consent_ar\$/u.exec(migration)[1];
  const en = /\$consent_en\$([\s\S]*?)\$consent_en\$/u.exec(migration)[1];
  assert.equal(ar, inCode.map((r) => r.ar).join('\n'), 'the Arabic text 0187 installs is K-01 … K-15, one row per line');
  assert.equal(en, inCode.map((r) => r.en).join('\n'), 'the English text 0187 installs is K-01 … K-15, one row per line');
  assert.ok(migration.includes(`t.text_ar_sha256 = '${sha256(ar)}'`), 'the deploy guard requires this Arabic digest');
  assert.ok(migration.includes(`t.text_en_sha256 = '${sha256(en)}'`), 'the deploy guard requires this English digest');
  const anchor = read('database/andeel-voice-0187-anchor.mjs');
  assert.ok(anchor.includes(sha256(ar)) && anchor.includes(sha256(en)), 'the verifiers\' anchor pins the same digests');
  // V1 is never edited: 0186's text is still there, word for word, under its own digests.
  assert.match(read('database/migrations/0186_s8b_03_personal_voice_notes_v1.sql'), /'VOICE_RECORDING_V1'/u);
});

test('V3 (CP2): VOICE_RECORDING_V3 is V2 with K-07, K-08 and K-13 replaced, verbatim; 0188 installs exactly it under the guarded digests; the phone carries the same rows', () => {
  const v2Rows = approvedRows();
  const cp2 = approvedRowsCp2();
  const code = read(CONSENT);
  // RE-ANCHORED by RECOVERY-01 Task 11 (2026-12-12, migration 0234): V3 is history under its own constants; the current
  // text is V4 (the V4 test below), and the phone carries V4.
  assert.match(code, /export const VOICE_CONSENT_V3_VERSION = 'VOICE_RECORDING_V3';/u);
  const changed = kRows(between(code, 'export const VOICE_CONSENT_V3_CHANGED_ROWS', 'const V3_CHANGES'));
  assert.deepEqual(changed.map((r) => r.id), ['K-07', 'K-08', 'K-13'], 'exactly three rows change');
  for (const r of changed) assert.deepEqual([r.ar, r.en], [cp2.get(`V3 ${r.id}`).a, cp2.get(`V3 ${r.id}`).b], `V3 ${r.id} is verbatim`);
  assert.match(code, /export const VOICE_CONSENT_V3_ROWS: ReadonlyArray<VoiceConsentRow> = VOICE_CONSENT_V2_ROWS\.map\(\(row\) => V3_CHANGES\.get\(row\.id\) \?\? row\);/u);
  const byId = new Map(changed.map((r) => [r.id, r]));
  const v3 = ids('K', 15).map((id) => byId.get(id) ?? { id, ar: v2Rows.get(id).a, en: v2Rows.get(id).b });
  const ar = v3.map((r) => r.ar).join('\n');
  const en = v3.map((r) => r.en).join('\n');
  const migration = read(M0188);
  assert.equal(/\$consent_ar\$([\s\S]*?)\$consent_ar\$/u.exec(migration)[1], ar, 'the Arabic text 0188 installs is V3, one row per line');
  assert.equal(/\$consent_en\$([\s\S]*?)\$consent_en\$/u.exec(migration)[1], en, 'the English text 0188 installs is V3, one row per line');
  assert.match(migration, /install_consent_text_v1\(\n  'VOICE_RECORDING_V3',/u);
  for (const digest of [sha256(ar), sha256(en)]) {
    assert.ok(migration.includes(`t.text_ar_sha256 = '${digest}'`) || migration.includes(`t.text_en_sha256 = '${digest}'`), 'the deploy guard requires the V3 digest');
    assert.ok(read('database/andeel-voice-0188-anchor.mjs').includes(digest), 'the verifiers\' anchor pins the same digest');
  }
  // V2 and V1 stay as they are: 0188's guard requires their unchanged digests; 0187 still installs V2 word for word.
  const v2ar = ids('K', 15).map((id) => v2Rows.get(id).a).join('\n');
  assert.ok(migration.includes(`t.text_ar_sha256 = '${sha256(v2ar)}'`), 'V2 unchanged under 0188');
  assert.ok(migration.includes("t.version = 'VOICE_RECORDING_V1' AND NOT t.is_current"), 'V1 historical under 0188');
  assert.equal(/\$consent_ar\$([\s\S]*?)\$consent_ar\$/u.exec(read(M0187))[1], v2ar, '0187 is not edited');
});

// RECOVERY-01 Task 11 (2026-12-12, migration 0234, permanent voice messages): VOICE_RECORDING_V4 is V3 with exactly K-03
// and K-08 replaced (a voice message and the audio of its reply are kept until deleted; a call keeps 30 days). The rows are
// the Product Owner's approved wording (2026-12-12; K-08's retention sentence follows it): the API, 0234 and the phone
// carry the same text, under one digest.
test('V4 (RECOVERY-01 Task 11): VOICE_RECORDING_V4 is V3 with K-03 and K-08 replaced; 0234 installs exactly it under the guarded digests; the phone carries the same rows', () => {
  const code = read(CONSENT);
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (migration 0261, 2026-12-15, the PO's Final Decisions & G2 Closure Directions §1; a declared re-anchor): V4 is history under its own constants (VOICE_CONSENT_V4_VERSION / _ROWS), unchanged; the current text is V5
  // (the V5 test below), and the phone carries V5.
  assert.match(code, /export const VOICE_CONSENT_V4_VERSION = 'VOICE_RECORDING_V4';/u);
  const changed = kRows(between(code, 'export const VOICE_CONSENT_V4_CHANGED_ROWS', 'const V4_CHANGES'));
  assert.deepEqual(changed.map((r) => r.id), ['K-03', 'K-08'], 'exactly two rows change');
  assert.match(code, /export const VOICE_CONSENT_V4_ROWS: ReadonlyArray<VoiceConsentRow> = VOICE_CONSENT_V3_ROWS\.map\(\(row\) => V4_CHANGES\.get\(row\.id\) \?\? row\);/u);
  const v2Rows = approvedRows();
  const cp2 = approvedRowsCp2();
  const v3ById = new Map(kRows(between(code, 'export const VOICE_CONSENT_V3_CHANGED_ROWS', 'const V3_CHANGES')).map((r) => [r.id, r]));
  const byId = new Map(changed.map((r) => [r.id, r]));
  const v3 = ids('K', 15).map((id) => v3ById.get(id) ?? { id, ar: v2Rows.get(id).a, en: v2Rows.get(id).b });
  for (const r of v3ById.values()) assert.deepEqual([r.ar, r.en], [cp2.get(`V3 ${r.id}`).a, cp2.get(`V3 ${r.id}`).b], `V3 ${r.id} is still verbatim`);
  const v4 = v3.map((r) => byId.get(r.id) ?? r);
  assert.doesNotMatch(byId.get('K-03').ar, /30 يومًا من وصولها/u, 'a voice message has no 30 days any more');
  // K-03 is the Product Owner's approved wording of 2026-12-12 (Task 11 final directive §4), verbatim.
  assert.equal(byId.get('K-03').ar, 'تُحفظ رسائلك الصوتية وردود قنديل الصوتية ضمن سجل المحادثة، وتظل متاحة للاستماع إليها ما دامت الرسائل موجودة. تُحفظ تسجيلات المكالمات الصوتية لمدة 30 يومًا من تاريخ بدء المكالمة، ثم تُحذف تلقائيًا. يمكنك حذف رسائلك وبياناتك وفق خيارات الحذف والخصوصية المتاحة في التطبيق.', 'K-03 is the approved text; a call keeps its 30 days');
  const ar = v4.map((r) => r.ar).join('\n');
  const en = v4.map((r) => r.en).join('\n');
  const migration = read(M0234);
  assert.equal(/\$consent_ar\$([\s\S]*?)\$consent_ar\$/u.exec(migration)[1], ar, 'the Arabic text 0234 installs is V4, one row per line');
  assert.equal(/\$consent_en\$([\s\S]*?)\$consent_en\$/u.exec(migration)[1], en, 'the English text 0234 installs is V4, one row per line');
  assert.match(migration, /install_consent_text_v1\(\n  'VOICE_RECORDING_V4',/u);
  for (const digest of [sha256(ar), sha256(en)]) {
    assert.ok(migration.includes(`t.text_ar_sha256 = '${digest}'`) || migration.includes(`t.text_en_sha256 = '${digest}'`), 'the deploy guard requires the V4 digest');
    assert.ok(read('database/andeel-voice-0188-anchor.mjs').includes(digest), 'the verifiers\' anchor pins the same digest');
  }
  const v3ar = v3.map((r) => r.ar).join('\n');
  assert.ok(migration.includes(`t.text_ar_sha256 = '${sha256(v3ar)}'`), 'V3 unchanged under 0234');
  assert.equal(/\$consent_ar\$([\s\S]*?)\$consent_ar\$/u.exec(read(M0188))[1], v3ar, '0188 is not edited');
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (migration 0261, 2026-12-15, the PO's Final Decisions & G2 Closure Directions §1; a declared re-anchor): the phone carries V5, which is V4 with K-16 after K-07 (asserted in the V5 test below).
  const mobile = read(MOBILE_COPY);
  // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; a declared re-anchor): the current
  // version is VOICE_RECORDING_V6, V5 with the brand rule alone applied (V5 stays the API's VOICE_CONSENT_V5_* history).
  assert.deepEqual(kRows(between(mobile, 'export const VOICE_CONSENT_COPY_ROWS', '];')).filter((r) => r.id !== 'K-16'), rebrandApproved(v4), 'the phone\'s K-01 … K-15 are V4\'s under the brand rule alone');
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['verify:recovery-01:permanent-voice-messages'], 'node --env-file-if-exists=.env database/verify-migration-0234.mjs');
  assert.match(read('.github/workflows/api-ci.yml'), /run: npm run verify:recovery-01:permanent-voice-messages/u);
});

// INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (2026-12-15, migration 0261; the PO's Final Decisions & G2 Closure Directions §1,
// DEC-22 row 31): VOICE_RECORDING_V5 is V4 word for word with ONE new row, K-16 - the APPROVED Arabic «أثناء المكالمات، يُرسل
// صوتك إلى Speechmatics لتحويله إلى نص.» and its English (APPROVED verbatim, 2026-12-15) - right after K-07, the decisions still last. The API, 0261
// and the phone carry the same text, under one digest; V4 stays history, unchanged.
const M0261 = 'database/migrations/0261_intel_semantic_review_01_voice_consent_v5_v1.sql';
test('V5 (ISR-01 G2 Closure): VOICE_RECORDING_V5 is V4 with K-16 after K-07; 0261 installs exactly it under the guarded digests; V4 history; the phone carries the same rows', () => {
  const code = read(CONSENT);
  // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; a declared re-anchor): the current
  // version is VOICE_RECORDING_V6, V5 with the brand rule alone applied (V5 stays the API's VOICE_CONSENT_V5_* history).
  assert.match(code, /export const VOICE_CONSENT_V5_VERSION = 'VOICE_RECORDING_V5';/u);
  assert.ok(code.includes("  id: 'K-16',\n  ar: 'أثناء المكالمات، يُرسل صوتك إلى Speechmatics لتحويله إلى نص.', // APPROVED (Arabic)"), 'K-16 Arabic is the approved sentence, verbatim');
  assert.ok(code.includes("  en: 'During calls, your voice is sent to Speechmatics to be converted to text.', // APPROVED (English) — DEC-22 row 31, 2026-12-15"), 'K-16 English is marked APPROVED (the PO, 2026-12-15)');
  assert.match(code, /export const VOICE_CONSENT_V5_ADDED_AFTER = 'K-07';/u);
  assert.match(code, /export const VOICE_CONSENT_V5_ROWS: ReadonlyArray<VoiceConsentRow> = VOICE_CONSENT_V4_ROWS\.flatMap\(\(row\) => \(row\.id === VOICE_CONSENT_V5_ADDED_AFTER \? \[row, VOICE_CONSENT_V5_ADDED_ROW\] : \[row\]\)\);/u);
  const v2Rows = approvedRows();
  const v3ById = new Map(kRows(between(code, 'export const VOICE_CONSENT_V3_CHANGED_ROWS', 'const V3_CHANGES')).map((r) => [r.id, r]));
  const v4ById = new Map(kRows(between(code, 'export const VOICE_CONSENT_V4_CHANGED_ROWS', 'const V4_CHANGES')).map((r) => [r.id, r]));
  const v4 = ids('K', 15).map((id) => v4ById.get(id) ?? v3ById.get(id) ?? { id, ar: v2Rows.get(id).a, en: v2Rows.get(id).b });
  const k16 = { id: 'K-16', ar: 'أثناء المكالمات، يُرسل صوتك إلى Speechmatics لتحويله إلى نص.', en: 'During calls, your voice is sent to Speechmatics to be converted to text.' };
  const v5 = [...v4.slice(0, 7), k16, ...v4.slice(7)];
  const ar = v5.map((r) => r.ar).join('\n');
  const en = v5.map((r) => r.en).join('\n');
  const migration = read(M0261);
  assert.equal(/\$consent_ar\$([\s\S]*?)\$consent_ar\$/u.exec(migration)[1], ar, 'the Arabic text 0261 installs is V5, one row per line');
  assert.equal(/\$consent_en\$([\s\S]*?)\$consent_en\$/u.exec(migration)[1], en, 'the English text 0261 installs is V5, one row per line');
  assert.match(migration, /install_consent_text_v1\(\n  'VOICE_RECORDING_V5',/u);
  for (const digest of [sha256(ar), sha256(en)]) {
    assert.ok(migration.includes(`t.text_ar_sha256 = '${digest}'`) || migration.includes(`t.text_en_sha256 = '${digest}'`), 'the deploy guard requires the V5 digest');
    assert.ok(read('database/andeel-voice-0188-anchor.mjs').includes(digest), 'the verifiers\' anchor pins the same digest');
  }
  const v4ar = v4.map((r) => r.ar).join('\n');
  assert.ok(migration.includes(`t.text_ar_sha256 = '${sha256(v4ar)}'`), 'V4 unchanged under 0261');
  assert.equal(/\$consent_ar\$([\s\S]*?)\$consent_ar\$/u.exec(read(M0234))[1], v4ar, '0234 is not edited');
  const mobile = read(MOBILE_COPY);
  // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; a declared re-anchor): the current
  // version is VOICE_RECORDING_V6, V5 with the brand rule alone applied (V5 stays the API's VOICE_CONSENT_V5_* history).
  assert.match(mobile, /export const VOICE_CONSENT_VERSION = 'VOICE_RECORDING_V6';/u);
  assert.deepEqual(kRows(between(mobile, 'export const VOICE_CONSENT_COPY_ROWS', '];')), rebrandApproved(v5), 'the phone\'s sixteen rows are V5\'s under the brand rule alone');
  // 0280 installs exactly that text as VOICE_RECORDING_V6, under the digests the verifiers' anchor pins; the API derives it.
  const v6 = rebrandApproved(v5);
  const m0280 = read('database/migrations/0280_andeel_identity_brand_consent_versions_v1.sql');
  assert.match(m0280, /install_consent_text_v1\(\n  'VOICE_RECORDING_V6',/u);
  assert.equal(/\$consent_ar\$([\s\S]*?)\$consent_ar\$/u.exec(m0280)[1], v6.map((r) => r.ar).join('\n'), 'the Arabic text 0280 installs is V6');
  assert.equal(/\$consent_en\$([\s\S]*?)\$consent_en\$/u.exec(m0280)[1], v6.map((r) => r.en).join('\n'), 'the English text 0280 installs is V6');
  for (const digest of [sha256(v6.map((r) => r.ar).join('\n')), sha256(v6.map((r) => r.en).join('\n'))]) {
    assert.ok(read('database/andeel-voice-0188-anchor.mjs').includes(digest), 'the verifiers\' anchor pins the V6 digest');
  }
  assert.match(code, /export const VOICE_CONSENT_VERSION = 'VOICE_RECORDING_V6';/u);
  assert.match(code, /export const VOICE_CONSENT_ROWS: ReadonlyArray<VoiceConsentRow> = VOICE_CONSENT_V5_ROWS\.map\(/u, 'the API derives V6 from V5');
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['verify:intel-semantic-review-01:voice-consent-v5'], 'node --env-file-if-exists=.env database/verify-migration-0261.mjs');
  assert.match(read('.github/workflows/api-ci.yml'), /run: npm run verify:intel-semantic-review-01:voice-consent-v5/u);
});

test('T2-01 … T2-07 and R-01 (CP2) are verbatim on the phone; R-01 is in no consent text', () => {
  const cp2 = approvedRowsCp2();
  const mobile = read(MOBILE_COPY);
  const unquote = (s) => s.slice(1, -1).replace(/\\(.)/gu, '$1');
  const inCode = new Map([...mobile.matchAll(/\{?\s*id: '((?:T2-\d{2})|R-01)',\s*ar: ('(?:[^'\\]|\\.)*'),\s*en: ('(?:[^'\\]|\\.)*'),?\s*\}?/gu)]
    .map((m) => [m[1], { ar: unquote(m[2]), en: unquote(m[3]) }]));
  assert.deepEqual([...inCode.keys()].sort(), [...ids('T2', 7), 'R-01'].sort());
  for (const [id, row] of inCode) assert.deepEqual([row.ar, row.en], rebrandApproved([cp2.get(id).a, cp2.get(id).b]), `${id} is verbatim`); // ANDEEL brand migration (2026-12-19): the record keeps the historical wording
  assert.doesNotMatch(mobile, /T2-0\d[^\n]*PROPOSED|PROPOSED, Arabic and English, for the CP2 Copy Gate/u, 'no CP2 row is described as PROPOSED');
  assert.ok(!read(M0188).includes(cp2.get('R-01').a) && !read(CONSENT).includes(cp2.get('R-01').a), 'R-01 is outside every consent text');
});

test('0188 is forward-only, one transaction, opens no voice gate, grants no client role, and its verifier runs in CI', () => {
  const migration = read(M0188);
  assert.equal((migration.match(/^BEGIN;$/gmu) ?? []).length, 1);
  assert.equal((migration.match(/^COMMIT;$/gmu) ?? []).length, 1);
  assert.doesNotMatch(migration, /DRAFT|PLACEHOLDER|PROPOSED/u, 'no draft word is left in the migration');
  const code = codeOnly(migration);
  assert.doesNotMatch(code, /set_voice_launch_capability_v1|(?:INSERT INTO|UPDATE)\s+voice_private\.voice_launch_capability_(?:states|events)/u, 'no gate is set');
  assert.match(code, /every voice capability scope must remain DISABLED/u, 'the deploy guard refuses an open gate');
  assert.doesNotMatch(code, /GRANT [^;]*TO (?:anon|authenticated|PUBLIC)\b/u, 'no client role is granted anything');
  assert.match(code, /VOICE_RECORDING_V3 must be the current approved text and V2 and V1 historical and unchanged/u);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['verify:fast-voice-path:integration'], 'node --env-file-if-exists=.env database/verify-migration-0188.mjs');
  assert.match(read('.github/workflows/api-ci.yml'), /run: npm run verify:fast-voice-path:integration/u);
});

test('F-01 is verbatim in the code; CP1 ships its structure only, with no audio file', () => {
  const rows = approvedRows();
  const line = read('apps/api/src/voice/failure-line/spoken-failure-line.ts');
  const ar = /ar: '((?:[^'\\]|\\')*)'/u.exec(line)[1];
  const en = /en: "([^"]*)"/u.exec(line)[1];
  assert.deepEqual([ar, en], [rows.get('F-01').a, rows.get('F-01').b]);
  const manifest = JSON.parse(read('apps/api/fixtures/voice-tts/manifest.json'));
  assert.deepEqual([manifest.line, manifest.state, manifest.files], ['F-01', 'NOT_INSTALLED', { ar: null, en: null }]);
  assert.deepEqual(files('apps/api/fixtures/voice-tts'), ['apps/api/fixtures/voice-tts/manifest.json'], 'no audio file ships in CP1');
});

test('0187 is forward-only, one transaction, opens no voice gate, and its verifier and Listen proof run in CI', () => {
  const migration = read(M0187);
  assert.equal((migration.match(/^BEGIN;$/gmu) ?? []).length, 1);
  assert.equal((migration.match(/^COMMIT;$/gmu) ?? []).length, 1);
  const code = codeOnly(migration);
  assert.doesNotMatch(code, /set_voice_launch_capability_v1|(?:INSERT INTO|UPDATE)\s+voice_private\.voice_launch_capability_(?:states|events)/u, 'no gate is set');
  assert.match(code, /every voice capability scope must remain DISABLED/u, 'the deploy guard refuses an open gate');
  assert.doesNotMatch(code, /GRANT [^;]*TO (?:anon|authenticated|PUBLIC)\b/u, 'no client role is granted anything');
  assert.match(code, /INSERT INTO account_erasure_private\.coverage_registry/u, 'the new relations are in the erasure coverage');
  const scripts = JSON.parse(read('package.json')).scripts;
  assert.equal(scripts['verify:andeel-voice:integration'], 'node --env-file-if-exists=.env database/verify-migration-0187.mjs');
  assert.equal(scripts['prove:andeel-voice-listen:integration'], 'node --env-file-if-exists=.env database/prove-0187-listen-fake-vertex.mjs');
  assert.equal(scripts['test:s8b-04-andeel-voice-contract'], 'node --test tests/s8b-04-andeel-voice-contract.test.mjs');
  const ci = read('.github/workflows/api-ci.yml');
  const at = (needle) => { const i = ci.indexOf(needle); assert.ok(i >= 0, `CI runs ${needle}`); return i; };
  assert.ok(at('npm run verify:personal-voice-notes:integration') < at('npm run verify:andeel-voice:integration'), '0187 is verified after 0186');
  assert.ok(at('npm run verify:andeel-voice:integration') < at('run: npm run prove:andeel-voice-listen:integration'));
  assert.match(ci, /POSTGREST_VERSION="\$version" npm run --silent prove:andeel-voice-listen:integration/u, 'the Listen proof runs through every PostgREST version');
  assert.match(ci, /run: npm run test:s8b-04-andeel-voice-contract/u);
  assert.equal(read('apps/api/src/voice-media/reply-speech.repository.ts').includes('server_set'), false);
});

test('the ONE speech route: Google Cloud through ADC, gemini-3.8-flash-tts, en-us-cruz, a closed request body, no key, no fallback', () => {
  const config = read('apps/api/src/voice/vertex-speech/vertex-speech.config.ts');
  assert.match(config, /VERTEX_SPEECH_MODEL = 'gemini-3\.8-flash-tts'/u);
  // RE-ANCHORED by RECOVERY-01 Task 8 (2026-12-07; a declared re-anchor): the one voice is en-us-cruz (was Achird).
  assert.match(config, /VERTEX_SPEECH_VOICE = 'en-us-cruz'/u);
  assert.match(config, /VERTEX_SPEECH_LOCATION = 'global'/u);
  assert.match(config, /VERTEX_SPEECH_BASE_URL = 'https:\/\/aiplatform\.googleapis\.com'/u);
  assert.match(config, /ANDEEL_VERTEX_TTS_PROJECT/u);
  const api = files('apps/api/src').filter((p) => !p.endsWith('.spec.ts'));
  for (const path of api) {
    const text = read(path);
    assert.doesNotMatch(text, /generativelanguage\.googleapis|@google\/genai|GEMINI_API_KEY|GOOGLE_API_KEY|AI_STUDIO/u, `${path}: no AI Studio, no Gemini SDK, no API key`);
  }
  for (const path of files('apps/api/src/voice/vertex-speech').filter((p) => !p.endsWith('.spec.ts'))) {
    assert.doesNotMatch(read(path), /[?&]key=|x-goog-api-key|apiKey/u, `${path} sends no API key`);
  }
  assert.match(read('apps/api/src/voice/vertex-speech/vertex-speech.auth.ts'), /new GoogleAuth\(\{ scopes: \[VERTEX_SPEECH_SCOPE\] \}\)/u, 'ADC only');
  const request = codeOnly(read('apps/api/src/voice/vertex-speech/vertex-speech.request.ts'));
  assert.doesNotMatch(request, /systemInstruction|tools|toolConfig|safetySettings|cachedContent|labels|\bstore\b|temperature|topP|topK|seed|multiSpeaker|languageCode/u, 'nothing beyond the closed body');
  assert.match(request, /responseModalities: \['AUDIO'\]/u);
  assert.match(read('apps/api/src/voice/vertex-speech/vertex-speech.adapter.ts'), /redirect: 'error'/u);
  const module = codeOnly(read('apps/api/src/voice/voice.module.ts'));
  // RE-ANCHORED by S8B-05 CP2 (contract §5, L1): the live call's synthesis is the SAME route (model, Achird, limits and
  // admission spread from it) with its own adapter instance over the call's keep-alive transport. Still one provider, one
  // request body, no fallback.
  // RE-ANCHORED by RECOVERY-01 Task 10 (QRE-02, silent replies): the call route's ADC token source is the ONE shared
  // liveCallSpeechTokens() (an AdcAccessTokenSource, warmed when a call starts) in place of one built per route. Still
  // ADC, still no key, still one provider and no fallback.
  assert.equal((module.match(/new VertexSpeechAdapter\(/gu) ?? []).length, 2, 'the Listen route and its live call transport, no fallback');
  assert.match(module, /provide: LIVE_CALL_SYNTHESIS_ROUTE,[\s\S]*?return \{ \.\.\.listen, adapter: new VertexSpeechAdapter\(\{ \.\.\.config, projectId: config\.projectId \}, liveCallSpeechTokens\(\), undefined, liveCallFetch\(\)\) \};[\s\S]*?inject: \[LISTEN_SYNTHESIS_ROUTE\]/u, 'the call route is the Listen route over the call transport');
  assert.doesNotMatch(module, /Fake[A-Z]\w*/u, 'no fake is composed');
  for (const path of [...files('apps/mobile/src'), 'apps/mobile/app.json', 'apps/mobile/app.config.js', 'apps/mobile/package.json']) {
    assert.doesNotMatch(read(path), /aiplatform\.googleapis|ANDEEL_VERTEX_TTS|google-auth-library/u, `${path} reaches no provider`);
  }
  assert.match(read('.env.example'), /^ANDEEL_VERTEX_TTS_PROJECT=$/mu);
});

test('Listen: the paid command is a POST; the GET reads the store only; one admission per segment; no mobile Listen surface yet', () => {
  const controller = codeOnly(read('apps/api/src/voice/listen/reply-listen.controller.ts'));
  assert.equal((controller.match(/@Get\(/gu) ?? []).length, 1);
  const getHandler = /@Get\('replies\/:turnId\/listen\/:listenId\/segments\/:index\/audio'\)[\s\S]*?\n  \}\n/u.exec(controller)[0];
  assert.match(getHandler, /this\.listen\.audio\(/u);
  assert.doesNotMatch(getHandler, /synthesize|start\(|admit/u, 'the GET starts nothing');
  assert.match(controller, /@Post\('replies\/:turnId\/listen\/:listenId\/segments\/:index\/synthesis'\)/u);
  assert.equal((controller.match(/@Header\('Cache-Control', PRIVATE_NO_STORE\)/gu) ?? []).length, 4, 'every Listen answer is no-store, private');
  const service = codeOnly(read('apps/api/src/voice/listen/reply-listen.service.ts'));
  const audio = /async audio\([\s\S]*?\n  \}\n/u.exec(service)[0];
  assert.match(audio, /this\.repository\.readAudio\(/u);
  assert.doesNotMatch(audio, /route|adapter|admission|admitSynthesis|retrySynthesis|startListen|synthesize/u, 'reading audio never reaches the provider');
  assert.match(service, /this\.repository\.admitSynthesis\(/u, 'paid work is admitted by the database first');
  for (const path of files('apps/mobile/src')) {
    assert.doesNotMatch(read(path), /\/voice\/replies|\/listen\b|segments\/[^'"]*\/synthesis/u, `${path}: no mobile Listen surface in CP1`);
  }
});

// RE-ANCHORED by RECOVERY-01 Task 8 (2026-12-07; a declared re-anchor): TM-04 (the performance direction) replaced TM-01 on a
// VOICE_NOTE turn, and a spoken call reply now takes TM-02 then TM-04 (withSpokenCallReply), so calls are no longer CALM.
test('TM-04 on VOICE_NOTE turns and spoken call replies, TM-03 only with the hint policy on (CP1 OFF), TM-02 only on the live call reply, lexicon disabled', () => {
  const api = files('apps/api/src').filter((p) => !p.endsWith('.spec.ts'));
  const voiceNoteCallers = api.filter((p) => /modality: 'VOICE_NOTE'/u.test(codeOnly(read(p))));
  assert.deepEqual(voiceNoteCallers, ['apps/api/src/conversation/conversation.service.ts'], 'only the Voice Note runner passes VOICE_NOTE');
  const service = read('apps/api/src/conversation/conversation.service.ts');
  const runner = /async runCommittedTurn\([\s\S]*?\n  \}\n/u.exec(service)[0];
  // RE-ANCHORED by S8B-04 CP2: the runner may also hand over the automatic voice reply (D-S2 / D-S3), nothing else.
  // RE-ANCHORED by R3 WP5 (declared): and the phone's time zone, as a typed turn carries it.
  assert.match(runner, /\{ modality: 'VOICE_NOTE', liveReply: options\.liveReply, \.\.\.\(options\.timeZone === undefined \? \{\} : \{ timeZone: options\.timeZone \}\) \}/u);
  assert.equal((codeOnly(service).match(/modality: 'VOICE_NOTE'/gu) ?? []).length, 1);
  // RE-PINNED by ISR-01 Stage 5 (CA-S5-01): the ONE Personal instruction builder wires every speech text, by surface, with the
  // same grammar as before: a typed reply gets none; a voice note TM-04 (then TM-03 only when the hint policy is on); a
  // spoken call reply TM-02, TM-04, TM-06, then the spoken language in effect. Nothing else wires them.
  const INSTRUCTIONS = 'apps/api/src/conversation/personal-reply-instructions.ts';
  const BUILDER = 'apps/api/src/conversation/personal-reply-request.service.ts';
  for (const path of api.filter((p) => p !== POLICY && p !== INSTRUCTIONS)) {
    assert.doesNotMatch(codeOnly(read(path)), /withSpokenCallReply|withVoiceNoteChannel|VOICE_SPOKEN_REPLY_GUIDANCE_TM_02|VOICE_PERFORMANCE_DIRECTION_GUIDANCE_TM_04|VOICE_PRONUNCIATION_HINT_GUIDANCE_TM_03/u, `${path} does not wire a speech text`);
  }
  const instructions = codeOnly(read(INSTRUCTIONS));
  const direction = instructions.slice(instructions.indexOf('function speechDirection('), instructions.indexOf('\n}', instructions.indexOf('function speechDirection(')));
  assert.match(direction, /case 'TEXT': return \[\];/u, 'a typed reply carries no speech text');
  assert.match(direction, /case 'VOICE_NOTE': return input\.pronunciationHints\s+\? \[VOICE_PERFORMANCE_DIRECTION_GUIDANCE_TM_04, VOICE_PRONUNCIATION_HINT_GUIDANCE_TM_03\]\s+: \[VOICE_PERFORMANCE_DIRECTION_GUIDANCE_TM_04\];/u);
  assert.match(direction, /case 'CALL': return \[withSpokenLanguageInEffect\(\s+`\$\{VOICE_SPOKEN_REPLY_GUIDANCE_TM_02\}\\n\\n\$\{VOICE_PERFORMANCE_DIRECTION_GUIDANCE_TM_04\}\\n\\n\$\{VOICE_SELF_HEARING_GUIDANCE_TM_06\}`, input\.languageInEffect \?\? null\)\];/u,
    'a spoken call reply is TM-02, TM-04, TM-06, then the spoken language in effect');
  assert.equal((instructions.match(/speechDirection\(input\)/gu) ?? []).length, 1);
  assert.match(codeOnly(read(BUILDER)), /pronunciationHints: SPEECH_HINT_POLICY !== 'OFF',/u, 'TM-03 only with the hint policy on');
  // S8B-05 CP4 (D-05-07): a turn typed during the call is answered in text, with no speech text.
  const callReply = codeOnly(read('apps/api/src/conversation/live-call-reply.service.ts'));
  assert.match(callReply, /surface: request\.channel === 'TEXT' \? 'TEXT' : 'CALL',/u);
  assert.equal((callReply.match(/surface: /gu) ?? []).length, 1);
  const orchestrator = codeOnly(read('apps/api/src/conversation/conversation-orchestrator.service.ts'));
  assert.match(orchestrator, /const voiceNote = options\.modality === 'VOICE_NOTE';/u);
  assert.match(orchestrator, /surface: voiceNote \? 'VOICE_NOTE' : 'TEXT',/u);
  assert.match(read('apps/api/src/speech-rendering/speech-hints.ts'), /export const SPEECH_HINT_POLICY: SpeechHintPolicy = 'OFF';/u);
  const lexicon = codeOnly(read('apps/api/src/speech-rendering/pronunciation-lexicon.ts'));
  assert.equal((lexicon.match(/enabled: false/gu) ?? []).length, 4, 'the four candidates are built');
  assert.doesNotMatch(lexicon, /enabled: true/u, 'none is enabled before P-1');
});

test('nothing in ANDEEL\'s voice code logs, and no audio, text or token reaches telemetry', () => {
  const voice = [
    ...files('apps/api/src/speech-rendering'), ...files('apps/api/src/voice/vertex-speech'), ...files('apps/api/src/voice/listen'),
    ...files('apps/api/src/voice/failure-line'), 'apps/api/src/voice/speech-admission.guard.ts',
    'apps/api/src/voice-media/reply-speech.repository.ts', 'apps/api/src/voice-media/reply-speech-sweep.worker.ts',
  ].filter((p) => p.endsWith('.ts') && !p.endsWith('.spec.ts'));
  for (const path of voice) {
    assert.doesNotMatch(codeOnly(read(path)), /\bLogger\b|console\.|captureException|Sentry/u, `${path} logs nothing`);
  }
  assert.doesNotMatch(codeOnly(read('apps/api/src/voice/vertex-speech/vertex-speech.auth.ts')), /\btoken\b[^;]*\b(?:signal|record|emit)\(/u);
});

// S8B-04 CP2 (D4, the Product Owner's gate, 2026-11-02) — the consent words cross three layers unchanged: the states
// voice_private.consent_state_v1 returns (0183) are what the API passes through, and the phone reads exactly those four
// words (no word of its own). S8B-03 shipped a phone that read only NONE / GRANTED / WITHDRAWN, which no real server
// sends: Voice Notes were never offered. The validation fakes answer in the server's words too.
test('CP2 D4: the consent states of the database, the API and the phone are one vocabulary', () => {
  const m0183 = read('database/migrations/0183_s8b_02_voice_foundation_v1.sql');
  const fn = m0183.slice(m0183.indexOf('CREATE FUNCTION voice_private.consent_state_v1'), m0183.indexOf('CREATE FUNCTION public.server_voice_consent_state_v1'));
  const dbStates = [...new Set([...fn.matchAll(/'([A-Z_]+)'/gu)].map((m) => m[1]).filter((w) => w !== 'VOICE_RECORDING'))].sort();
  assert.deepEqual(dbStates, ['GRANTED_CURRENT', 'NOT_GRANTED', 'VERSION_NOT_CURRENT', 'WITHDRAWN']);
  const service = codeOnly(read('apps/api/src/voice-media/voice-notes.service.ts'));
  assert.match(service, /consentState: state\.consent_state,/u, 'GET /voice/consent passes the state through');
  assert.match(service, /consentState: row\.consent_state,/u, 'GET /voice/capability passes the state through');
  const api = codeOnly(read('apps/mobile/src/voice-note/voice-note-api.ts'));
  const map = api.slice(api.indexOf('SERVER_VOICE_CONSENT_STATES'), api.indexOf('});', api.indexOf('SERVER_VOICE_CONSENT_STATES')));
  const phoneWords = [...map.matchAll(/^\s+([A-Z_]+): '([A-Z]+)',$/gmu)].map((m) => [m[1], m[2]]);
  assert.deepEqual(phoneWords.map(([w]) => w).sort(), dbStates, 'the phone maps exactly the database states');
  assert.deepEqual(Object.fromEntries(phoneWords), { GRANTED_CURRENT: 'GRANTED', VERSION_NOT_CURRENT: 'OUTDATED', NOT_GRANTED: 'NONE', WITHDRAWN: 'WITHDRAWN' });
  assert.match(api, /const consentState = \(value: unknown\): VoiceConsentState \| null =>\s+\(typeof value === 'string' && Object\.prototype\.hasOwnProperty\.call\(SERVER_VOICE_CONSENT_STATES, value\)/u,
    'the decoder reads through the map only');
  assert.match(api, /consentCurrent: state === 'GRANTED' && answer\.body\.grantedVersion === answer\.body\.currentVersion && answer\.body\.currentVersion === VOICE_CONSENT_VERSION,/u,
    'only a current consent to the version this build carries permits anything');
  for (const fake of ['scripts/s8b-03/fake-voice-api.cjs', 'scripts/s8b-04/fake-auto-reply-server.cjs']) {
    const words = [...codeOnly(read(fake)).matchAll(/consentState: '([A-Z_]+)'/gu)].map((m) => m[1]);
    for (const word of words) assert.ok(dbStates.includes(word), `${fake} answers in the server's words (${word})`);
  }
  assert.match(read('scripts/s8b-03/fake-voice-api.cjs'), /'GRANTED_CURRENT' : 'VERSION_NOT_CURRENT'\)\s+: state\.consent === 'WITHDRAWN' \? 'WITHDRAWN' : 'NOT_GRANTED'\);/u);
});

// S8B-04 CP2 (device finding, 2026-11-02) — expo-audio's `remove()` on Android only forgets the player in its module
// (`players.remove(player.id)`); the native player keeps playing until garbage collection. A voice let go while speaking
// (leaving the conversation, the reply's announced end) went on unseen. The port stops and releases it, in this order.
// S8B-07 CP1-B RE-ANCHOR (2026-11-08, step 6, F-5, r7 `2f620428`): the player is muted first, so what is left in a paused
// player's buffer is never heard when it is released (43 ms on HONOR). The stop-and-release order is unchanged.
test('CP2: a released player is stopped and released, never left to garbage collection', () => {
  const port = codeOnly(read('apps/mobile/src/voice-note/voice-note-player-port.ts'));
  assert.match(port, /release: \(\) => \{\s+subscription\.remove\(\);\s+player\.volume = 0;\s+player\.pause\(\);\s+player\.remove\(\);\s+player\.release\(\);\s+\},/u);
  const moduleSource = read('node_modules/expo-audio/android/src/main/java/expo/modules/audio/AudioModule.kt');
  assert.match(moduleSource, /Function\("remove"\) \{ player: AudioPlayer ->\s+players\.remove\(player\.id\)\s+\}/u,
    'the reason stands: if expo-audio ever stops the player in remove(), revisit this port');
});
