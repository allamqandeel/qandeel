import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { rebrandApproved } from './brand-identity-migration.mjs';

// W1A-01 — Authenticated Personal Conversation Core (E2E-B-03, E2E-B-04, E2E-B-07). Static contract.
//
// The Jest suites prove the BEHAVIOUR: the send / retry / history rules, the speaker sides and
// paragraph direction, the accessible names, the depth switch and its motion, and the API's
// owner-scoped read. This gate guards what a passing unit test cannot: that the Product Owner's
// decisions are true BY CONSTRUCTION of the files W1A-01 owns.
//
// Forward safety: every claim is about a file W1A-01 created or a seam it added. There is no
// whole-manifest pin, no dependency version pin, no repository-wide census and no ceiling on later work.

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/gu, '\n');
const readJson = (path) => JSON.parse(read(path));
/** Code only: a comment may name a forbidden thing in order to forbid it. */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/(^|[^:'"`])\/\/[^\n]*/gu, '$1');

const LAYER = 'apps/mobile/src/conversation';
function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(join(rootPath, dir))) {
    const full = `${dir}/${entry}`;
    if (statSync(join(rootPath, full)).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}
const LAYER_PRODUCTION = listFiles(LAYER).filter((file) => /\.tsx?$/u.test(file) && !/__tests__|__fixtures__/u.test(file));

// ---------------------------------------------------------------------------------------------
// §2 — Product copy: exactly the approved strings, in one place, and nothing invented
// ---------------------------------------------------------------------------------------------

// UI-POLISH-01 RE-ANCHOR (Product Owner, 2026-11-16): the composer placeholder «كلامك هنا» is replaced by the approved «اكتب هنا»
// (English 'Write here' unchanged). The protection is the same: exactly the approved strings, in the one copy module.
// ANDEEL brand migration (the Product Owner, 2026-12-19): the approved strings below are historical; the shipped words
// are them under the one brand rule (tests/brand-identity-migration.mjs), nothing else changed.
const APPROVED_HISTORICAL = {
  ar: ['المحادثة', 'تحليل المحادثة', 'إعادة المحاولة', 'قنديل', 'اكتب هنا', 'رسالتك لقنديل', 'إرسال', 'كلامك: ${text}', 'قنديل: ${text}',
    'في انتظار رد قنديل', 'تعذّر التأكد من إرسال الرسالة.', 'تعذّر إرسال الرسالة.', 'تعذّر إكمال رد قنديل.', 'تعذّر تحميل المحادثة.'],
  en: ['Conversation', 'Analysis', 'Analysis of this conversation', 'Try again', 'QANDEEL', 'Write here', 'Your message to QANDEEL', 'Send',
    'You: ${text}', 'ANDEEL: ${text}', "Waiting for QANDEEL's reply", "It couldn't be confirmed that the message was sent.", "The message wasn't sent.",
    "QANDEEL's reply couldn't be completed.", "The conversation didn't load."],
};
const APPROVED = rebrandApproved(APPROVED_HISTORICAL);

test('§2 — every approved string is in the one copy module, verbatim', () => {
  const copy = read(`${LAYER}/copy.ts`);
  for (const text of [...APPROVED.ar, ...APPROVED.en]) {
    assert.ok(copy.includes(text), `the approved string is missing or altered: ${text}`);
  }
});

test('§2 — the copy module contains no string the Product Owner did not approve', () => {
  const copy = code(read(`${LAYER}/copy.ts`));
  // W3-01 RE-ANCHOR: the Personal Settings entry's accessible name joins this table — «الإعدادات» / Settings,
  // FROZEN (P4-C3 registry `settings`, CANON). No other string is added; W3-01's own contract pins it.
  // R3 WP3 RE-ANCHOR (contract v2 D5; declared): the stop control's three texts. «متوقف» is the Product Owner's own word; the
  // other two are PROPOSED and wait for the Product Owner's one copy approval of WP3.
  const STOP = ['إيقاف الرد', 'متوقف', 'تعذّر إيقاف الرد.', 'Stop reply', 'Stopped', "The reply couldn't be stopped."];
  const approved = new Set([...APPROVED.ar, ...APPROVED.en, 'الإعدادات', 'Settings', ...STOP]);
  for (const match of copy.matchAll(/(['"`])((?:(?!\1)[^\\]|\\.)*)\1/gu)) {
    const literal = match[2];
    if (literal === 'ar' || literal.startsWith('../')) continue;
    assert.ok(approved.has(literal), `an unapproved string is in the copy module: ${literal}`);
  }
  // The superseded ambiguous-send wording, and the forbidden registers, are absent.
  for (const refused of ['لم نتأكد', "We couldn't confirm", 'بيفكّر', 'Thinking', 'offline', 'connection', 'اهلا يا']) {
    assert.equal(copy.includes(refused), false, `refused wording is present: ${refused}`);
  }
});

test('§2 — no other production module of the layer, and no W1A composition, writes a Product word', () => {
  const arabicLetter = /[؀-ۿ]/u;
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (S1-D, the person's own deletion of a topic, a Reading and a conversation,
  // 2026-12-15; a declared re-anchor): new user-facing copy that is not yet approved must be a clearly marked PROPOSED string
  // kept in ONE place for the Product Copy Gate, so it cannot join the approved copy module above. deletion-copy.ts is that
  // one place: its six PROPOSED rows live in exactly one Arabic table and one English table, each frozen and keyed by exactly
  // the gate's `proposed` list, and its four other rows REUSE approved wording by reference. Those two tables alone are
  // removed before the scan; everything else in the file is held to this rule like any other module of the layer.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-15, 2026-12-15; a declared re-anchor): the open
  // conversation's own deletion confirmation is a seventh PROPOSED row (deleteOpenConversationConfirm), in the same two tables.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (DEC-22 and B-5, PO Final Decisions & G2 Closure Directions §1,
  // 2026-12-15; a declared re-anchor): the Product Owner APPROVED the Arabic of these rows verbatim; their English stays
  // PROPOSED. The gate records one status per language (Arabic APPROVED with its source, English PROPOSED, no English
  // approved), and DEC-22 row 30 (B-5: the video copies outside ANDEEL are not deleted) is an eighth row (videoCopiesOutside)
  // in the same two tables, now typed GateRows. The protection is the same: those two frozen tables alone leave the scan.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (the PO, 2026-12-15: "All 31 English DEC-22 strings are APPROVED
  // verbatim"; a declared re-anchor): the gate now records English APPROVED too, and no row PROPOSED. The two frozen tables
  // still alone leave the scan. Previously: English PROPOSED, no English approved.
  const ISR01_DELETION_COPY = `${LAYER}/deletion-copy.ts`;
  const ISR01_PROPOSED_KEYS = ['deleteTopic', 'deleteTopicConfirm', 'deleteReading', 'deleteReadingConfirm', 'deleteConversation', 'deleteConversationConfirm', 'deleteOpenConversationConfirm', 'videoCopiesOutside'];
  const withoutIsr01ProposedTables = (text) => {
    assert.match(text, /status: 'ARABIC APPROVED \(PO Final Decisions & G2 Closure Directions, 2026-12-15; DEC-22 rows 1-7, 30\) · ENGLISH APPROVED \(PO, 2026-12-15; DEC-22 English, verbatim\) — Product Copy Gate \(ISR-01 S1-D\)/u,
      `${ISR01_DELETION_COPY} is marked Arabic APPROVED and English APPROVED`);
    const listed = ISR01_PROPOSED_KEYS.map((key) => `'${key}'`).join(', ');
    assert.ok(text.includes(`  arabicApproved: [${listed}],\n  englishProposed: [],\n  englishApproved: [${listed}],\n`),
      `${ISR01_DELETION_COPY} approves exactly its eight rows in both languages and leaves none PROPOSED`);
    let rest = text;
    for (const table of ['AR', 'EN']) {
      const head = `const ${table}: GateRows = Object.freeze({`;
      const start = rest.indexOf(head);
      assert.ok(start >= 0 && rest.indexOf(head, start + 1) < 0, `${ISR01_DELETION_COPY} has exactly one ${table} table`);
      const end = rest.indexOf('});', start);
      const keys = [...rest.slice(start + head.length, end).matchAll(/^\s*(\w+): /gmu)].map((m) => m[1]);
      assert.deepEqual(keys, ISR01_PROPOSED_KEYS, `${ISR01_DELETION_COPY} ${table} holds exactly the proposed rows`);
      rest = rest.slice(0, start) + rest.slice(end + '});'.length);
    }
    return rest;
  };
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (contract §2.5, D-S3-6, 2026-12-20; a declared re-anchor): the
  // person's corrections of their topics and the quiet notes have new user-facing copy that is PROVISIONAL, for the Product
  // Owner's review, kept in ONE place (knowledge-corrections-copy.ts) on the same terms as deletion-copy.ts: its PROVISIONAL
  // rows live in exactly one Arabic table and one English table, each frozen and keyed by exactly the gate's `proposed`
  // list, and its other rows REUSE approved wording by reference. Those two tables alone are removed before the scan.
  const ISR01_S3_CORRECTIONS_COPY = `${LAYER}/knowledge-corrections-copy.ts`;
  const withoutIsr01S3ProvisionalTables = (text) => {
    const gate = text.match(/proposed: \[([^\]]*)\]/u);
    assert.ok(gate, `${ISR01_S3_CORRECTIONS_COPY} lists its PROVISIONAL rows`);
    // DECLARED RE-ANCHOR (Copy Gate v2, PO 2026-12-21): previously marked PROVISIONAL; now both languages are APPROVED,
    // exactly the gate's rows, and the two frozen tables still alone leave the scan.
    assert.ok(text.includes("status: 'ARABIC APPROVED (PO Stage 3 Final Acceptance & ARC 1 Closure Directive, 2026-12-21; Copy Gate v2, rows 3, 9, 21, 23 amended) · ENGLISH APPROVED (PO, 2026-12-21; Copy Gate v2, verbatim)"), `${ISR01_S3_CORRECTIONS_COPY} is marked APPROVED in both languages`);
    for (const language of ['arabicApproved', 'englishApproved']) {
      const approved = text.match(new RegExp(`${language}: \\[([^\\]]*)\\]`, 'u'));
      assert.ok(approved && approved[1].replace(/\s+/gu, '') === gate[1].replace(/\s+/gu, ''), `${ISR01_S3_CORRECTIONS_COPY} ${language} lists exactly the gate's rows`);
    }
    const proposed = [...gate[1].matchAll(/'(\w+)'/gu)].map((m) => m[1]);
    let rest = text;
    for (const table of ['AR', 'EN']) {
      const head = `const ${table}: ProposedRows = Object.freeze({`;
      const start = rest.indexOf(head);
      assert.ok(start >= 0 && rest.indexOf(head, start + 1) < 0, `${ISR01_S3_CORRECTIONS_COPY} has exactly one ${table} table`);
      const end = rest.indexOf('});', start);
      const keys = [...rest.slice(start + head.length, end).matchAll(/^\s*(\w+): /gmu)].map((m) => m[1]);
      assert.deepEqual(keys, proposed, `${ISR01_S3_CORRECTIONS_COPY} ${table} holds exactly the PROVISIONAL rows`);
      rest = rest.slice(0, start) + rest.slice(end + '});'.length);
    }
    return rest;
  };
  for (const file of [...LAYER_PRODUCTION.filter((f) => !f.endsWith('/copy.ts')), 'apps/mobile/src/integration/composition/DepthComposition.tsx']) {
    const text = file === ISR01_DELETION_COPY ? withoutIsr01ProposedTables(code(read(file)))
      : file === ISR01_S3_CORRECTIONS_COPY ? withoutIsr01S3ProvisionalTables(code(read(file))) : code(read(file));
    assert.doesNotMatch(text, arabicLetter, `${file} writes Arabic outside the copy module`);
    // A quoted English sentence (two or more words) is Product copy by shape.
    assert.doesNotMatch(text, /(['"])[A-Z][a-z]+ [a-z]+[^'"]*\1/u, `${file} writes an English sentence outside the copy module`);
  }
});

// ---------------------------------------------------------------------------------------------
// §3 — the send / retry rules
// ---------------------------------------------------------------------------------------------

test('§3 — one key per logical submission: a key is minted only by Send, and Try again reuses it', () => {
  const controller = code(read(`${LAYER}/conversation-controller.ts`));
  assert.equal((controller.match(/newKey\(\)/gu) ?? []).length, 1, 'a submission key is minted in exactly one place');
  assert.match(controller, /send\(\) \{[\s\S]*?issue\(content, newKey\(\)\);/u, 'the key is minted by Send');
  assert.match(controller, /retrySubmission\(\) \{\n\s*if \(!live\(\) \|\| state\.submission === null \|\| state\.submission\.phase !== 'UNCONFIRMED'\) return;\n\s*const \{ content, key \} = state\.submission;\n\s*issue\(content, key\);/u,
    'Try again acts only on an UNCONFIRMED submission, and re-issues its own words under its own key');
});

test('§3 — a confirmed reply failure has no retry, and no FAILED turn is re-sent or replaced', () => {
  const controller = code(read(`${LAYER}/conversation-controller.ts`));
  for (const forbidden of [/retryReply/iu, /regenerat/iu, /replyRetry/iu]) {
    assert.doesNotMatch(controller, forbidden, `no reply-retry path exists in W1A-01: ${forbidden}`);
  }
  // The automatic requests are same-key replays of turns the server already admitted: the re-entry of
  // work reading has shown COMPLETED, and the bounded re-check of a committed PENDING turn.
  assert.match(controller, /if \(found\.replyState === 'COMPLETED'\) reenterEstablishment\(content, key\);/u);
  assert.equal((controller.match(/transport\.submitTurn\(/gu) ?? []).length, 3, 'exactly three submit sites: issue, the COMPLETED re-entry, and the PENDING re-check');
});

test('§3 — a committed PENDING turn is re-checked only through its own key, only after the lease, and a bounded number of times', () => {
  const controller = code(read(`${LAYER}/conversation-controller.ts`));
  assert.match(controller, /export const ABANDONED_REPLY_RECHECK_MS = SUBMISSION_CONFIRMATION_WINDOW_MS \+ 5_000;/u, 'the re-check waits past the frozen 120 s lease');
  assert.match(controller, /export const ABANDONED_REPLY_RECHECKS = 2;/u);
  const recheck = controller.slice(controller.indexOf('function recheck('), controller.indexOf('function stopConfirmationWindow('));
  assert.ok(recheck.length > 200, 'the re-check body was located');
  // Only a turn still reported PENDING, and only under its own admitted key and words.
  assert.match(recheck, /if \(!live\(\) \|\| exchange === undefined \|\| exchange\.replyState !== 'PENDING' \|\| key === null\) return;/u);
  assert.match(recheck, /transport\.submitTurn\(sessionId, \{ content: exchange\.userTurn\.content, idempotencyKey: key \}\)/u);
  assert.match(recheck, /await readNewest\(\);/u, 'every re-check is followed by the authoritative read');
  assert.equal(recheck.includes('newKey'), false, 'a re-check never mints a key');
  const watch = controller.slice(controller.indexOf('function watchPending('), controller.indexOf('function recheck('));
  assert.match(watch, /entry\.count >= ABANDONED_REPLY_RECHECKS/u, 'the number of re-checks is bounded');
  assert.match(watch, /setTimer\(\(\) => recheck\(exchange\.userTurn\.id\), ABANDONED_REPLY_RECHECK_MS\)/u);
});

test('§3 — a definitive refusal gives the words back with the approved line and implies no retry', () => {
  const controller = code(read(`${LAYER}/conversation-controller.ts`));
  // RECOVERY-01 Task 11 (Corrective Round 01, the dated amendment row of the W1A-01 record §3): the composer no longer
  // locks, so a refusal ends the submission AND the outbox, and gives back every word in order, the refused ones first.
  const refusedBranch = controller.slice(controller.indexOf("case 'REFUSED':"), controller.indexOf("case 'OUTCOME_UNKNOWN':"));
  assert.match(refusedBranch, /case 'REFUSED':\n\s*case 'NOT_ISSUED':/u);
  assert.match(refusedBranch, /submission: null,\n\s*outbox: Object\.freeze\(\[\]\),/u, 'the submission and everything queued behind it end together');
  assert.match(refusedBranch, /draft: \[content, \.\.\.state\.outbox\.map\(\(queued\) => queued\.content\), state\.draft\]/u, 'no word is lost: refused, then queued, then what is being typed');
  assert.match(refusedBranch, /refused: true,/u);
  const surface = code(read(`${LAYER}/ConversationSurface.tsx`));
  const refusal = surface.slice(surface.indexOf('testID="andeel-conversation-refused"'), surface.indexOf('testID="andeel-conversation-composer"'));
  assert.match(refusal, /\{copy\.sendRefused\}/u);
  assert.equal(refusal.includes('retrySubmission'), false, 'the refusal offers no retry');
});

test('§3 — the words become an utterance only on the server’s confirmation', () => {
  const controller = code(read(`${LAYER}/conversation-controller.ts`));
  // Every state update that sets the exchanges merges SERVER-reported views into the held ones.
  const updates = [...controller.matchAll(/update\(\{[^;]*?\bexchanges: ([^\n]+)/gu)];
  assert.ok(updates.length >= 5, `the exchange updates were located, found ${updates.length}`);
  for (const match of updates) {
    assert.match(match[1], /^mergeExchanges\(state\.exchanges, /u, `exchanges are only ever server-reported: ${match[1]}`);
  }
});

// ---------------------------------------------------------------------------------------------
// §4 — the transport and the API route
// ---------------------------------------------------------------------------------------------

test('§4 — the mobile transport issues each request once, on the caller’s seam, and mints nothing', () => {
  const api = code(read('apps/mobile/src/runtime-entry/conversation/conversation-turn-api.ts'));
  // RE-ANCHORED by R3 WP3 (contract v2 D5; declared): a second POST site stops the reply being written; each is issued once.
  assert.equal((api.match(/this\.config\.fetch\(/gu) ?? []).length, 3, 'two POST sites and one GET site');
  assert.equal((api.match(/`\$\{this\.sessionPath\(sessionId\)\}\/stop`/gu) ?? []).length, 1);
  for (const forbidden of [/randomUUID/u, /Math\.random/u, /\bwhile\b/u, /setTimeout/u, /accessToken/u]) {
    assert.doesNotMatch(api, forbidden, `the transport must not ${forbidden}`);
  }
  const entry = code(read('apps/mobile/src/runtime-entry/mobile-runtime-entry.ts'));
  assert.match(entry, /conversationTurnsFor\(bundle\) \{\n\s*return new ConversationTurnApiClient\(\{ baseUrl: config\.apiBaseUrl, fetch: authorizedFetchFor\(bundle\.authGeneration\) \}\);/u,
    'the transport is built on the AC-01 seam bound to the bundle’s own identity');
});

test('§4 — GET /conversation/sessions/:sessionId/turns is a guarded, owner-scoped, pure read', () => {
  const controller = read('apps/api/src/conversation/conversation.controller.ts');
  assert.match(controller, /@Controller\('conversation'\)\n@UseGuards\(SupabaseAuthGuard\)/u);
  assert.match(controller, /@Get\('sessions\/:sessionId\/turns'\)\n\s*listTurns\(/u);
  const service = code(read('apps/api/src/conversation/conversation.service.ts'));
  const body = service.slice(service.indexOf('async listTurns('), service.indexOf('private validateHistoryQuery('));
  assert.ok(body.length > 200, 'the listTurns body was located');
  assert.match(body, /await this\.resumeSession\(userId, accessToken, sessionId\);/u, 'ownership is the Session routes’ own check');
  for (const write of ['orchestrate', 'createTurn', 'claimTurn', 'finalizeTurn', 'failTurn', 'recoverExpiredGeneratingTurn', 'orchestrator.stop', 'semantic.']) {
    assert.equal(body.includes(write), false, `reading history never reaches ${write}`);
  }
  const repository = code(read('apps/api/src/conversation/conversation.repository.ts'));
  for (const method of ['findUserTurnsPage', 'findCompletedAssistantsForSources']) {
    const start = repository.indexOf(`async ${method}(`);
    const slice = repository.slice(start, repository.indexOf('\n  }\n', start));
    assert.match(slice, /this\.dataApi\.request/u, `${method} reads with the caller’s token`);
    assert.equal(slice.includes('serviceApi'), false, `${method} never uses the service-role channel`);
  }
});

// ---------------------------------------------------------------------------------------------
// §5 — the visual foundation: tokens, P2 geometry through Skia, Estedad v8.5 static faces
// ---------------------------------------------------------------------------------------------

test('§5 — the visual constants are generated from the canonical sources and are current', () => {
  const result = spawnSync(process.execPath, ['apps/mobile/scripts/generate-conversation-visual.mjs', '--check'], { cwd: rootPath, encoding: 'utf8' });
  assert.equal(result.status, 0, `the generated visual module is stale or the generator failed:\n${result.stdout}${result.stderr}`);
  const generated = read(`${LAYER}/visual/canonical-visual.generated.ts`);
  assert.match(generated, /GENERATED by apps\/mobile\/scripts\/generate-conversation-visual\.mjs/u);
  // No other module of the layer names a colour: every colour arrives through the generated module.
  for (const file of LAYER_PRODUCTION.filter((f) => !f.endsWith('.generated.ts'))) {
    assert.doesNotMatch(code(read(file)), /#[0-9a-fA-F]{3,8}\b/u, `${file} names a colour literal`);
  }
});

test('§5 — P2 glyphs are drawn by the installed Skia renderer; react-native-svg is not adopted', () => {
  const manifest = readJson('apps/mobile/package.json');
  assert.equal('react-native-svg' in { ...manifest.dependencies, ...manifest.devDependencies }, false);
  for (const file of listFiles('apps/mobile/src').filter((f) => /\.tsx?$/u.test(f))) {
    assert.doesNotMatch(read(file), /from\s+'react-native-svg'/u, `${file} imports react-native-svg`);
  }
  const glyph = code(read(`${LAYER}/visual/Glyph.tsx`));
  assert.match(glyph, /from '@shopify\/react-native-skia'/u);
  const generated = read(`${LAYER}/visual/canonical-visual.generated.ts`);
  assert.match(generated, /"d": "M12 19\.4V5\.2M6\.6 10\.4 12 5l5\.4 5\.4"/u, 'Send is P2’s own path');
});

test('§5 — the faces are the official Estedad v8.5 STATIC instances, exactly as recorded', () => {
  const dir = 'apps/mobile/assets/fonts/estedad';
  const record = readJson(`${dir}/SOURCE.json`);
  const shipped = readdirSync(join(rootPath, dir)).filter((name) => name.endsWith('.ttf')).sort();
  assert.deepEqual(shipped, record.files.map((file) => file.file).sort());
  for (const file of record.files) {
    const bytes = readFileSync(join(rootPath, dir, file.file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256, `${file.file} is not the recorded binary`);
    // A static instance carries no variation table: nothing was synthesized from the variable font.
    const tables = new Set(Array.from({ length: bytes.readUInt16BE(4) }, (_, i) => bytes.toString('latin1', 12 + i * 16, 16 + i * 16)));
    assert.equal(tables.has('fvar'), false, `${file.file} is a variable font`);
  }
  assert.ok(existsSync(join(rootPath, dir, 'OFL.txt')), 'the OFL licence ships beside the faces');
  assert.match(record.licence.name, /SIL Open Font License, Version 1\.1/u);
  assert.ok('expo-font' in readJson('apps/mobile/package.json').dependencies, 'expo-font is a declared dependency');
  const fonts = code(read(`${LAYER}/visual/fonts.ts`));
  for (const file of record.files) assert.ok(fonts.includes(`estedad/${file.file}`), `${file.file} is loaded`);
});

test('§5 — the composer stays above the keyboard on both platforms (Android 15+ is edge-to-edge)', () => {
  // Found on the API 36 proof emulator: with no Android keyboard behaviour, the enforced edge-to-edge
  // window did not resize, and the composer and its Send stayed under the keyboard.
  const surface = code(read(`${LAYER}/ConversationSurface.tsx`));
  assert.match(surface, /<KeyboardAvoidingView[\s\S]*?behavior="padding"/u);
  assert.doesNotMatch(surface, /behavior=\{Platform\.OS === 'ios' \? 'padding' : undefined\}/u);
  // The same platform fact holds for the Sign-in gateway, the other keyboard surface on this route.
  const gateway = code(read('apps/mobile/src/integration/auth-gateway/ProductSignInGateway.tsx'));
  assert.match(gateway, /<KeyboardAvoidingView[\s\S]*?behavior="padding"/u);
  assert.doesNotMatch(gateway, /behavior=\{Platform\.OS === 'ios' \? 'padding' : undefined\}/u);
});

// ---------------------------------------------------------------------------------------------
// §6 — Conversation ↔ Analysis: one runtime generation, one Session, no persistence, no route
// ---------------------------------------------------------------------------------------------

test('§6 — the Conversation belongs to the runtime generation and is retired with it', () => {
  const runtime = code(read('apps/mobile/src/integration/runtime/integration-runtime.ts'));
  // S7-02 RE-ANCHOR: the same construction, held in a local just before the generation's object so the Replay entry can
  // READ the same conversation; the generation still carries it as `conversation` and retires it with itself.
  // S8B-06 CP3 RE-ANCHOR (D-05-07 T1; was `transport: entry.conversationTurnsFor(bundle)`): the same ONE turn route, held in
  // a local so the call owner can read its history, wrapped so that a message typed during a live call is carried by the
  // call (TEXT_TURN) and every other message takes this route unchanged. Counter-test: the wrapper is built from exactly
  // that route and the generation's one call owner, and the route is obtained once.
  // RE-ANCHORED by R3 WP3 (contract v2 §5.1; declared): the same one route, which first records an empty conversation.
  assert.match(runtime, /const turns = startConversationFirst\(entry\.conversationTurnsFor\(bundle\), start\);/u);
  assert.equal((runtime.match(/entry\.conversationTurnsFor\(/gu) ?? []).length, 1, 'the turn route is obtained once');
  assert.equal((runtime.match(/createCallAwareConversationTransport\(/gu) ?? []).length, 1, 'one call-aware transport');
  assert.match(runtime, /const conversation = createConversationController\(\{\n\s*sessionId: bundle\.sessionId,\n\s*transport: createCallAwareConversationTransport\(turns, call\),\n\s*isCurrent,\n\s*onReplyCommitted: \(\) => built\.liveDriver\.requestImmediateCatchUp\(\),\n\s*unfinished: held\.work\[sessionId\],\n\s*onUnfinishedChanged: \(now\) => work\.changed\(now\),\n\s*\}\);\n\s*const built: IntegrationSessionRuntime = \{/u);
  assert.match(runtime, /\n\s*conversation,\n/u);
  assert.equal((runtime.match(/createConversationController\(/gu) ?? []).length, 1, 'one Conversation per generation');
  assert.match(runtime, /session\.conversation\.retire\(\);/u);
});

test('§6 — the depth pair lands in the Conversation, persists nothing, dispatches nothing and routes nowhere', () => {
  const depth = code(read('apps/mobile/src/integration/composition/DepthComposition.tsx'));
  assert.match(depth, /export const LANDING_DEPTH: WorldDepth = 'CONVERSATION';/u);
  for (const forbidden of [/recovery/iu, /dispatch/u, /expo-router/u, /navigate/u, /AsyncStorage|SecureStore|expo-sqlite/u]) {
    assert.doesNotMatch(depth, forbidden, `the depth switch must not reach ${forbidden}`);
  }
  // No timer drives the switch, and none can start a fade into an Analysis that has not been drawn:
  // the fade into Analysis starts only from the world's own composition report.
  assert.doesNotMatch(depth, /setTimeout|setInterval/u, 'the depth owner has no timer');
  assert.match(depth, /onComposed=\{current \? beginFade : undefined\}/u);
  assert.match(depth, /const conversationStillMounted = to === 'CONVERSATION' && leaving === to;/u);
  const map = code(read('apps/mobile/src/integration/composition/LivingAnalysisMap.tsx'));
  assert.doesNotMatch(map, /setTimeout|setInterval/u);
  assert.match(map, /entry\.status !== 'NOT_FETCHED'/u, 'a projection still being fetched is never treated as drawn');
  // Android system Back: the return act, registered ONLY while Analysis is the depth.
  // COSMOS-INT-01 Slice D CP3 re-anchor (Contract v1.7 §19.16, SD-5): the ONE handler first asks the Personal Detail
  // Sheet, which spends the Back only when it dismissed an open PEEK (presentation only); otherwise the protected
  // behaviour is exactly the original — the unconditional return to the Conversation, the Back consumed, and the
  // listener registered only while Analysis is the depth. The sheet's step is a ref read, never a second listener.
  assert.match(depth, /if \(depth !== 'ANALYSIS'\) return undefined;\n\s*const subscription = BackHandler\.addEventListener\('hardwareBackPress', \(\) => \{\n\s*if \(sheetBack\.current\?\.\(\) === true\) return true;\n\s*cross\('CONVERSATION'\);\n\s*return true;/u);
  assert.equal((depth.match(/sheetBack\.current\?\.\(\)/gu) ?? []).length, 1, 'the sheet is asked in exactly one place: the Analysis Back handler');
  assert.doesNotMatch(map, /BackHandler/u, 'the Personal composition registers no Back listener of its own');
  // The frozen boundary: F2's cross-fade, and no cross-fade under Reduced Motion.
  assert.match(depth, /const duration = reduceMotion \? DEPTH_CROSSFADE_REDUCED_MOTION_MS : DEPTH_CROSSFADE_MS;/u);
  // F2's linear fade, paced by RENDERED frames: at most one nominal 60 Hz frame per drawn frame, so a
  // stalled UI thread stretches the fade and can never skip it (found on the proof emulator: the
  // Analysis mount stalled ~265 ms and a time-based fade was drawn as a cut).
  assert.match(depth, /export const NOMINAL_FRAME_MS = 1000 \/ 60;/u);
  assert.match(depth, /const advance = Math\.min\(sinceLastFrameMs \?\? NOMINAL_FRAME_MS, NOMINAL_FRAME_MS\);/u);
  assert.match(depth, /const next = fadeStep\(incoming\.get\(\), frame\.timeSincePreviousFrame, duration\);/u);
  assert.doesNotMatch(depth, /withTiming|withDelay/u, 'no clock-driven fade remains');
  const root = code(read('apps/mobile/src/integration/composition/ProductRoot.tsx'));
  assert.equal((root.match(/<DepthComposition\b/gu) ?? []).length, 1, 'the root composes the world in exactly one place');
});

// ---------------------------------------------------------------------------------------------
// §7 — scope
// ---------------------------------------------------------------------------------------------

test('§7 — no Voice, Replay, Activity, Settings, Understanding, Global Shell, Shared or Public, and no cancel', () => {
  // W3-01 RE-ANCHOR. The permanent claim is that W1A-01 implements none of these. W3-01 (P4-C1 S-B) later put the
  // ONE General Settings ENTRY on the Conversation's Personal row, and nothing else of Settings in this layer: the
  // destination is its own layer. Only those named W3-01 identifiers are removed before the scan, so any other
  // Settings code in this layer is still caught.
  const W3_01_ENTRY = /settingsName|onOpenSettings|focusSettingsEntry|settingsRef|andeel-settings-entry|name="settings"|'Settings'|"settings": \{/gu;
  // S7-02 RE-ANCHOR. The permanent claim stands: this layer implements no Replay. S7-02 ported ONE P2 glyph into the
  // generated constants (the Replay media glyph its own layer draws in the chrome's END-edge seam); only that glyph's
  // key is removed before the scan, so any Replay code in this layer is still caught.
  const S7_02_GLYPH = /"replay": \{/gu;
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (S1-D, 2026-12-15; a declared re-anchor). The permanent claim stands: this
  // layer implements no Understanding depth and no Shared world. ISR-01 S1-D put the person's own confirmed deletion of a
  // conversation (its catalogue) and of a topic / Reading (the current-world controller) on this layer: one retried command
  // per deletion (understanding-deletion.ts) and its PROPOSED copy, whose generic failure row REUSES the approved Shared-world
  // wording by reference. Only those named S1-D identifiers and that one reuse are removed before the scan, so any other
  // Understanding or Shared code in this layer is still caught.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (DEC-22 row 30 / B-5, 2026-12-15; a declared re-anchor): the
  // conversation's deletion confirmation also says that the video copies saved or shared outside ANDEEL are not deleted. That
  // one PROPOSED English sentence (deletion-copy.ts) alone is removed before the scan as well.
  const ISR01_S1D_DELETION = /"Videos you saved to your phone or shared outside ANDEEL can't be deleted by ANDEEL\."|UNDERSTANDING_DELETION_COPY_GATE|\b(?:create)?UnderstandingDeletion(?:Commands|Result|Send|Outcome|Target|Copy)?\b|\bunderstandingDeletionCopy\b|'\.\/understanding-deletion'|import \{ sharedCopy \} from '\.\.\/shared-world\/copy';|\bsharedCopy\(language\)\.actionUnavailable/gu;
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (contract §2.5, 2026-12-20; a declared re-anchor): the current-world
  // controller also carries the person's corrections of their topics (one retried command per confirmed act) and reads the
  // quiet notes of what ANDEEL changed on its own, both behind the server flag; their PROVISIONAL copy reuses the approved
  // Shared-world failure row by reference (the S1-D reuse above). Only these named Stage 3 identifiers are removed before the
  // scan, so any other Understanding or Shared code in this layer is still caught.
  const ISR01_S3_CORRECTIONS = /\bUnderstandingNotesOutcome\b|\bunderstandingNotes\b|\bseeUnderstandingNote\b/gu;
  // RE-ANCHORED by R3 WP3 (contract v2 D5; declared): a voice note's exchange is excluded from the typed reply's stop, by its
  // one existing neutral field. Only that comparison is removed before the scan.
  const R3_WP3_STOP = /\b(?:shown|exchange)\.voiceNote === undefined\b/gu;
  const layer = LAYER_PRODUCTION.map((file) => code(read(file)).replace(W3_01_ENTRY, '').replace(S7_02_GLYPH, '').replace(ISR01_S1D_DELETION, '').replace(ISR01_S3_CORRECTIONS, '').replace(R3_WP3_STOP, '')).join('\n').toLowerCase();
  for (const outside of ['replay', 'voice', 'microphone', 'activity', 'settings', 'understanding', 'switcher', 'shared', 'public', 'cancelturn', '/cancel']) {
    assert.equal(layer.includes(outside), false, `W1A-01 does not implement ${outside}`);
  }
  const generated = read(`${LAYER}/visual/canonical-visual.generated.ts`);
  const glyphs = generated.slice(generated.indexOf('"glyphs"'), generated.indexOf('"type"'));
  // The three W1A glyphs, plus W3-01's P2 `settings` utility glyph for the S-B entry, plus S7-02's P2 `replay` media glyph,
  // plus S7-04's Replay transport: P2's `play` / `pause` media marks.
  // S8B-03 RE-ANCHOR (contract §5.7.3): P2's `mic` (the geometry of the Call Rail port's P2_CALL_GLYPHS.mic, at 24 px and at
  // 20 px with P2's stroke for that size) and P2's utility `close`, drawn by the Voice Note slots. This layer still holds no
  // Voice code: the keys are neutral drawing names, the scan above still refuses `voice` and `microphone` here, and the
  // Voice Note logic lives in apps/mobile/src/voice-note/, handed to the surface through neutral slots.
  // S8B-06 CP3 RE-ANCHOR (G1.2): P2's `call` (the handset of the Call Rail port's P2 call glyphs), drawn by the call entry in
  // apps/mobile/src/call/. Like `mic`, the key is a neutral drawing name; the call logic lives outside this layer, and the
  // scan above still refuses `voice` and `microphone` here. Counter-test: no file of this layer draws it.
  for (const file of LAYER_PRODUCTION) assert.doesNotMatch(code(read(file)), /name="call"/u, `${file} draws no call glyph`);
  assert.deepEqual([...glyphs.matchAll(/\n {4}"(\w+)": \{/gu)].map((m) => m[1]), ['send', 'depth', 'back', 'settings', 'replay', 'play', 'pause', 'mic', 'micRecording', 'close', 'call'],
    'only the W1A glyphs, W3-01’s settings glyph, S7-02’s replay glyph, S7-04’s transport, S8B-03’s mic and close and S8B-06’s call are ported');
});

// ---------------------------------------------------------------------------------------------
// Registration and record
// ---------------------------------------------------------------------------------------------

test('the gate is registered once, and the implementation record carries the approval verbatim', () => {
  const manifest = readJson('package.json');
  assert.equal(manifest.scripts['test:w1a-01-conversation-core-contract'], 'node --test tests/w1a-01-conversation-core-contract.test.mjs');
  const workflow = read('.github/workflows/mobile-ci.yml');
  assert.equal((workflow.match(/run: npm run test:w1a-01-conversation-core-contract\b/gu) ?? []).length, 1, 'exactly one gate step');
  assert.equal((workflow.match(/'tests\/w1a-01-conversation-core-contract\.test\.mjs'/gu) ?? []).length, 1, 'exactly one trigger path');
  const record = read('docs/e2e/QANDEEL_W1A01_IMPLEMENTATION_RECORD_v1.md');
  for (const text of [...APPROVED_HISTORICAL.ar, ...APPROVED_HISTORICAL.en].filter((t) => !t.includes('${text}'))) {
    assert.ok(record.includes(text), `the implementation record must carry the approved string: ${text}`);
  }
  assert.match(record, /AUTHORIZE W1A-01 PRODUCTION INTEGRATION/u);
});
