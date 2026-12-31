import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { rebrandHistoricalCopy, rebrandApproved } from './brand-identity-migration.mjs';
import { lang01 } from './lang-01-amended-copy.mjs';

// W3-MEGA-S — Personal Controls & Settings Integration v1 (E2E-D-11 App Language, D-12 Accessibility parity, D-16 Export
// My Data, the Personal-world part of D-17 Delete Account, D-02 advanced). Static contract.
//
// The behaviour is proven where it runs:
//   database/verify-migration-0130.mjs                                        (real PostgreSQL, API CI)
//   apps/api/src/account/privacy-data.spec.ts                                 (the server boundary, the pass, the provider)
//   apps/mobile/src/settings/__tests__/privacy-data-controller.test.ts        (nothing is guessed)
//   apps/mobile/src/settings/__tests__/privacy-data-settings.test.tsx         (AR / EN Product surface, accessibility)
//   apps/mobile/src/integration/__tests__/w3-mega-s-privacy-data.test.tsx     (the production phase surface)
//   apps/mobile/src/conversation/__tests__/reduce-motion.test.tsx             (Reduce Motion followed mid-session)
// This gate guards what must be true BY CONSTRUCTION. Every predicate that carries a critical invariant is shown to
// reject a planted defect before it is trusted. No whole-file hash.

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/gu, '\n');
const readJson = (path) => JSON.parse(read(path));
/** Code only: a comment may name a forbidden thing in order to forbid it. */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/(^|[^:'"`])\/\/[^\n]*/gu, '$1');
const sql = (text) => text.replace(/--[^\n]*/gu, '');

/** `predicate(corpus)` must be true, and `predicate(corpus + defect)` must be false. */
function guards(name, corpus, predicate, defect) {
  assert.equal(predicate(corpus), true, `${name}: the real source must satisfy the invariant`);
  assert.equal(predicate(`${corpus}\n${defect}\n`), false, `${name}: the guard does not reject its own planted defect`);
}

/** The body of one SQL function, `AS $$ … $$`, by its exact header. */
function body(text, header) {
  const at = text.indexOf(header);
  assert.ok(at >= 0, `${header} is defined`);
  const open = text.indexOf('$$', at);
  const close = text.indexOf('$$;', open + 2);
  return text.slice(open + 2, close);
}

const MIGRATION = 'database/migrations/0130_personal_privacy_export_account_deletion_v1.sql';
const API = 'apps/api/src/account';
const SETTINGS = 'apps/mobile/src/settings';
const RECORD = 'docs/e2e/QANDEEL_W3_MEGA_S_PERSONAL_CONTROLS_SETTINGS_IMPLEMENTATION_RECORD_v1.md';
const migration = read(MIGRATION);
const migrationSql = sql(migration);
const migrations = readdirSync(new URL('database/migrations/', root)).filter((name) => name.endsWith('.sql')).sort();

const GUARDS = ['reject_him_runtime_mutation', 'reject_him_energy_immutable_mutation', 'guard_him_session_context_binding_mutation',
  'guard_information_gap_lifecycle_mutation', 'guard_formal_question_turn_binding_mutation', 'reject_committed_conversational_unit_mutation_v1',
  'reject_conversation_unit_commit_event_mutation_v1', 'reject_conversation_focus_semantic_mutation_v1', 'reject_conversation_thread_mutation_v1',
  'guard_conversation_world_thread_identity_clock_v1', 'reject_conversation_thread_lifecycle_mutation_v1', 'reject_conversation_live_focus_mutation_v1',
  'guard_historical_world_semantic_clock_v1', 'guard_thread_reading_binding_mutation_v1', 'reject_historical_projection_mutation_v1',
  'guard_historical_canonical_row_preservation_v1'];
const PREFIX = /IF TG_OP = 'DELETE' THEN\n\s+IF pg_catalog\.current_setting\('qandeel\.personal_erasure', true\) = pg_catalog\.txid_current\(\)::text THEN\n\s+IF personal_data_private\.personal_erasure_authorized_v1\(\) THEN RETURN OLD; END IF;\n\s+END IF;\n\s+END IF;/u;

// ---------------------------------------------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------------------------------------------

test('0130 is the next migration after 0129, and the only one of its number', () => {
  assert.equal(migrations[migrations.indexOf('0129_account_identity_completion_security_v1.sql') + 1], '0130_personal_privacy_export_account_deletion_v1.sql');
  assert.equal(migrations.filter((name) => name.startsWith('0130_')).length, 1);
  assert.doesNotMatch(migrationSql, /DROP |DISABLE TRIGGER|session_replication_role|ALTER TABLE public\./u, 'no guard is disabled or dropped, and no existing table is altered');
});

test('each of the sixteen guards is narrowed by the SAME prefix — DELETE only, transaction-bound, row-authorized — and keeps its refusal', () => {
  const narrowed = (text) => GUARDS.every((name) => {
    const header = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\(\\)`, 'u');
    const at = text.search(header);
    if (at < 0) return false;
    const definition = text.slice(at, text.indexOf('$$;', text.indexOf('$$', at) + 2));
    return PREFIX.test(definition) && /RAISE EXCEPTION/u.test(definition) && !/SECURITY DEFINER/u.test(definition);
  });
  assert.equal(narrowed(migrationSql), true, 'the real migration narrows all sixteen');
  assert.equal(narrowed(migrationSql.replace("IF TG_OP = 'DELETE' THEN\n    IF pg_catalog.current_setting", "IF TG_OP IN ('DELETE', 'UPDATE') THEN\n    IF pg_catalog.current_setting")), false,
    'a guard that also admitted an UPDATE is refused');
  assert.equal(narrowed(migrationSql.replace(/IF personal_data_private\.personal_erasure_authorized_v1\(\) THEN RETURN OLD; END IF;/u, 'RETURN OLD;')), false,
    'a guard that trusted the setting alone is refused');
  assert.equal((migrationSql.match(/CREATE OR REPLACE FUNCTION public\.(?:reject|guard)_/gu) ?? []).length, 16, 'exactly the sixteen');
});

test('only the governed erasure opens the boundary, in every migration', () => {
  const opens = (texts) => texts.filter((text) => /set_config\('qandeel\.personal_erasure'|INSERT INTO personal_data_private\.erasure_authorizations/u.test(text));
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migration 0237, the governed cognition erasure, contract §4.5, 2026-12-15; a
  // declared re-anchor): the ISR-01 erasure of a person's deleted conversation, topic, Reading or Memory (and of a withdrawn
  // consent's knowledge) passes through THIS governed boundary - it does not open a second one. It is the only other
  // migration that opens it, and it does so exactly once, inside cognition_private.erase_run_v1 alone: one authorization row
  // for its own transaction (keyed by the erasure run), the transaction-local setting, and both cleared before the run ends.
  const ISR01_ERASURE = '0237_intel_semantic_review_01_erasure_v1.sql';
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 targeted semantic correction (migration 0276, 2026-12-18; a declared
  // re-anchor): the measurement rows of a deleted conversation are erased THROUGH this same boundary. 0276 opens it in one
  // place only - its one-time DO $backfill$ block (rows left by deletions made before 0276): one authorization row for its
  // own transaction, the transaction-local setting, and both cleared in the same block. Its eraser opens nothing itself.
  const ISR01_MEASUREMENT_BACKFILL = '0276_intel_semantic_review_01_conversation_deletion_measurement_erasure_v1.sql';
  const all = migrations.filter((name) => name !== ISR01_ERASURE && name !== ISR01_MEASUREMENT_BACKFILL).map((name) => sql(read(`database/migrations/${name}`)));
  {
    const text = read(`database/migrations/${ISR01_MEASUREMENT_BACKFILL}`);
    const count = (text_, needle) => text_.split(needle).length - 1;
    const start = text.indexOf('DO $backfill$');
    const end = text.indexOf('$backfill$;', start);
    assert.ok(start >= 0 && end > start && count(text, 'DO $backfill$') === 1, '0276 has one backfill block');
    const block = text.slice(start, end + '$backfill$;'.length);
    assert.equal(opens([sql(text.replace(block, ''))]).length, 0, '0276 opens the boundary only inside its backfill block');
    assert.equal(count(block, 'INSERT INTO personal_data_private.erasure_authorizations'), 1, 'one authorization');
    assert.equal(count(block, 'DELETE FROM personal_data_private.erasure_authorizations a WHERE a.transaction_id = pg_catalog.txid_current();'), 1, 'cleared');
    assert.equal(count(block, "set_config('qandeel.personal_erasure', pg_catalog.txid_current()::text, true)"), 1, 'set for the transaction');
    assert.equal(count(block, "set_config('qandeel.personal_erasure', '', true)"), 1, 'then cleared');
    assert.ok(block.lastIndexOf("set_config('qandeel.personal_erasure', '', true)") > block.indexOf('erase_conversation_measurements_v1'), 'cleared after the erasure');
  }
  assert.equal(opens(all).length, 1, 'one migration besides the ISR-01 governed cognition erasure');
  const isrErasure = sql(read(`database/migrations/${ISR01_ERASURE}`));
  const eraseRun = body(isrErasure, 'CREATE FUNCTION cognition_private.erase_run_v1(p_run_id uuid, p_step_budget integer)');
  assert.equal(opens([isrErasure.replace(eraseRun, '')]).length, 0, `${ISR01_ERASURE} opens the boundary only inside erase_run_v1`);
  assert.equal((eraseRun.match(/INSERT INTO personal_data_private\.erasure_authorizations \(transaction_id, deletion_id\)\n\s+VALUES \(pg_catalog\.txid_current\(\), v_run\.id\);/gu) ?? []).length, 1,
    `${ISR01_ERASURE} authorizes exactly its own transaction, once`);
  assert.equal((eraseRun.match(/set_config\('qandeel\.personal_erasure', pg_catalog\.txid_current\(\)::text, true\)/gu) ?? []).length, 1, `${ISR01_ERASURE} sets the transaction-local boundary once`);
  assert.match(eraseRun, /DELETE FROM personal_data_private\.erasure_authorizations a WHERE a\.transaction_id = pg_catalog\.txid_current\(\);\n\s+PERFORM pg_catalog\.set_config\('qandeel\.personal_erasure', '', true\);/u,
    `${ISR01_ERASURE} clears its authorization and the setting before the run ends`);
  const erase = body(migrationSql, 'CREATE FUNCTION personal_data_private.erase_personal_account_v1(p_deletion_id uuid)');
  const elsewhere = migrationSql.replace(erase, '');
  guards('boundary-opened-by-the-erasure-alone', elsewhere, (text) => !/set_config\('qandeel\.personal_erasure', pg_catalog\.txid_current|INSERT INTO personal_data_private\.erasure_authorizations/u.test(text),
    "PERFORM pg_catalog.set_config('qandeel.personal_erasure', pg_catalog.txid_current()::text, true);");
  // The erasure takes a deletion request, never an account; it is SCHEDULED past its grace period only.
  assert.match(erase, /ELSIF v_request\.final_at > clock_timestamp\(\) THEN\n\s+RETURN 'NOT_DUE';/u);
  assert.match(erase, /ELSIF v_request\.status = 'CANCELLED' THEN\n\s+RETURN 'CANCELLED';/u);
});

test('HARD STOP: the erasure deletes no Connected Worlds row — a referencing one BLOCKS it, whole', () => {
  const erase = body(migrationSql, 'CREATE FUNCTION personal_data_private.erase_personal_account_v1(p_deletion_id uuid)');
  const deletes = [...erase.matchAll(/DELETE FROM ([\w.]+)/gu)].map((m) => m[1]);
  const personalOnly = (list) => list.every((table) => !/shared_world|public_(?:experience|identit|discussion)|publication_|replay|matching_|introduction_/u.test(table));
  assert.equal(personalOnly(deletes), true, `deleted: ${deletes.join(', ')}`);
  assert.equal(personalOnly([...deletes, 'public.shared_world_materials']), false, 'a planted Connected Worlds delete is refused');
  assert.match(erase, /DELETE FROM public\.users x WHERE x\.id = v_user;\n\s+EXCEPTION WHEN foreign_key_violation THEN/u, 'the account row last, and a foreign key refusal undoes the whole erasure');
  assert.match(erase, /SET status = 'BLOCKED'/u);
  // Foreign-key order inside the HIM family (0012): a snapshot goes before the result and observation it references,
  // or every account with a calculated measurement would be reported BLOCKED.
  for (const referent of ['public.him_calculation_results', 'public.him_measurement_observations']) {
    assert.ok(deletes.indexOf('public.him_metric_snapshots') < deletes.indexOf(referent), `snapshots are erased before ${referent}`);
  }
  // The residual sweep of an ERASED request touches only the provider-referenced HIM tables.
  const sweep = erase.slice(erase.indexOf("IF v_request.status = 'ERASED' THEN"), erase.indexOf("ELSIF v_request.status = 'COMPLETED' THEN"));
  const swept = [...sweep.matchAll(/DELETE FROM ([\w.]+)/gu)].map((m) => m[1]);
  assert.ok(swept.length > 0, 'an ERASED request is swept again before the provider removal');
  assert.deepEqual(swept.filter((table) => !/^public\.him_|^personal_data_private\.erasure_authorizations$/u.test(table)), [], `swept: ${swept.join(', ')}`);
});

test('the owner acts take no account parameter and demand the reused re-authentication', () => {
  const headers = [...migrationSql.matchAll(/CREATE FUNCTION (?:public|personal_data_private)\.(\w+)\(([^)]*)\)/gu)];
  guards('no-account-parameter', headers.map((m) => m[2]).join('\n'), (text) => !/p_(?:user|account|actor|owner)/u.test(text), 'p_user_id uuid');
  for (const header of ['CREATE FUNCTION personal_data_private.request_own_data_export_v1(p_command_id uuid)', 'CREATE FUNCTION personal_data_private.request_own_account_deletion_v1(p_command_id uuid)']) {
    assert.match(body(migrationSql, header), /IF NOT account_private\.has_recent_password_proof_v1\(\) THEN/u, `${header} reuses 0129's proof`);
  }
  assert.doesNotMatch(migrationSql, /CREATE (?:OR REPLACE )?FUNCTION account_private\.has_recent_password_proof/u, 'no second reauthentication mechanism');
});

test('the verifier is registered once in API CI, and this contract in both CI gates', () => {
  const rootPackage = readJson('package.json');
  assert.equal(rootPackage.scripts['verify:personal-privacy-export-account-deletion:integration'], 'node --env-file-if-exists=.env database/verify-migration-0130.mjs');
  assert.equal(rootPackage.scripts['test:w3-mega-s-personal-controls-settings-contract'], 'node --test tests/w3-mega-s-personal-controls-settings-contract.test.mjs');
  const api = read('.github/workflows/api-ci.yml');
  assert.equal((api.match(/run: npm run verify:personal-privacy-export-account-deletion:integration\b/gu) ?? []).length, 1);
  assert.ok(api.indexOf('run: npm run test:w3-mega-s-personal-controls-settings-contract}') < api.indexOf('Apply all migrations to fresh PostgreSQL'), 'the static gate runs before the database');
  const mobile = read('.github/workflows/mobile-ci.yml');
  assert.match(mobile, /run: npm run test:w3-mega-s-personal-controls-settings-contract\}/u);
  assert.match(mobile, /'tests\/w3-mega-s-personal-controls-settings-contract\.test\.mjs'/u);
});

// ---------------------------------------------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------------------------------------------

test('the owner routes are guarded, account-free and silent; only the provider-removal file reaches an admin endpoint', () => {
  const controller = read(`${API}/privacy-data.controller.ts`);
  assert.match(controller, /@Controller\('account\/privacy'\)\n@UseGuards\(SupabaseAuthGuard\)\nexport class PrivacyDataController/u);
  assert.deepEqual([...code(controller).matchAll(/@(Get|Post)\(([^)]*)\)/gu)].map((m) => `${m[1]} ${m[2]}`), ["Get ", "Post 'export'", "Get 'export/download'",
    // RE-ANCHORED by S6-07 (CP4, QAN-BL-PRIV-04): the export bundle and its per-photo file route, owner-only and additive.
    "Get 'export/download/bundle'", "Get 'export/download/bundle/files/:fileName'",
    // RE-ANCHORED by S8B-02 (CP2, §3.11): the per-file voice export route, owner-only, streamed and additive.
    "Get 'export/download/bundle/voice/:fileName'", "Post 'deletion'", "Post 'deletion/cancel'"]);
  assert.equal((code(controller).match(/@Header\(\.\.\.NO_STORE\)/gu) ?? []).length, 7, 'no answer — above all the package and its photos — is kept by a cache (S6-07 CP4: five routes became seven)');
  // S8B-02 (CP2): the streamed voice route sets its own `no-store, private` before a byte is sent (it answers through @Res).
  assert.match(code(controller), /downloadExportVoice\([^)]*\)[^{]*\{\n\s*response\.setHeader\('Cache-Control', 'no-store, private'\);/u);
  assert.match(controller, /const NO_STORE = \['Cache-Control', 'no-store'\] as const;/u);
  const files = readdirSync(new URL(`${API}/`, root)).filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'));
  const adminReachers = files.filter((name) => /\/auth\/v1\/admin\//u.test(code(read(`${API}/${name}`))));
  assert.deepEqual(adminReachers, ['provider-account-removal.service.ts']);
  const privacyFiles = files.filter((name) => /^(?:privacy|provider-account)/u.test(name)).map((name) => code(read(`${API}/${name}`))).join('\n');
  guards('nothing-logged', privacyFiles, (text) => !/console\.|Logger|Sentry|captureException/u.test(text), 'console.log(pkg);');
  const service = code(read(`${API}/privacy-data.service.ts`));
  guards('no-account-in-body', service, (text) => !/record\.(?:userId|accountId|user_id)|body\.userId/u.test(text), 'const target = record.userId;');
  // The pass never runs under tests and never outside a configured server.
  assert.match(code(read(`${API}/privacy-maintenance.worker.ts`)), /process\.env\.NODE_ENV !== 'test'/u);
  // The relay W3-MEGA-A pins is unchanged in shape: still one grant, and no admin call.
  const relay = code(read(`${API}/supabase-password-grant.service.ts`));
  assert.equal((relay.match(/grant_type=/gu) ?? []).length, 1);
  assert.doesNotMatch(relay, /admin/u);
});

// ---------------------------------------------------------------------------------------------------------------
// Mobile
// ---------------------------------------------------------------------------------------------------------------

test('App language: the system’s own setting — no in-app switch, no stored language, no second locale authority', () => {
  const language = code(read(`${SETTINGS}/language-settings.ts`));
  guards('system-setting-only', language, (text) => !/AsyncStorage|SecureStore|sqlite|forceRTL|allowRTL|setItem|I18nManager/u.test(text), 'I18nManager.forceRTL(true);');
  // RE-ANCHORED by R3 WP3 (contract v2 §5.1; 2026-12-31; a declared re-anchor): through the one way out to the phone's settings, which first keeps the conversation the person returns to.
  assert.match(language, /await openPhoneSettings\(\);/u);
  assert.match(code(read('apps/mobile/src/continuity/device-settings.ts')), /await Linking\.openSettings\(\);/u);
  assert.match(language, /Linking\.sendIntent\('android\.settings\.LOCALE_SETTINGS'\)/u);
  const app = readJson('apps/mobile/app.json');
  assert.deepEqual(app.expo.ios.infoPlist.CFBundleLocalizations, ['ar', 'en'], 'iOS offers the per-app language');
  // A3-02 RE-ANCHOR: native Push adds exactly two plugins — its own typed manifest mod (no dangerous mod) and Expo's
  // first-party expo-notifications (iOS aps-environment). Nothing else may enter; the order is load-bearing (A3-02 record §5).
  // S6-06 RE-ANCHOR (D-03, WP0 correction 4): Expo's first-party expo-image-picker, last, with the camera and the microphone
  // OFF and the app's own approved Photos purpose string (PD-83); typed mods only, no dangerous mod, no generated project.
  // S8B-03 RE-ANCHOR (contract §5.6 / §5.7.1, OD-6 / OD-7): before the picker, the Voice Note backup plugin (a typed
  // manifest mod only; its two rule files ship in the local module's Android res/, no dangerous mod) and Expo's
  // first-party expo-audio with background recording and playback OFF and the approved C-12; the picker carries C-12
  // instead of `false`, which would strip the microphone from the whole app.
  assert.deepEqual(app.expo.plugins, ['expo-router', './plugins/with-andeel-launch-identity', './plugins/with-andeel-push', ['expo-notifications', { mode: 'production' }],
    './plugins/with-andeel-voice-backup',
    // S8B-06 CP2 RE-ANCHOR (A6 06-CP2): the native call's own plugin (typed manifest + Info.plist mods only, no dangerous
    // mod; pinned by tests/s8b-06-native-call-lifecycle-contract.test.mjs and the native Voice Note gate), before expo-audio.
    './plugins/with-andeel-voice-call',
    ['expo-audio', { microphonePermission: "ANDEEL uses the microphone when recording voice messages and during calls. It isn't used to play recordings.", enableBackgroundRecording: false, enableBackgroundPlayback: false }],
    ['expo-image-picker', { photosPermission: 'ANDEEL uses only the photo you choose, to share it in your introduction.', cameraPermission: false, microphonePermission: "ANDEEL uses the microphone when recording voice messages and during calls. It isn't used to play recordings." }]], 'no new native plugin and no new Level-4 step');
  // The one locale authority is unchanged: the device is still read once, by the same call.
  assert.match(read('apps/mobile/src/integration/composition/ProductRoot.tsx'), /const locale = useMemo\(\(\) => deviceProductLocale\(\), \[\]\);/u);
});

test('Accessibility: no in-app accessibility switch; Reduce Motion is followed mid-session where the surfaces read it', () => {
  const settingsCode = readdirSync(new URL(`${SETTINGS}/`, root)).filter((name) => /\.tsx?$/u.test(name)).map((name) => code(read(`${SETTINGS}/${name}`))).join('\n');
  guards('no-accessibility-switch', settingsCode, (text) => !/<Switch\b|reduceMotion(?:Preference|Override)|textSizePreference|boldTextPreference/u.test(text), '<Switch value={reduceMotionOverride} />');
  // VPORT-02 re-anchor (QAN-BL-A11Y-01): the ONE reader moved, unchanged, into the T-10 motion owner so the camera and
  // temporal hooks can read it too. The W1A / W3 path is now a re-export of it, never a second store or listener.
  const hook = code(read('apps/mobile/src/motion/runtime/reduce-motion.ts'));
  assert.match(hook, /AccessibilityInfo\.addEventListener\('reduceMotionChanged'/u);
  const legacyPath = code(read('apps/mobile/src/conversation/visual/reduce-motion.ts'));
  assert.match(legacyPath, /export \{ resetReduceMotionForTests, useReduceMotion \} from '\.\.\/\.\.\/motion\/runtime\/reduce-motion';/u);
  assert.doesNotMatch(legacyPath, /addEventListener/u, 'the W1A / W3 path holds no second platform listener');
  for (const file of [
    'apps/mobile/src/integration/composition/DepthComposition.tsx',
    'apps/mobile/src/conversation/ConversationSurface.tsx',
    'apps/mobile/src/motion/presentation-camera/usePresentationCamera.ts',
    'apps/mobile/src/temporal-navigation/motion/useTemporalMotion.ts',
  ]) {
    const text = code(read(file));
    assert.match(text, /useReduceMotion\(\)/u, `${file} follows the platform setting mid-session`);
    assert.doesNotMatch(text, /useReducedMotion\(\)/u, `${file} no longer reads the launch-only value`);
  }
});

// W3-MEGA-S-CLOSE-01: the Product Owner approved every §9 pair as written, with ONE Arabic correction (`exportExplain`).
// They are pinned byte-for-byte, and they are still the ONLY words this slice writes itself.
const APPROVED_W3_MEGA_S_HISTORICAL = [
  ['languageTerm', 'اللغة', 'Language'],
  ['exportAction', 'تصدير بياناتي', 'Export my data'],
  ['exportExplain', 'سنجهّز نسخة من بياناتك. وعندما تصبح جاهزة، يمكنك تنزيلها من هنا لمدة محدودة.', "We'll prepare a copy of your data. When it's ready, you can download it here for a limited time."],
  ['exportConfirm', 'طلب نسخة', 'Request a copy'],
  ['exportPreparing', 'جارٍ تجهيز نسخة من بياناتك', 'Preparing a copy of your data'],
  ['exportReady', 'النسخة جاهزة للتنزيل حتى {date}', 'Ready to download until {date}'],
  ['exportDownload', 'تنزيل', 'Download'],
  ['exportSaved', 'تم حفظ الملف.', 'File saved.'],
  ['exportSaveFailed', 'تعذّر حفظ الملف.', "The file couldn't be saved."],
  ['exportExpired', 'انتهت مدة التنزيل. يمكنك طلب نسخة جديدة.', 'The download period has ended. You can request a new copy.'],
  ['exportFailed', 'تعذّر تجهيز النسخة. يمكنك طلبها مرة أخرى.', "The copy couldn't be prepared. You can request it again."],
  ['deleteAction', 'حذف الحساب', 'Delete account'],
  ['deleteExplain', 'سيُحذف حسابك وبياناتك الشخصية نهائيًا، ومنها محادثاتك وما يحتفظ به قنديل عنك، بعد مهلة قصيرة يمكنك الإلغاء خلالها. وبعد انقضائها لا يمكن التراجع عن الحذف.', 'Your account and your personal data, including your conversations and what QANDEEL keeps about you, will be deleted permanently after a short waiting period. You can cancel during it. After it ends, the deletion can’t be undone.'],
  ['deleteConfirm', 'حذف الحساب', 'Delete account'],
  ['deleteScheduled', 'سيُحذف حسابك في {date}', 'Your account will be deleted on {date}'],
  ['deleteCancel', 'إلغاء الحذف', 'Cancel deletion'],
  ['deleteCancelled', 'تم إلغاء الحذف.', 'Deletion cancelled.'],
  ['deleteFinalizing', 'يجري حذف حسابك الآن.', 'Your account is being deleted now.'],
  ['deleteNotCancellable', 'لم يعد إلغاء الحذف ممكنًا.', 'The deletion can no longer be cancelled.'],
  ['deleteBlocked', 'يتعذّر إتمام الحذف حاليًا، ويبقى حسابك كما هو.', "The deletion can't be completed right now. Your account stays as it is."],
  ['enterPassword', lang01('أدخل كلمة المرور.'), 'Enter your password.'], // Arabic as amended by LANG-01 CA-06 (A-18)
];
const APPROVED_W3_MEGA_S = rebrandApproved(APPROVED_W3_MEGA_S_HISTORICAL); // ANDEEL brand migration (2026-12-19): the record keeps the historical wording
const SUPERSEDED_EXPORT_EXPLAIN_AR = 'سنجهّز نسخة من بياناتك، ويمكنك تنزيلها من هنا حين تجهز لمدة محدودة.';

/** Every `key: 'value'` / `key: "value"` entry of the block, in order. */
const entries = (text) => [...code(text).matchAll(/^\s+(\w+): (?:'([^'\n]*)'|"([^"\n]*)"),$/gmu)].map((m) => [m[1], m[2] ?? m[3]]);
/** Exactly the approved pairs: Arabic in order, then English in order, nothing more and nothing less. */
const exactlyApproved = (text) => {
  const expected = [...APPROVED_W3_MEGA_S.map(([key, ar]) => [key, ar]), ...APPROVED_W3_MEGA_S.map(([key, , en]) => [key, en])];
  return JSON.stringify(entries(text)) === JSON.stringify(expected);
};

test('Privacy & Data: one destination, approved group names, exactly the PO-approved copy, never “deleted” before the end', () => {
  const copy = read(`${SETTINGS}/copy.ts`);
  const registry = readJson('docs/design/p4-residual/QANDEEL_P4-C3_RESIDUAL_VISUAL_COPY_PROOF/data/COPY_REGISTRY.json');
  const rows = Array.isArray(registry) ? registry : registry.rows ?? Object.values(registry).find(Array.isArray);
  for (const key of ['gQandeel', 'gPrivacy']) {
    const row = rows.find((r) => r.k === key);
    const [ar, en] = [rebrandHistoricalCopy(row.ar), rebrandHistoricalCopy(row.en)]; // ANDEEL brand migration (2026-12-19)
    assert.ok(copy.includes(`'${ar}'`) && copy.includes(`'${en}'`), `${key}, byte-for-byte`);
  }
  assert.ok(copy.indexOf('const APPROVED_W3_MEGA_S') > 0, 'the block carries its approval-true name');
  const approved = copy.slice(copy.indexOf('const APPROVED_W3_MEGA_S'), copy.indexOf('function privacyCopy'));
  guards('an-unapproved-string', approved, exactlyApproved, "    exportConfirm: 'Request your copy',");
  assert.equal(exactlyApproved(approved.replace(APPROVED_W3_MEGA_S[2][1], SUPERSEDED_EXPORT_EXPLAIN_AR)), false, 'the superseded exportExplain candidate is rejected');
  assert.doesNotMatch(copy, /PROPOSED_W3_MEGA_S|PROPOSED — NOT APPROVED|PRODUCT COPY DECISION REQUIRED/u, 'no stale Copy Gate wording remains');
  // Never "deleted" as a done fact before the final deletion: every deletion line is a future, a process or a refusal.
  const deletionLines = [...approved.matchAll(/delete\w*: '([^']*)'|delete\w*: "([^"]*)"/gu)].map((m) => m[1] ?? m[2]);
  guards('no-premature-deleted', deletionLines.join('\n'), (text) => !/\b(?:has been|was) deleted\b|\bAccount deleted\b|تم حذف/u.test(text), 'Your account has been deleted.');
  const surface = code(read(`${SETTINGS}/SettingsSurface.tsx`));
  assert.equal((surface.match(/<SettingsSurface\b/gu) ?? []).length, 0);
  assert.doesNotMatch(surface, /Alert\.alert|<Modal|router\.(?:push|navigate|replace)/u, 'every request is a state of the ONE destination');
  assert.doesNotMatch(code(read(`${SETTINGS}/export-file.ts`)), /email|mailto|Share\.share/iu, 'emailing the file is not a route');
});

// ---------------------------------------------------------------------------------------------------------------
// Record and governance
// ---------------------------------------------------------------------------------------------------------------

test('the record states exactly the D-17 truth, never a wider claim, and the backlog blockers stay open', () => {
  const record = read(RECORD);
  assert.match(record, /D-17 PERSONAL-WORLD IMPLEMENTATION — READY/u);
  assert.match(record, /D-17 FULL ACCOUNT DELETION — BLOCKED BY CONNECTED WORLDS/u);
  assert.match(record, /NOT YET INCLUDED — WORLD-SCOPED EXPORT AUTHORITY NOT IMPLEMENTED/u);
  // W3-MEGA-S-CLOSE-01: the Copy Gate is closed by the Product Owner, and the record says so without a stale gate.
  assert.match(record, /APPROVED — PRODUCT OWNER \(W3-MEGA-S-CLOSE-01\)/u);
  assert.doesNotMatch(record, /PRODUCT COPY DECISION REQUIRED|PROPOSED — NOT APPROVED/u, 'no open copy decision remains');
  // The slice is closed; the wider truths stay open and are said to stay open.
  assert.match(record, /MERGED \/ CLOSED as its bounded Personal Controls & Settings integration slice/u);
  const overClaim = (text) => /E2E-D-17[^\n|]*\|\s*(?:CLOSED|COMPLETE)\b/u.test(text) || /account deletion is (?:complete|production-ready)/iu.test(text);
  guards('no-d17-overclaim', record, (text) => !overClaim(text), '| `E2E-D-17` | CLOSED |');
  const backlog = read('docs/archive/2026-12-reconciliation/BACKLOG_UNTIL_2026-12-29.md');
  // RE-ANCHORED by ACCT-DEL-01 (2026-10-17): the Product Owner re-owned the item to ACCT-DEL-01 (DEFERRED — OWNED). It is
  // still an OPEN blocker of full account deletion — owned, never tombstoned by assignment (P-1). ACCT-DEL-01's closing
  // change (CP2) re-owns it, still open, to ACCT-DEL-02 for the Shared STANDARD / Public residue.
  assert.match(backlog, /\| `QAN-BL-ACCT-01` \|[^\n]*\| `ACCT-DEL-02 — Account Deletion Across Shared STANDARD \/ Public` \| `HIGH` \| `DEFERRED — OWNED` \|/u,
    'QAN-BL-ACCT-01 stays open, owned by ACCT-DEL-02');
  // S5-01 re-anchor: the Product Owner assigned QAN-BL-CW-01 to S5-02 (DEFERRED — OWNED). It is still an OPEN blocker of
  // full account deletion — owned, never tombstoned by assignment.
  // RE-ANCHORED by S5-02 (validation only): its owner S5-02 then CLOSED it by implementation (the Product Owner's physical
  // erasure, migration 0143) — not by assignment. Full account deletion stays blocked, by QAN-BL-ACCT-01 above.
  assert.match(backlog, /\| `QAN-BL-CW-01` \|[^\n]*\| `S5-02 — Publishing \+ Rights \+ Draft\/Review \+ Privacy Closure` \| `HIGH` \| `(?:DEFERRED — OWNED|CLOSED — TOMBSTONE)` \|/u,
    'QAN-BL-CW-01 is open, or closed only by its owner S5-02');
  assert.match(backlog, /### `QAN-BL-CW-01` — [^\n]*\n\n- \*\*Closing task:\*\* `S5-02 — Publishing \+ Rights \+ Draft\/Review \+ Privacy Closure`/u,
    'and a closure carries its S5-02 tombstone');
});
