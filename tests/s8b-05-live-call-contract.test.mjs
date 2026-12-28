import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { rebrandHistoricalCopy } from './brand-identity-migration.mjs';

// S8B-05 CP1 — the Integrated Live Call's server foundation (contract v1.2 FINAL, Part A, 05-CP1; migration 0189). This
// static contract proves, with no database and nothing sent off the machine:
//   - protocol v1 is frozen IDENTICALLY in its document and its code (path, subprotocol, messages, frame layout, limits,
//     close codes), and the CP2 - CP4 messages are answered NOT_SUPPORTED_YET, never ACKed, never sent;
//   - 0189 is forward-only, one transaction, opens no voice gate, grants no client role, is in the erasure coverage, and
//     its verifier and the synthetic live-call proof (pg and the PostgREST loop) run in CI;
//   - the live call reaches no provider in CP1: the speech sink bound is the null one, voice/call/ imports no recognizer,
//     synthesis, orchestrator, model router or engine, and nothing in it logs;
//   - call-truth is a classified route; the upgrade is the gateway's alone;
//   - the call Copy Gate is one unified gate for both stages, every row PROPOSED, and no call text reaches the phone.
// The behaviour itself is proven by verify-migration-0189, the synthetic proof and the API specs the record names.
//
// RE-ANCHORED by S8B-05 CP2 (migration 0190): PLAYOUT is applied and the server sends TURN_COMMITTED, REPLY_AUDIO and
// REPLY_END; the speech sink is the call turn engine (`voice/call-turn/`), which reaches the conversation only through its
// binding, while `voice/call/` stays provider-free; 0190 is the last migration. Each re-anchor below says what it replaced.
//
// RE-ANCHORED by S8B-05 CP4 (migration 0192): BARGE_IN and TEXT_TURN are applied, so no message is NOT_SUPPORTED_YET; 0192
// is the last migration.

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/gu, '\n');
const RECORD = 'docs/e2e/QANDEEL_S8B_05_INTEGRATED_LIVE_CALL_IMPLEMENTATION_RECORD_v1.md';
const PROTOCOL_DOC = 'docs/voice/QANDEEL_LIVE_CALL_PROTOCOL_v1.md';
const PROTOCOL = 'apps/api/src/voice/call/live-call.protocol.ts';
const CONNECTION = 'apps/api/src/voice/call/live-call.connection.ts';
const M0189 = 'database/migrations/0189_s8b_05_live_call_authority_v1.sql';
const M0190 = 'database/migrations/0190_s8b_05_live_call_spoken_turn_v1.sql';
const CALL_TURN_DIR = 'apps/api/src/voice/call-turn/';
const CALL_DIR = 'apps/api/src/voice/call/';
const codeOnly = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/gu, '$1');
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === 'node_modules' || name === 'dist') return [];
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
const files = (dir) => walk(join(root, dir)).map((p) => relative(root, p).replaceAll('\\', '/'));

/** A frozen object literal of numbers (and arrays of numbers) from the protocol source, evaluated after a charset check. */
function frozenLiteral(source, name) {
  const start = source.indexOf(`export const ${name} = Object.freeze({`);
  assert.ok(start >= 0, `${name} is declared`);
  const body = source.slice(source.indexOf('{', start) + 1, source.indexOf('\n});', start));
  const clean = codeOnly(body).replace(/\bas const\b/gu, '');
  assert.match(clean, /^[\s\w:,[\]*]+$/u, `${name} holds plain numeric expressions only`);
  return new Function(`return ({${clean}});`)();
}
const constant = (source, name) => {
  const match = new RegExp(`export const ${name}(?::[^=]+)? = ([^;]+);`, 'u').exec(source);
  assert.ok(match, `${name} is declared`);
  return match[1].trim();
};
const list = (source, name) => JSON.parse(`[${/\[([^\]]*)\]/u.exec(constant(source, name))[1].replaceAll("'", '"')}]`);

test('protocol v1 is frozen identically in its document and its code', () => {
  const code = read(PROTOCOL);
  const doc = read(PROTOCOL_DOC);
  const block = /```json qandeel-live-call-v1\n([\s\S]*?)\n```/u.exec(doc);
  assert.ok(block, 'the document carries the machine-readable statement');
  const frozen = JSON.parse(block[1]);
  assert.equal(frozen.protocol, JSON.parse(constant(code, 'LIVE_CALL_PROTOCOL').replaceAll("'", '"')));
  assert.equal(frozen.path, JSON.parse(constant(code, 'LIVE_CALL_PATH').replaceAll("'", '"')));
  assert.equal(frozen.version, Number(constant(code, 'LIVE_CALL_PROTOCOL_VERSION')));
  assert.deepEqual(frozen.clientMessages, list(code, 'CLIENT_MESSAGES'));
  assert.deepEqual(frozen.serverMessages, list(code, 'SERVER_MESSAGES'));
  assert.deepEqual(frozen.notYetSupported, list(code, 'NOT_YET_SUPPORTED').sort());
  assert.deepEqual(frozen.frame, {
    audioKind: Number(constant(code, 'AUDIO_FRAME_KIND')), replyAudioKind: Number(constant(code, 'REPLY_AUDIO_FRAME_KIND')),
    headerBytes: Number(constant(code, 'FRAME_HEADER_BYTES')), maxOpusPacketBytes: Number(constant(code, 'MAX_OPUS_PACKET_BYTES')),
    maxTextFrameBytes: Number(constant(code, 'MAX_TEXT_FRAME_BYTES')), packetMs: Number(constant(code, 'AUDIO_PACKET_MS')),
  });
  assert.deepEqual(frozen.limits, frozenLiteral(code, 'LIVE_CALL_LIMITS'));
  assert.deepEqual(frozen.close, frozenLiteral(code, 'LIVE_CALL_CLOSE'));
  assert.deepEqual(frozen.clientMessages, ['HELLO', 'AUDIO', 'PLAYOUT', 'BARGE_IN', 'TEXT_TURN', 'MUTE', 'UNMUTE', 'TOKEN_REFRESH', 'HEARTBEAT', 'END'],
    'the client messages the contract froze (05-CP1 Scope C)');
  assert.deepEqual(frozen.serverMessages, ['STATE', 'TURN_COMMITTED', 'REPLY_AUDIO', 'REPLY_END', 'REFUSED', 'CALL_ENDING', 'ACK'],
    'the server messages the contract froze (05-CP1 Scope C)');
  assert.match(doc, /^\*\*Status:\*\* FROZEN by S8B-05 CP1/mu);
  assert.match(code, /docs\/voice\/QANDEEL_LIVE_CALL_PROTOCOL_v1\.md/u, 'the code names its document');
});

// RE-ANCHORED by S8B-05 CP2 (was: CP2 - CP4 refused and never sent). PLAYOUT is applied (ACTIVE only, the highest mark,
// a violation for a chunk never sent). TURN_COMMITTED and REPLY_END are sent only by the call turn engine, through the
// connection's channel; REPLY_AUDIO is encoded by the connection alone.
// RE-ANCHORED by S8B-05 CP4 (was: BARGE_IN and TEXT_TURN refused NOT_SUPPORTED_YET, never ACKed). Both are applied while
// the call is ACTIVE: a BARGE_IN once per msgId, ACKed; a TEXT_TURN ACKed once committed (its ACK never moves lastMsgId,
// one commit per clientTurnId) or REFUSED with its reason. Nothing is NOT_SUPPORTED_YET any more.
test('every v1 client message is applied (none NOT_SUPPORTED_YET); the turn server messages come from the call turn engine alone', () => {
  const connection = codeOnly(read(CONNECTION));
  assert.doesNotMatch(connection, /NOT_YET_SUPPORTED|'NOT_SUPPORTED_YET'/u, 'the connection refuses nothing as not supported');
  assert.deepEqual(list(read(PROTOCOL), 'NOT_YET_SUPPORTED'), []);
  assert.match(connection, /case 'BARGE_IN': \{\n\s+if \(this\.phase !== 'ACTIVE'\) return this\.violation\(\);\n\s+if \(this\.repeated\(message\.msgId\)\) return;/u);
  assert.match(connection, /case 'TEXT_TURN': \{\n\s+if \(this\.phase !== 'ACTIVE'\) return this\.violation\(\);/u);
  assert.match(connection, /verdict\.kind === 'COMMITTED' \? this\.ack\(msgId, false\) : this\.send\(\{ type: 'REFUSED', reason: verdict\.reason, msgId \}\)/u,
    'a typed turn is ACKed once committed without moving lastMsgId, or refused with its reason');
  assert.match(connection, /case 'PLAYOUT': \{\n\s+if \(this\.phase !== 'ACTIVE'\) return this\.violation\(\);\n\s+if \(this\.repeated\(message\.msgId\)\) return;/u);
  assert.match(connection, /if \(verdict === 'VIOLATION'\) return this\.violation\(\);\n\s+return this\.ack\(message\.msgId\);/u);
  for (const path of files(CALL_DIR).filter((p) => !p.endsWith('.spec.ts') && !p.includes('/testing/') && p !== PROTOCOL)) {
    assert.doesNotMatch(codeOnly(read(path)), /type: '(?:TURN_COMMITTED|REPLY_END)'/u, `${path} sends no turn message itself`);
    if (path !== CONNECTION) assert.doesNotMatch(codeOnly(read(path)), /encodeReplyAudioFrame/u, `${path} encodes no reply audio`);
  }
  assert.equal((connection.match(/encodeReplyAudioFrame\(/gu) ?? []).length, 1, 'one REPLY_AUDIO encoder, under the connection\'s epoch');
  const senders = files('apps/api/src').filter((p) => !p.endsWith('.spec.ts') && !p.includes('/testing/') && p !== PROTOCOL)
    .filter((p) => /type: '(?:TURN_COMMITTED|REPLY_END)'/u.test(codeOnly(read(p))));
  assert.deepEqual(senders.sort(), [`${CALL_TURN_DIR}call-reply.ts`, `${CALL_TURN_DIR}live-call-turn.engine.ts`]);
});

test('0189 is forward-only, one transaction, opens no voice gate, grants no client role, and its proofs run in CI', () => {
  const migration = read(M0189);
  assert.equal((migration.match(/^BEGIN;$/gmu) ?? []).length, 1);
  assert.equal((migration.match(/^COMMIT;$/gmu) ?? []).length, 1);
  const code = codeOnly(migration);
  assert.doesNotMatch(code, /set_voice_launch_capability_v1\(|(?:INSERT INTO|UPDATE)\s+voice_private\.voice_launch_capability_(?:states|events)/u, 'no gate is set');
  assert.match(code, /every voice capability scope must remain DISABLED/u, 'the deploy guard refuses an open gate');
  assert.doesNotMatch(code, /GRANT [^;]*TO (?:anon|authenticated|PUBLIC)\b/u, 'no client role is granted anything');
  assert.match(code, /INSERT INTO account_erasure_private\.coverage_registry/u, 'the calls relation is in the erasure coverage');
  const migrations = readdirSync(join(root, 'database/migrations')).filter((f) => f.endsWith('.sql')).sort();
  // RE-ANCHORED by S8B-05 CP2 (was: 0189 is the last migration): CP2 adds exactly 0190 after it.
  // RE-ANCHORED by S8B-05 CP3 (was: 0190 is the last migration): CP3 adds exactly 0191 after 0190.
  // RE-ANCHORED by S8B-05 CP4 (was: 0191 is the last migration): CP4 adds exactly 0192 after 0191.
  // RE-ANCHORED by S8B-06 CP3 R3 (was: 0192 is the last migration; the Product Owner's CP3 Review R1 decision, R3 option
  // A): exactly 0193, the finished-call read, follows 0192 and nothing else does (verify-migration-0193 proves it).
  // RE-ANCHORED by INTEL-04 (was: 0193 is the last migration; QAN-BL-INTEL-04, the Product Owner's execution order): exactly
  // 0194, the Thread lifecycle relation correction, follows 0193 and nothing else does (verify-migration-0194 proves it).
  // RE-ANCHORED by S8B-07 CP1-A (was: 0194 is the last migration; the Product Owner's CP1-A authorization, a declared
  // re-anchor): exactly 0195, the original-audio source truth, follows 0194 and nothing else does (verify-migration-0195).
  // RE-ANCHORED by S8B-07 CP1-B (was: 0195 is the last migration; the Product Owner's CP1-B execution authorization, a
  // declared re-anchor): exactly 0196, the transient media authority, follows 0195 and nothing else does (verify-migration-0196).
  // RE-ANCHORED by COSMOS E-2 corrections, Slice B (was: 0196 is the last migration; the Product Owner's decision D-2 of
  // 2026-11-20, a declared re-anchor): exactly 0197, the Personal conversation catalog, follows 0196 and nothing else does
  // (verify-migration-0197).
  // RE-ANCHORED by COSMOS E-2 Slice C: 0199 (the current Personal World) follows 0198; the order before it is unchanged.
  // RE-ANCHORED by the COSMOS E-2 Reading correction (PO directive 2026-11-21): 0200 (the V2 Reading reliance gate) follows 0199.
  // RE-ANCHORED by S8B-07 RB-2 / S1 (PO authorization "RB-2/S1 ONLY", 2026-11-23): 0201 (the semantic commit instants)
  // follows 0200; the order before it is unchanged.
  // RE-ANCHORED by S8B-07 RB-2 / S3 (the PO's "RB-2 / M-2 + S3 PRODUCTION IMPLEMENTATION" authorization, 2026-11-24, CP1):
  // 0202 (the Replay historical availability read) follows 0201; the order before it is unchanged.
  // RE-ANCHORED by S8B-07 RB-2 / M-2 (the same authorization, CP2): 0203 (the live call clock marks) follows 0202.
  // RE-ANCHORED by INTEL-LIVE-01 CP1 (the PO's "INTEL-LIVE-01 — Final PO Execution Authorization", 2026-11-25, D-4): 0204 (the
  // call's provisional attention) follows 0203; the order before it is unchanged (verify-migration-0204).
  // RE-ANCHORED by INTEL-LIVE-01 CP3 (2026-11-26, D-CP3): 0205 (the Replay attention read) follows 0204.
  // RE-ANCHORED by S8B-07 CP2-A.2 CP-β.3 (2026-11-29, the PO's Q-1 – Q-5): 0206 (the export's audio) follows 0205.
  // RE-ANCHORED by S8B-07 CP2-B REPLAY-DIST-01 (the PO's "FINAL IMPLEMENTATION AUTHORIZATION", 2026-11-30; 0208 verified
  // free): exactly 0208, the distribution made true, follows 0207; the order before it is unchanged.
  // RE-ANCHORED by REPLAY-RECOVERY-01 (the Product Owner's approval of the RECOVERY-01 roadmap and of REPLAY-RECOVERY-01,
  // 2026-12-01; 0209 verified free; a declared re-anchor): exactly 0209, the source-first Replay, follows 0208; the order
  // before it is unchanged.
  // RE-ANCHORED by INTEL-RECOVERY-01 (the Product Owner's authorization, 2026-12-02; 0210 verified free; a declared
  // re-anchor): exactly 0210, the intelligence recovery, follows 0209; the order before it is unchanged.
  // RE-ANCHORED by MAP-RECOVERY-01 (the Product Owner's Final Correction & Completion Authorization, 2026-12-02: "a
  // minimal forward migration 0211 is allowed"; 0211 verified free; a declared re-anchor): exactly 0211, the topic
  // relations' owner-scoped reads, follows 0210; the order before it is unchanged.
  // RE-ANCHORED by SEMANTIC-ZOOM-RICHNESS-01 (merged; 0212 verified free) and by CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-1 rebased
  // onto it (the Product Owner's decision of 2026-12-04; a declared re-anchor): 0212, historical reliance and topic
  // conversations, follows 0211, and exactly 0213, the knowledge links, follows 0212; the order before them is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214 verified free, 2026-12-05; the Product Owner's hybrid-retrieval
  // directive of 2026-12-04; a declared re-anchor): exactly 0214, the Reading retrieval keys and embedding index, follows
  // 0213; the order before it is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0215 verified free, 2026-12-05; the Product Owner's Corrective Execution
  // directive of 2026-12-05, §3; a declared re-anchor): exactly 0215, the Adaptive Knowledge Context read, follows 0214.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (F-5, 2026-12-05; the Product Owner's Final Corrective Execution directive,
  // §7; a declared re-anchor): 0217, how each provider attempt ended, follows 0215; 0216 is reserved for pgvector (§3).
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0216, the reserved number, 2026-12-05; the Product Owner's decisions of
  // 2026-12-05: pgvector approved and required, 768 dimensions; a declared re-anchor): exactly 0216, the pgvector Reading
  // index, takes its reserved place between 0215 and 0217; the window grows by that one name (28 -> 29); the order before
  // and after it is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0218, 2026-12-05; the Product Owner's rank-only decision - no universal
  // similarity threshold; a declared re-anchor): exactly 0218, the read v4 with the rank-only meaning door, follows 0217;
  // the window grows by that one name (29 -> 30); the order before it is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0219, D-CTKL-14, 2026-12-05; the Product Owner's decision of 2026-12-04:
  // "CP-2, with the E-C client integration"; a declared re-anchor): exactly 0219, the topic knowledge read v2 with its
  // formation keyset cursor, follows 0218; the window grows by that one name (30 -> 31); the order before it is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0220, the Analysis Execution Architecture correction, 2026-12-05; a
  // declared re-anchor): exactly 0220 - the post-response write lease, the readiness read and the housekeeping that opens the
  // capture only when it writes - follows 0219; 0191's functions are unchanged; the window grows by that one name
  // (31 -> 32); the order before it is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221, Durable Semantic Recovery, QAN-BL-INTEL-13, 2026-12-05; a declared
  // re-anchor): exactly 0221 - call-less EXCHANGE items in voice_private.call_analysis_queue, run by the existing call analysis
  // worker through the same establishment - follows 0220; the head, claim, settle and deferral of 0191/0210 are forward-
  // replaced NULL-safe; the window grows by that one name (32 -> 33); the order before it is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0222, Addendum D exact-input revalidation, QAN-BL-INTEL-13, 2026-12-05; a
  // declared re-anchor): exactly 0222 - the v2 half and FINAL coordinators that revalidate exactly current_sp and the world
  // Thread identity version, v1 revoked from every role; 0220's short write lease retired before shipping - follows 0221;
  // the window grows by that one name (33 -> 34); the order before it is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0223, capture source order, QAN-BL-INTEL-13, 2026-12-05; a declared
  // re-anchor): exactly 0223 - the post-response capture may act on a Memory, and the known-memories read offers it, only when
  // the Memory's origin precedes the capture's source turn in the person's source-event order (never its acquisition time) -
  // follows 0222; 0191's functions are unchanged; the window grows by that one name (34 -> 35); the order before it is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (Task 6 workstream B, 2026-12-06; a declared re-anchor): exactly 0225 - an
  // unpaid PARKED analysis item resumes at the first probe after an outage (0221's settlement forward-replaced, its policy
  // unchanged) - and exactly 0226 - the analysis commit fenced by the claim token, the claim's heartbeat, a written exchange
  // committed only at the head of its session's order (0222's v2 wrapped, never edited) - follow 0223 (0224, 0227 and 0228 are
  // other workstreams' numbers, absent on this branch); the window grows by those two names (35 -> 37); the order
  // before them is unchanged.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (Task 6 final consolidated completion, 2026-12-06; a declared re-anchor): the
  // integrated branch carries 0224 (after 0223), 0227 and 0228 as well; the window grows by those three names (37 -> 40).
  // RE-ANCHORED by the TASK 6 Final Product Outcome Correction (2026-12-06; a declared re-anchor): 0229, 0230, 0231 follow 0228.
  // RE-ANCHORED by RECOVERY-01 Task 8 (2026-12-07; a declared re-anchor): exactly 0232, the dynamic vocal performance channel,
  // follows 0231; the window grows by that one name (43 -> 44).
  // RE-ANCHORED by RECOVERY-01 Task 9 (2026-12-07; a declared re-anchor): exactly 0233, the capability availability and the
  // reply intents ledger, follows 0232; the window grows by that one name (44 -> 45).
  // RE-ANCHORED by RECOVERY-01 Task 11 (2026-12-12; a declared re-anchor): exactly 0234, the permanent voice messages,
  // follows 0233; the window grows by that one name (45 -> 46).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (cognitive consent foundation, 2026-12-14; a declared re-anchor): exactly
  // 0235 follows 0234; the window grows by that one name (46 -> 47).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (immediate-exclusion fences, 2026-12-15; a declared re-anchor): exactly
  // 0236 follows 0235; the window grows by that one name (47 -> 48).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (erasure, 2026-12-15; a declared re-anchor): exactly
  // 0237 follows 0236; the window grows by that one name (48 -> 49).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (evidence & ownership, 2026-12-15; a declared re-anchor): exactly
  // 0238 follows 0237; the window grows by that one name (49 -> 50).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (unit hearing confidence, 2026-12-15; a declared re-anchor): exactly
  // 0239 follows 0238; the window grows by that one name (50 -> 51).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (episodes, 2026-12-15; a declared re-anchor): exactly
  // 0240 follows 0239; the window grows by that one name (51 -> 52).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (activation hold, 2026-12-15; a declared re-anchor): exactly
  // 0241 follows 0240; the window grows by that one name (52 -> 53).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (revision ledger, 2026-12-15; a declared re-anchor): exactly
  // 0242 follows 0241; the window grows by that one name (53 -> 54).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (unified retrieval, 2026-12-15; a declared re-anchor): exactly
  // 0243 follows 0242; the window grows by that one name (54 -> 55).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (person commands, 2026-12-15; a declared re-anchor): exactly
  // 0244 follows 0243; the window grows by that one name (55 -> 56).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (episode silence 5 min, 2026-12-15; a declared re-anchor): exactly
  // 0245 follows 0244; the window grows by that one name (56 -> 57).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (Replay and recording reach, 2026-12-15; a declared re-anchor): exactly
  // 0246 follows 0245; the window grows by that one name (57 -> 58).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (person deletion routes, 2026-12-15; a declared re-anchor): exactly
  // 0247 follows 0246; the window grows by that one name (58 -> 59).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (erasure re-arm after a call, 2026-12-15; a declared re-anchor): exactly
  // 0248 follows 0247; the window grows by that one name (59 -> 60).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (FORGET atomicity, 2026-12-15; a declared re-anchor): exactly
  // 0249 follows 0248; the window grows by that one name (60 -> 61).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (consent surface, 2026-12-15; a declared re-anchor): exactly
  // 0250 follows 0249; the window grows by that one name (61 -> 62).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (unified retrieval consumer, 2026-12-15; a declared re-anchor): exactly
  // 0251 follows 0250; the window grows by that one name (62 -> 63).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (HELD semantics, 2026-12-15; a declared re-anchor): exactly
  // 0252 follows 0251; the window grows by that one name (63 -> 64).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (revision readers, 2026-12-15; a declared re-anchor): exactly
  // 0253 follows 0252; the window grows by that one name (64 -> 65).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (public Replay erasure, 2026-12-15; a declared re-anchor): exactly
  // 0254 follows 0253; the window grows by that one name (65 -> 66).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (sensitive inference, 2026-12-15; a declared re-anchor): exactly
  // 0255 follows 0254; the window grows by that one name (66 -> 67).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (knowledge identity, 2026-12-15; a declared re-anchor): exactly
  // 0256 follows 0255; the window grows by that one name (67 -> 68).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (provider binding, 2026-12-15; a declared re-anchor): exactly
  // 0257 follows 0256; the window grows by that one name (68 -> 69).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (HELD complete, 2026-12-15; a declared re-anchor): exactly
  // 0258 follows 0257; the window grows by that one name (69 -> 70).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (set-based bar, 2026-12-15; a declared re-anchor): exactly
  // 0259 follows 0258; the window grows by that one name (70 -> 71).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (provider refusal, 2026-12-15; a declared re-anchor): exactly
  // 0260 follows 0259; the window grows by that one name (71 -> 72).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (voice consent V5, 2026-12-15; a declared re-anchor): exactly
  // 0261 follows 0260; the window grows by that one name (72 -> 73).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (derived bar and reviewed repair, 2026-12-15; a declared re-anchor): exactly
  // 0262 follows 0261; the window grows by that one name (73 -> 74).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (topic derived bar, 2026-12-15; a declared re-anchor): exactly
  // 0263 follows 0262; the window grows by that one name (74 -> 75).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (resume consent, 2026-12-15; a declared re-anchor): exactly
  // 0264 follows 0263; the window grows by that one name (75 -> 76).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (provider disclosures, 2026-12-15; a declared re-anchor): exactly
  // 0265 follows 0264; the window grows by that one name (76 -> 77).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (projection direct path, 2026-12-15; a declared re-anchor): exactly
  // 0266 follows 0265; the window grows by that one name (77 -> 78).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (disclosure erasure coverage, 2026-12-15; a declared re-anchor): exactly
  // 0267 follows 0266; the window grows by that one name (78 -> 79).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 device round (discard controlled outcome, 2026-12-17; a declared
  // re-anchor): exactly 0268 follows 0267; the window grows by that one name (79 -> 80). RE-ANCHORED again by its Stage 1
  // closure (provider disclosure install, 2026-12-17; declared): exactly 0269 follows 0268 (80 -> 81). RE-ANCHORED again by its ARC 1 Stage 2 (interpretation writer, 2026-12-17; declared): exactly 0270 follows 0269 (81 -> 82). RE-ANCHORED again by its ARC 1 Stage 2 (consolidation and reconciliation, 2026-12-17; declared): exactly 0271 follows 0270 (82 -> 83). RE-ANCHORED again by its ARC 1 Stage 2 (corrective completion, 2026-12-18; declared): exactly 0272 follows 0271 (83 -> 84). RE-ANCHORED again by its ARC 1 Stage 2 (owner-table read bar, 2026-12-18; declared): exactly 0273 follows 0272 (84 -> 85).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 targeted semantic correction (2026-12-18; a declared re-anchor):
  // exactly 0274 (discovery correction), 0275 (reconciliation reconsideration) and 0276 (conversation-deletion measurement
  // erasure) follow 0273; the window grows by those three names (85 -> 88).
  // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (2026-12-19; declared): 0279 and 0280 follow 0278 (90 -> 92).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (2026-12-20; declared): 0281 (the act writer) and 0282 (the person's
  // corrections) follow 0280 (92 -> 94).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (PO findings F-1 / F-2, 2026-12-20; declared): 0283 (STEWARDSHIP's
  // consent lineage) and 0284 (stewardship's topic vectors) follow 0282 (94 -> 96).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (lanes G and F3, 2026-12-20; declared, reconciled by the integration
  // owner): 0285 (the stewardship world read's bar) and 0286 (stewardship's consideration memory) follow 0284 (96 -> 98).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 lane C (2026-12-21; declared, contract §7 amendment 11): exactly 0287
  // (a reconciliation may establish the topic a label-only live reading named) follows 0286 (98 -> 99).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4 (2026-12-22; declared): exactly 0288 and 0289 follow 0287 (99 -> 101).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4, Knowledge Integrity (2026-12-22; declared): exactly 0290 follows 0289 (101 -> 102).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (2026-12-23; declared): 0291, 0292 and 0293 follow 0290 (102 -> 105).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (QAN-BL-INTEL-43, 2026-12-23; declared): exactly 0294 follows 0293 (105 -> 106).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (Checkpoint A correction, 2026-12-23; declared): exactly 0295 follows 0294 (106 -> 107).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 Step 1 (2026-12-23; declared): exactly 0296 follows 0295 (107 -> 108).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 6B (2026-12-25; declared): exactly 0308 (what Luna means to come back about) and
  // 0309 (the opening message) follow 0307; the window grows by those two names (119 -> 121).
  // RE-ANCHORED by QAN-BL-INTEL-49 (2026-12-25; declared): exactly 0310 (a confirmed forgetting reaches what is stored) follows 0309 (121 -> 122).
  // RE-ANCHORED by ISR-01 Stage 7 and QAN-BL-INTEL-52 (2026-12-26; declared): 0311 (what changed stays known) and 0312 (ordinary speech) follow 0310 (122 -> 124).
  // RE-ANCHORED by QAN-BL-INTEL-47 (2026-12-26; declared): 0313 (the names of what was forgotten) follows 0312 (124 -> 125).
  // RE-ANCHORED by ISR-01 Stage 7, the refinement (2026-12-26; declared): 0314 follows 0313 (125 -> 126).
  // RE-ANCHORED by ISR-01, the final focused package (2026-12-27; declared): 0315 follows 0314 (126 -> 127).
  // RE-ANCHORED by Protection & Memory Control (2026-12-28; declared): 0316 follows 0315 (127 -> 128); 0317 follows 0316 (128 -> 129); 0318 follows 0317 (129 -> 130); 0319 follows 0318 (130 -> 131); 0320 follows 0319 (131 -> 132); 0321 follows 0320 (132 -> 133); 0322 follows 0321 (133 -> 134); 0323 follows 0322 (134 -> 135); 0324 follows 0323 (135 -> 136).
  assert.deepEqual(migrations.slice(-136), ['0189_s8b_05_live_call_authority_v1.sql', '0190_s8b_05_live_call_spoken_turn_v1.sql',
    '0191_s8b_05_live_call_ordered_halves_v1.sql', '0192_s8b_05_live_call_barge_in_text_turn_v1.sql',
    '0193_s8b_06_session_finished_calls_read_v1.sql', '0194_intel_04_lifecycle_relation_at_binding_sp_v1.sql',
    '0195_s8b_07_replay_original_audio_source_truth_v1.sql', '0196_s8b_07_transient_media_v1.sql',
    '0197_cosmos_e2_conversation_catalog_v1.sql', '0198_cosmos_e2_thread_names_v1.sql', '0199_cosmos_e2_current_personal_world_v1.sql',
    '0200_cosmos_e2_reading_reliance_gate_v1.sql', '0201_s8b_07_semantic_commit_instants_v1.sql',
    '0202_s8b_07_replay_historical_availability_v1.sql', '0203_s8b_07_live_call_clock_marks_v1.sql',
    '0204_intel_live_01_call_attention_v1.sql', '0205_intel_live_01_replay_attention_read_v1.sql', '0206_s8b_07_replay_export_audio_v1.sql',
    // RE-ANCHORED by S8B-07 CP2-B (2026-11-30, 0207 verified free): exactly 0207, the video's delivery, follows 0206.
    '0207_s8b_07_replay_distribution_delivery_v1.sql', '0208_s8b_07_replay_dist_01_v1.sql',
    '0209_replay_recovery_01_source_first_v1.sql', '0210_intel_recovery_01_v1.sql', '0211_map_recovery_01_v1.sql',
    '0212_semantic_zoom_richness_01_v1.sql',
    '0213_cross_topic_knowledge_links_01_v1.sql', '0214_cross_topic_knowledge_links_01_semantic_retrieval_v1.sql', '0215_cross_topic_knowledge_links_01_adaptive_knowledge_context_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0216 ...): the pgvector Reading index, at 768 dimensions.
    '0216_cross_topic_knowledge_links_01_pgvector_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (F-5, 2026-12-05): 0217 records how each provider attempt ended.
    '0217_cross_topic_knowledge_links_01_provider_call_termination_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0218, 2026-12-05): the read v4, the rank-only meaning door.
    '0218_cross_topic_knowledge_links_01_rank_only_meaning_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0219, D-CTKL-14): the topic knowledge read v2, the formation keyset cursor.
    '0219_cross_topic_knowledge_links_01_thread_knowledge_keyset_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0220): the Analysis Execution Architecture correction.
    '0220_cross_topic_knowledge_links_01_analysis_execution_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221): Durable Semantic Recovery.
    '0221_cross_topic_knowledge_links_01_durable_semantic_recovery_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0222): Addendum D, exact-input revalidation.
    '0222_cross_topic_knowledge_links_01_exact_input_revalidation_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0223): the capture source order.
    '0223_cross_topic_knowledge_links_01_capture_source_order_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0224, Task 6 A): fenced bounded recovery of an interrupted post-response effect.
    '0224_cross_topic_knowledge_links_01_fenced_effect_recovery_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0225, Task 6 B4): the unpaid PARKED backoff.
    '0225_cross_topic_knowledge_links_01_parked_unpaid_backoff_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0226, Task 6 B follow-up): the claim fence, heartbeat and head of order.
    '0226_cross_topic_knowledge_links_01_analysis_claim_fence_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0227, Task 6 C): the adaptive meaning supply (get_my_reading_context_v5).
    '0227_cross_topic_knowledge_links_01_adaptive_meaning_supply_v1.sql',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0228, Task 6 D, CANDIDATE): memory compound coverage and the corrected label.
    '0228_cross_topic_knowledge_links_01_memory_compound_and_correction_label_v1.sql', '0229_cross_topic_knowledge_links_01_memory_integrity_residuals_v1.sql', '0230_cross_topic_knowledge_links_01_automatic_recovery_redrive_v1.sql', '0231_cross_topic_knowledge_links_01_unpaid_probe_attempt_refund_v1.sql',
    '0232_voice_recovery_01_task_08_dynamic_vocal_performance_v1.sql',
    '0233_recovery_01_task_09_identity_capabilities_adaptation_v1.sql', '0234_recovery_01_task_11_permanent_voice_messages_v1.sql', '0235_intel_semantic_review_01_cognitive_consent_foundation_v1.sql', '0236_intel_semantic_review_01_immediate_exclusion_fences_v1.sql', '0237_intel_semantic_review_01_erasure_v1.sql', '0238_intel_semantic_review_01_evidence_ownership_v1.sql', '0239_intel_semantic_review_01_unit_hearing_confidence_v1.sql', '0240_intel_semantic_review_01_episodes_v1.sql', '0241_intel_semantic_review_01_activation_hold_v1.sql', '0242_intel_semantic_review_01_revision_ledger_v1.sql', '0243_intel_semantic_review_01_unified_retrieval_v1.sql', '0244_intel_semantic_review_01_person_commands_v1.sql', '0245_intel_semantic_review_01_episode_silence_5min_v1.sql', '0246_intel_semantic_review_01_replay_recording_erasure_v1.sql', '0247_intel_semantic_review_01_person_deletion_routes_v1.sql', '0248_intel_semantic_review_01_erasure_rearm_after_call_v1.sql', '0249_intel_semantic_review_01_forget_atomicity_v1.sql', '0250_intel_semantic_review_01_consent_surface_v1.sql', '0251_intel_semantic_review_01_retrieval_consumer_v1.sql', '0252_intel_semantic_review_01_held_semantics_v1.sql', '0253_intel_semantic_review_01_revision_readers_v1.sql', '0254_intel_semantic_review_01_replay_public_erasure_v1.sql', '0255_intel_semantic_review_01_sensitive_inference_v1.sql', '0256_intel_semantic_review_01_knowledge_identity_v1.sql', '0257_intel_semantic_review_01_provider_binding_v1.sql', '0258_intel_semantic_review_01_held_semantics_complete_v1.sql', '0259_intel_semantic_review_01_set_based_bar_v1.sql', '0260_intel_semantic_review_01_provider_refusal_classification_v1.sql', '0261_intel_semantic_review_01_voice_consent_v5_v1.sql', '0262_intel_semantic_review_01_derived_bar_held_repair_v1.sql', '0263_intel_semantic_review_01_topic_derived_bar_v1.sql', '0264_intel_semantic_review_01_resume_consent_v1.sql', '0265_intel_semantic_review_01_provider_disclosures_v1.sql', '0266_intel_semantic_review_01_projection_direct_path_v1.sql', '0267_intel_semantic_review_01_disclosure_erasure_coverage_v1.sql', '0268_intel_semantic_review_01_discard_controlled_outcome_v1.sql', '0269_intel_semantic_review_01_provider_disclosure_install_v1.sql', '0270_intel_semantic_review_01_interpretation_writer_v1.sql', '0271_intel_semantic_review_01_consolidation_reconciliation_v1.sql', '0272_intel_semantic_review_01_stage2_corrective_v1.sql', '0273_intel_semantic_review_01_owner_table_bar_v1.sql',
    '0274_intel_semantic_review_01_stage2_discovery_correction_v1.sql', '0275_intel_semantic_review_01_reconciliation_reconsideration_v1.sql',
    '0276_intel_semantic_review_01_conversation_deletion_measurement_erasure_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 semantic completion (2026-12-18; declared): exactly 0277 (one read function) follows 0276.
      '0277_intel_semantic_review_01_stage2_semantic_completion_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 focused completion (2026-12-18; declared): exactly 0278 follows 0277.
      '0278_intel_semantic_review_01_stage2_focused_completion_v1.sql',
      // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (2026-12-19; declared): exactly 0279 follows 0278, and 0280 follows 0279.
      '0279_andeel_identity_db_rename_v1.sql', '0280_andeel_identity_brand_consent_versions_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (2026-12-20; declared): exactly 0281 (the act writer) follows 0280,
      // and 0282 (the person's corrections) follows 0281.
      '0281_intel_semantic_review_01_stewardship_acts_v1.sql', '0282_intel_semantic_review_01_person_corrections_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (2026-12-20; declared): exactly 0283 (STEWARDSHIP's consent
      // lineage, PO finding F-1) and 0284 (the topic vectors, PO finding F-2) follow 0282.
      '0283_intel_semantic_review_01_stewardship_consent_lineage_v1.sql',
      '0284_intel_semantic_review_01_topic_vectors_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (lane G, 2026-12-20; declared): exactly 0285 (the stewardship world
      // read withholds every barred subject) follows 0284.
      '0285_intel_semantic_review_01_stewardship_world_bar_v1.sql',
      // RE-ANCHORED by lane F3 (2026-12-20; declared): exactly 0286 (stewardship's consideration memory) follows 0285.
      '0286_intel_semantic_review_01_stewardship_considerations_v1.sql',
      // RE-ANCHORED by lane C (2026-12-21; declared): exactly 0287 follows 0286.
      '0287_intel_semantic_review_01_reconciliation_label_only_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4 (2026-12-22; declared): exactly 0288 (knowledge formation)
      // follows 0287 and exactly 0289 (knowledge organization) follows 0288.
      '0288_intel_semantic_review_01_knowledge_formation_v1.sql',
      '0289_intel_semantic_review_01_knowledge_organization_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4, Knowledge Integrity (2026-12-22; declared): exactly 0290
      // (knowledge provenance) follows 0289.
      '0290_intel_semantic_review_01_knowledge_provenance_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (2026-12-23; declared): exactly 0291 (knowledge formation without
      // the removed limits), 0292 (the Personal reply's knowledge read) and 0293 (the reply's continuity) follow 0290.
      '0291_intel_semantic_review_01_stage5_knowledge_formation_v1.sql',
      '0292_intel_semantic_review_01_personal_reply_knowledge_v1.sql',
      '0293_intel_semantic_review_01_reply_continuity_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (QAN-BL-INTEL-43, 2026-12-23; declared): exactly 0294 follows 0293.
      '0294_intel_semantic_review_01_write_fence_cost_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (Checkpoint A correction, 2026-12-23; declared): exactly 0295 follows 0294.
      '0295_intel_semantic_review_01_correction_not_lost_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 Step 1 (2026-12-23; declared): exactly 0296 follows 0295.
      '0296_intel_semantic_review_01_lean_reply_knowledge_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 Steps 2 and 3 (the Product Owner's implementation authorization, 2026-12-23; declared): exactly
      // 0297 (withheld words), 0298 (what a reading changes), 0299 (the reflection) and 0300 (the living supply) follow 0296.
      '0297_intel_semantic_review_01_withheld_words_v1.sql',
      '0298_intel_semantic_review_01_reading_updates_v1.sql',
      '0299_intel_semantic_review_01_reflection_v1.sql',
      '0300_intel_semantic_review_01_living_supply_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (the Product Owner's targeted protection correction, 2026-12-24; declared): exactly 0301 follows 0300.
      '0301_intel_semantic_review_01_forgotten_evidence_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (the Product Owner's final focused correction, 2026-12-24; declared): exactly 0302 follows 0301.
      '0302_intel_semantic_review_01_heard_words_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 6A (2026-12-24; declared): exactly 0303 and 0304 follow 0302.
      '0303_intel_semantic_review_01_changes_integrity_v1.sql',
      '0304_intel_semantic_review_01_one_path_v1.sql',
      '0305_intel_semantic_review_01_lasting_knowledge_v1.sql',
      '0306_intel_semantic_review_01_matter_of_its_own_v1.sql',
      '0307_intel_semantic_review_01_forgotten_support_v1.sql',
      '0308_intel_semantic_review_01_initiatives_v1.sql', '0309_intel_semantic_review_01_opening_message_v1.sql', '0310_intel_semantic_review_01_forgotten_knowledge_v1.sql', '0311_intel_semantic_review_01_growth_v1.sql', '0312_intel_semantic_review_01_ordinary_speech_v1.sql', '0313_intel_semantic_review_01_names_forgotten_v1.sql', '0314_intel_semantic_review_01_understanding_grows_v1.sql',
      // RE-ANCHORED by ISR-01, the final focused package (2026-12-27; declared): 0315 follows 0314.
      '0315_intel_semantic_review_01_shared_corrections_v1.sql',
      '0316_protection_memory_control_erasure_fair_share_v1.sql', '0317_protection_memory_control_supply_and_sending_v1.sql', '0318_protection_memory_control_own_view_v1.sql',
      '0319_protection_memory_control_held_knowledge_v1.sql', '0320_protection_memory_control_natural_answers_v1.sql',
      '0321_protection_memory_control_direct_correction_v1.sql',
      '0322_protection_memory_control_older_knowledge_review_v1.sql', '0323_protection_memory_control_leaving_boundary_v1.sql',
      '0324_protection_memory_control_unread_messages_v1.sql'],
  'CP2 adds exactly 0190 after 0189, CP3 exactly 0191 after 0190, CP4 exactly 0192 after 0191, S8B-06 CP3 R3 exactly 0193 after 0192, INTEL-04 exactly 0194 after 0193, S8B-07 CP1-A exactly 0195 after 0194, S8B-07 CP1-B exactly 0196 after 0195, COSMOS E-2 Slice B exactly 0197 after 0196');
  const scripts = JSON.parse(read('package.json')).scripts;
  assert.equal(scripts['verify:live-call-authority:integration'], 'node --env-file-if-exists=.env database/verify-migration-0189.mjs');
  assert.equal(scripts['prove:live-call-synthetic:integration'],
    'node --env-file-if-exists=.env node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.scripts.json apps/api/scripts/s8b-05-live-call-synthetic-proof.ts');
  assert.equal(scripts['test:s8b-05-live-call-contract'], 'node --test tests/s8b-05-live-call-contract.test.mjs');
  const ci = read('.github/workflows/api-ci.yml');
  const at = (needle) => { const i = ci.indexOf(needle); assert.ok(i >= 0, `CI runs ${needle}`); return i; };
  assert.ok(at('npm run verify:fast-voice-path:integration') < at('run: npm run verify:live-call-authority:integration'), '0189 is verified after 0188');
  assert.ok(at('run: npm run verify:live-call-authority:integration') < at('run: npm run prove:live-call-synthetic:integration'));
  assert.match(ci, /POSTGREST_VERSION="\$version" npm run --silent prove:live-call-synthetic:integration/u, 'the synthetic proof runs through every PostgREST version');
  assert.match(ci, /run: npm run test:s8b-05-live-call-contract/u);
  assert.match(read('apps/api/scripts/s8b-05-live-call-synthetic-proof.ts'), /S8B05_PROOF_REFUSED: DATABASE_URL must name a loopback throwaway database/u,
    'the proof refuses any database but a loopback one');
});

// RE-ANCHORED by S8B-05 CP2 (was: the null speech sink is bound). The sink is the call turn engine; voice/call/ still imports
// no recognizer, synthesis, orchestrator, router or engine and logs nothing. The engine itself (voice/call-turn/) reaches the
// conversation only through LiveCallConversationBinding: it imports no model router, DeepSeek or orchestrator, and logs
// nothing. The call's recognizer is bound on the server key alone, never on VOICE_NOTE_LIVE_TRANSCRIPT.
test('voice/call/ stays provider-free: the speech sink is the call turn engine, which reaches the conversation through its binding alone', () => {
  const module = read('apps/api/src/voice/voice.module.ts');
  assert.match(module, /    LiveCallTurnEngine,\n    \{ provide: LIVE_CALL_SPEECH_SINK, useExisting: LiveCallTurnEngine \},/u, 'CP2 binds the call turn engine');
  assert.doesNotMatch(codeOnly(module), /useValue: NULL_LIVE_CALL_SPEECH_SINK/u);
  assert.match(module, /provide: LIVE_CALL_RECOGNITION,\n\s+useFactory: \(\): RealtimeRecognition \| null => \{\n\s+const config = loadSpeechmaticsRealtimeConfig\(\);\n\s+return config\.apiKey \? new SpeechmaticsRealtimeAdapter/u, 'the call recognizer needs the server key alone');
  for (const path of files(CALL_TURN_DIR)) {
    const text = read(path);
    assert.doesNotMatch(text, /from '[./]*(?:conversation\/conversation|model-router|deepseek|ai-gateway|analysis)/u, `${path} imports no orchestrator, router or engine`);
    assert.doesNotMatch(text, /from '[^']*\/(?:speechmatics|vertex-speech)\//u, `${path} imports no provider adapter`);
    if (path.endsWith('.spec.ts') || path.includes('/testing/')) continue;
    assert.doesNotMatch(codeOnly(text), /\bLogger\b|console\.|process\.stdout|process\.stderr|process\.env/u, `${path} logs nothing and reads no environment`);
  }
  assert.match(module, /\{ provide: LIVE_CALL_STORE, useClass: LiveCallRepository \}/u);
  for (const path of files(CALL_DIR)) {
    const text = read(path);
    assert.doesNotMatch(text, /from '\.\.\/(?:\.\.\/)?(?:speechmatics|vertex-speech|live-note|live-reply|listen)\//u, `${path} imports no voice provider path`);
    assert.doesNotMatch(text, /from '[./]*(?:conversation\/conversation|model-router|deepseek|ai-gateway|memory|analysis|ai-usage)/u, `${path} imports no orchestrator, router or engine`);
    if (path.endsWith('.spec.ts') || path.includes('/testing/')) continue;
    assert.doesNotMatch(codeOnly(text), /\bLogger\b|console\.|process\.stdout|process\.stderr/u, `${path} logs nothing`);
  }
  assert.match(read(`${CALL_DIR}live-call-speech.port.ts`), /CP2 binds the call turn engine/u);
});

test('0190 is forward-only, one transaction, opens no voice gate, grants the client role only its owner reads, and its proofs run in CI', () => {
  const migration = read(M0190);
  assert.equal((migration.match(/^BEGIN;$/gmu) ?? []).length, 1);
  assert.equal((migration.match(/^COMMIT;$/gmu) ?? []).length, 1);
  const code = codeOnly(migration);
  assert.doesNotMatch(code, /set_voice_launch_capability_v1\(|(?:INSERT INTO|UPDATE)\s+voice_private\.voice_launch_capability_(?:states|events)/u, 'no gate is set');
  assert.doesNotMatch(code, /GRANT [^;]*TO (?:anon|PUBLIC)\b/u, 'nothing is granted to anon or PUBLIC');
  assert.deepEqual([...code.matchAll(/GRANT ([A-Z]+)[^;]* TO authenticated/gu)].map((m) => m[1]).sort(), ['EXECUTE', 'SELECT'], 'authenticated: the RLS read of its call turns and the invoker reads only');
  assert.match(code, /INSERT INTO account_erasure_private\.coverage_registry/u, 'the new relations are in the erasure coverage');
  const scripts = JSON.parse(read('package.json')).scripts;
  assert.equal(scripts['verify:live-call-spoken-turn:integration'], 'node --env-file-if-exists=.env database/verify-migration-0190.mjs');
  const ci = read('.github/workflows/api-ci.yml');
  const at = (needle) => { const i = ci.indexOf(needle); assert.ok(i >= 0, `CI runs ${needle}`); return i; };
  assert.ok(at('run: npm run verify:live-call-authority:integration') < at('run: npm run verify:live-call-spoken-turn:integration'), '0190 is verified after 0189');
  // The CP2 synthetic spoken turn: in the PostgreSQL job after the CP1 proof, and over the wire on the oldest and newest
  // PostgREST lines (single-call mode); never pointed at anything but a loopback throwaway database.
  assert.equal(scripts['prove:live-call-spoken-turn-synthetic:integration'],
    'node --env-file-if-exists=.env node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.scripts.json apps/api/scripts/s8b-05-cp2-spoken-turn-synthetic-proof.ts');
  assert.ok(at('run: npm run prove:live-call-synthetic:integration') < at('run: npm run prove:live-call-spoken-turn-synthetic:integration'), 'CP2 proof after the CP1 proof');
  assert.ok(ci.includes('if [ "$version" = "v12.2.9" ] || [ "$version" = "v16.4" ]; then\n'
    + '              S8B05_CP2_PROOF_SINGLE_CALL=1 POSTGREST_VERSION="$version" npm run --silent prove:live-call-spoken-turn-synthetic:integration'),
  'the CP2 proof over the wire, on the oldest and the newest PostgREST line');
  const proof = read('apps/api/scripts/s8b-05-cp2-spoken-turn-synthetic-proof.ts');
  assert.match(proof, /S8B05_CP2_PROOF_REFUSED: DATABASE_URL must name a loopback throwaway database/u);
  assert.doesNotMatch(codeOnly(proof), /api\.deepseek\.com|speechmatics\.com|googleapis\.com|aiplatform/u, 'the proof reaches no provider');
});

test('call-truth is a classified, guarded, private route; the upgrade is the gateway\'s own', () => {
  assert.match(read('apps/api/src/http-security/route-rate-limit.census.ts'), /'GET \/voice\/calls\/truth': 'AUTHENTICATED',/u);
  const controller = read(`${CALL_DIR}live-call-truth.controller.ts`);
  assert.match(controller, /@UseGuards\(SupabaseAuthGuard\)/u);
  assert.match(controller, /@Header\('Cache-Control', 'no-store, private'\)/u);
  const gateway = codeOnly(read(`${CALL_DIR}gateway/live-call.gateway.ts`));
  assert.match(gateway, /if \(request\.url !== LIVE_CALL_PATH\) return refuse\(socket, 404, 'NOT_FOUND'\);/u, 'any other upgrade path, or a query, is 404');
  assert.match(gateway, /this\.auth\.authenticate\(header\(request, 'authorization'\)\)/u, 'the same Supabase check as every guarded route');
  assert.doesNotMatch(gateway, /x-forwarded-for|x-real-ip/iu, 'no forwarded header is read by hand');
  assert.match(gateway, /rateLimitTrackerOf\(this\.requestView\(request, socket\)\)/u, 'the HTTP throttler\'s own tracker keys the upgrade rate');
});

test('the call Copy Gate is one gate for both stages, every row PROPOSED, and no call text reaches the phone in CP1', () => {
  const record = read(RECORD);
  // RE-ANCHORED by S8B-05 CP2 (was: CP1 under review): CP1 merged (PR #374); the record states CP2 under review, not closed.
  // RE-ANCHORED by S8B-05 CP3 (was: CP2 under review): CP2 merged (PR #375); the record states CP3 under review, not closed.
  // RE-ANCHORED by S8B-05 CP4 (was: CP3 under review): CP3 merged (PR #377); CP4 is S8B-05's closing change, and the record
  // states S8B-05 closed and ready for the Product Owner's merge decision (BG-09): not merged, gates closed, #34 not met.
  assert.match(record, /^\*\*Status:\*\* `S8B-05 CLOSED \/ READY FOR THE PRODUCT OWNER'S MERGE DECISION \(2026-11-03, the CP4 closing change; §12\)/mu);
  assert.match(record, /NOT MERGED \(MERGE ONLY ON THE PRODUCT OWNER'S EXPLICIT «ادمج»\) — #34 NOT MET UNDER SHIPPED, OWNED BY GCR-01-A — MIGRATIONS 0189 – 0192 NOT HOSTED — ALL FOUR VOICE GATES DISABLED/u);
  assert.doesNotMatch(record.slice(0, record.indexOf('## 0.')), /^\*\*(?:Checkpoint|Status):\*\*[^\n]*UNDER REVIEW/mu, 'no current banner is a review banner');
  assert.match(record, /### 12\.8 Backlog \(BG-08\) — the closing change/u);
  const rows = record.split('\n').filter((line) => /^\| (?:LC|LCE)-\d{2} \|/u.test(line));
  assert.ok(rows.length >= 30, 'the unified gate lists the existing and the new call rows');
  for (const row of rows) assert.match(row, /^\| (?:LC|LCE)-\d{2} \| PROPOSED \|/u, `${row.slice(0, 12)} is PROPOSED`);
  const ids = rows.map((row) => row.split('|')[1].trim());
  assert.equal(new Set(ids).size, ids.length, 'every row id is unique');
  const mobile = files('apps/mobile/src').filter((p) => /\.(?:ts|tsx)$/u.test(p));
  // S8B-06 CP1 (D-05-05) adds the phone's native engine and protocol client under src/voice-call/ — no surface and no
  // call text: no component outside its device proof, and the protocol named inside that layer only.
  const call = mobile.filter((p) => p.includes('voice-call/') && !/\/__(?:validation|tests|fixtures)__\//u.test(p));
  assert.ok(call.every((p) => p.endsWith('.ts')), 'no call surface on the phone');
  // RE-ANCHORED by S8B-06 CP2 (was: no call copy anywhere on the phone, CP1's boundary): CP2's order puts the native call
  // surface's words on the phone (the CallStyle notification and its T-5 / T-1 lines, the CallKit name). They live in ONE
  // file; every row there is this record's row character for character and still PROPOSED (no Copy Gate approval); every
  // other file still carries no call copy and no call text.
  const COPY_FILE = 'apps/mobile/src/voice-call/live-call-copy.ts';
  const gateRows = new Map(rows.map((row) => row.split('|').map((cell) => cell.trim())).map((cells) => [cells[1], cells]));
  // RE-ANCHORED by S8B-06 CP3 (was: every phone row is this record's row): CP3 adds the call screen's rows (LC-19 … LC-22)
  // and, by the Product Owner's direction (2026-11-04), redrafts the call rows' Arabic in simplified neutral Modern Standard
  // Arabic. Those rows are the CP3 record's §4 gate table, every one still PROPOSED; for an id it lists, the CP3 table is the
  // gate the phone is checked against, character for character. An id neither record lists still fails, and every CP3 row
  // must be PROPOSED (counter-test: tests/s8b-06-cp3-call-ui-contract.test.mjs pins the same table both ways). English with
  // an apostrophe is written in double quotes in the copy file; both quotings are read, and every row is still counted.
  const CP3_RECORD = 'docs/e2e/QANDEEL_S8B_06_CALL_UI_LIVE_MAP_DEVICE_CLOSURE_RECORD_v1.md';
  const cp3Record = read(CP3_RECORD);
  // RE-ANCHORED by the Product Owner's S8B-06 CP3 Copy Gate approval (2026-11-04; was: every CP3 row and every phone row
  // PROPOSED): the CP3 gate is CLOSED with its 36 rows APPROVED. The phone is still checked against that table character for
  // character; a row of the CP3 table in any other state, or a phone row in any other state, still fails. This record's own
  // rows (S8B-05's) are unchanged and stay PROPOSED above.
  const cp3Rows = cp3Record.slice(cp3Record.indexOf('## 4. The Copy Gate')).split('\n').filter((line) => /^\| (?:LC|LCE)-\d{2} \|/u.test(line));
  assert.ok(cp3Rows.length >= 30, 'the CP3 record lists the call rows the phone carries');
  assert.match(cp3Record, /\*\*Gate status: CLOSED\*\* — \*\*all 36 rows APPROVED by the Product Owner\*\*/u);
  for (const row of cp3Rows) {
    assert.match(row, /^\| (?:LC|LCE)-\d{2} \| APPROVED \|/u, `${row.slice(0, 12)} is APPROVED in the CP3 gate`);
    const cells = row.split('|').map((cell) => cell.trim());
    gateRows.set(cells[1], cells);
  }
  const copyRows = [...read(COPY_FILE).matchAll(/\{ id: '(LCE?-\d{2})', status: '(\w+)', ar: '([^']*)', en: (?:'([^']*)'|"([^"]*)") \}/gu)]
    .map(([whole, id, status, ar, single, double]) => [whole, id, status, ar, single ?? double]);
  assert.ok(copyRows.length > 0, 'the phone carries the call rows in one table');
  assert.equal(copyRows.length, (read(COPY_FILE).match(/\bid: '/gu) ?? []).length, 'every row of the table is checked');
  for (const [, id, status, ar, en] of copyRows) {
    const gate = gateRows.get(id);
    assert.ok(gate, `${id} is a row of the unified gate`);
    assert.equal(status, 'APPROVED', `${id} is APPROVED on the phone (the CP3 gate)`);
    // ANDEEL brand migration (2026-12-19): the gate rows are historical; the phone carries them under the brand rule.
    assert.equal(ar, rebrandHistoricalCopy(gate[3]), `${id} Arabic is the gate's, character for character`);
    assert.equal(en, rebrandHistoricalCopy(gate[4]), `${id} English is the gate's, character for character`);
  }
  for (const path of mobile) {
    if (path !== COPY_FILE) assert.doesNotMatch(read(path), /\bLCE?-\d{2}\b/u, `${path} carries no call copy`);
    if (!call.includes(path)) assert.doesNotMatch(read(path), /qandeel\.live-call\.v1/u, `${path} names no call protocol`);
  }
  for (const path of call) if (path !== COPY_FILE) assert.doesNotMatch(read(path), /[؀-ۿ]/u, `${path} carries no call text`);
});

// S8B-05 CP2 (CA-05-02 §2.3, acceptance #27): an interrupted reply is never treated as complete. Today no post-response
// consumer reads the source exchange's reply content: the authority reads only that a completed reply exists (no content),
// and the capture's recent turns stop BEFORE the source turn (its own reply is newer, so never among them). A future
// consumer that reads the reply content must read delivery_state with it; the export and the history carry it.
test('no post-response consumer reads the source exchange\'s reply content without delivery_state; the export and the history carry it', () => {
  const CONSUMER_DIRS = ['post-response-intelligence', 'background-intelligence', 'hypothesis', 'personal-understanding', 'human-model', 'memory', 'understanding']
    .map((d) => `apps/api/src/${d}/`);
  const consumers = CONSUMER_DIRS.flatMap((d) => files(d)).filter((p) => p.endsWith('.ts') && !p.endsWith('.spec.ts'));
  assert.ok(consumers.length > 20, 'the consumer folders are scanned');
  for (const path of consumers) {
    const code = codeOnly(read(path));
    const readsDelivery = /delivery_state|deliveryState/u.test(code);
    for (const line of code.split('\n').filter((l) => /role: 'eq\.ASSISTANT'|role=eq\.ASSISTANT/u.test(l))) {
      if (!readsDelivery) assert.match(line, /select: TURN_FIELDS\b/u, `${path} reads an ASSISTANT turn without its content (or with delivery_state)`);
    }
    if (!readsDelivery) {
      assert.doesNotMatch(code, /assistant(?:Turn)?\??\.content\b|reply_content|replyContent/u, `${path} reads no reply content without delivery_state`);
    }
  }
  const data = codeOnly(read('apps/api/src/background-intelligence/background-intelligence-data-api.service.ts'));
  assert.match(data, /const TURN_FIELDS = 'id,session_id,role,status,source_turn_id';/u, 'the completed-reply check selects no content');
  // RE-ANCHORED by Stage 6A (0304, 2026-12-24; declared): the retired per-message capture was the only reader of recent turns here.
  assert.doesNotMatch(data, /listRecentTurns|BACKGROUND_UNDERSTANDING/u, 'the post-response boundary reads no recent turns');
  const m0190 = codeOnly(read(M0190));
  assert.match(m0190, /'deliveryState', lower\(vs\.delivery_state\)/u, 'Export My Data carries the delivery state of a call reply');
  assert.match(m0190, /CREATE FUNCTION public\.server_read_call_reply_delivery_v1\(/u);
  const history = codeOnly(read('apps/api/src/conversation/conversation.service.ts'));
  assert.match(history, /\.\.\.\(reply && deliveryByReply\.has\(reply\.id\) \? \{ deliveryState: deliveryByReply\.get\(reply\.id\)! \} : \{\}\)/u, 'the history carries it, additively');
});

// S8B-05 CP3 (migration 0191; contract v1.2 Part A A3.3, A1 §1 - §3, L2 - L5): the ordered half establishment, the
// durable ordered analysis worker, the shared background permits and S3 after the END. Statically: 0191 is forward-only,
// opens no gate and grants no client role; L2 (M1) is the default and M1′ only when set exactly; the voice path makes no
// database call for the analysis (an in-memory kick, never awaited) and no reply path asks a background permit; the worker
// logs nothing; the verifier and the synthetic proof run in CI and the proof reaches no provider. The behaviour itself is
// proven by verify-migration-0191, the CP3 synthetic proof and the live-analysis / establishment specs.
const M0191 = 'database/migrations/0191_s8b_05_live_call_ordered_halves_v1.sql';
const ANALYSIS_DIR = 'apps/api/src/live-analysis/';

test('0191 is forward-only, one transaction, opens no voice gate, grants no client role, and its proofs run in CI', () => {
  const migration = read(M0191);
  assert.equal((migration.match(/^BEGIN;$/gmu) ?? []).length, 1);
  assert.equal((migration.match(/^COMMIT;$/gmu) ?? []).length, 1);
  const code = codeOnly(migration);
  assert.doesNotMatch(code, /set_voice_launch_capability_v1\(|(?:INSERT INTO|UPDATE)\s+voice_private\.voice_launch_capability_(?:states|events)/u, 'no gate is set');
  assert.doesNotMatch(code, /GRANT [^;]*TO (?:anon|authenticated|PUBLIC)\b/u, 'nothing is granted to a client role');
  assert.match(code, /CREATE FUNCTION public\.server_acquire_background_permit_v1\(/u);
  assert.match(code, /'contract v1\.2 A1 §3 \(B_total 16, B_min 2, k 2, two permits per person, a 120 s lease; calibrated in S8B-08\)'/u,
    'the shipped permit policy is the contract\'s, calibrated later, not by CP3');
  const scripts = JSON.parse(read('package.json')).scripts;
  assert.equal(scripts['verify:live-call-ordered-halves:integration'], 'node --env-file-if-exists=.env database/verify-migration-0191.mjs');
  assert.equal(scripts['prove:live-analysis-synthetic:integration'],
    'node --env-file-if-exists=.env node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.scripts.json apps/api/scripts/s8b-05-cp3-live-analysis-proof.ts');
  const ci = read('.github/workflows/api-ci.yml');
  const at = (needle) => { const i = ci.indexOf(needle); assert.ok(i >= 0, `CI runs ${needle}`); return i; };
  assert.ok(at('run: npm run verify:live-call-spoken-turn:integration') < at('run: npm run verify:live-call-ordered-halves:integration'), '0191 is verified after 0190');
  assert.ok(at('run: npm run prove:live-call-spoken-turn-synthetic:integration') < at('run: npm run prove:live-analysis-synthetic:integration'), 'CP3 proof after the CP2 proof');
  // DEC-R1-3 (the Product Owner, 2026-11-03): the SHIPPED, CALIBRATED and CONSERVATIVE results stay visible in CI; only M1
  // under CONSERVATIVE, a test profile and not a launch setting, is enforced; the others are reported, never hidden.
  assert.match(ci, /S8B05_CP3_PROFILES: SHIPPED,CALIBRATED,CONSERVATIVE\n\s*run: npm run prove:live-analysis-synthetic:integration/u,
    'CI runs the CP3 proof under all three permit profiles');
  const proof = read('apps/api/scripts/s8b-05-cp3-live-analysis-proof.ts');
  assert.match(codeOnly(proof), /if \(impact\.M1_CONSERVATIVE\) \{\s*check\(/u, 'the voice limit is enforced for M1 under CONSERVATIVE');
  assert.match(proof, /REPORTED {2}\$\{key\} exceeds the voice protection limit/u, 'every other profile is reported when it exceeds it');
  assert.match(proof, /S8B05_CP3_PROOF_REFUSED: DATABASE_URL must name a loopback throwaway database/u);
  assert.doesNotMatch(codeOnly(proof), /api\.deepseek\.com|speechmatics\.com|googleapis\.com|aiplatform|openai\.com/u, 'the proof reaches no provider');
});

// O3b as amended by DEC-R1-1 (the Product Owner, 2026-11-03; record §11.11): the call's ACTIVATION adopts the session's
// unestablished pre-call exchanges, in the activation's own transaction; the first turn adopts only what completed after it,
// after the activation's items (one order); the connection then kicks the worker in memory, never awaited, no database call.
test('O3b as amended by DEC-R1-1: the activation adopts in its own transaction, the first turn only after it, and the kick stays in memory', () => {
  const code = codeOnly(read(M0191));
  const activate = code.slice(code.indexOf('CREATE OR REPLACE FUNCTION public.server_activate_call_v1('));
  const activateBody = activate.slice(0, activate.indexOf('END$$;'));
  assert.match(activateBody, /PERFORM voice_private\.adopt_pre_call_exchanges_v1\(p_call_id, p_user_id, v_call\.session_id, 1000\);\s*RETURN QUERY SELECT 'ACTIVE'::text, v_now,/u,
    'the first ACTIVE adopts, in the same transaction, just before it answers');
  const commit = code.slice(code.indexOf('CREATE OR REPLACE FUNCTION public.server_commit_live_call_turn_v1('));
  assert.match(commit.slice(0, commit.indexOf('END$$;')), /IF v_index = 1 THEN\s*PERFORM voice_private\.adopt_pre_call_exchanges_v1\(p_call_id, p_user_id, v_call\.session_id, 0\);/u,
    'the first turn adopts only what is left, with no reserve');
  const adopt = code.slice(code.indexOf('CREATE FUNCTION voice_private.adopt_pre_call_exchanges_v1('));
  assert.match(adopt.slice(0, adopt.indexOf('END$$;')), /CASE WHEN v_after IS NULL THEN p\.n - p\.total - p_reserve ELSE v_after \+ p\.n END[\s\S]*WHERE x\.idx < 1;/u,
    'a later adoption continues after the call\'s last adopted item and never reaches a turn\'s index');
  const connection = codeOnly(read('apps/api/src/voice/call/live-call.connection.ts'));
  assert.match(connection, /this\.sendState\('ACTIVE'\);\s*this\.deps\.analysisKick\?\.\(this\.sessionId!\);/u, 'the kick follows the ACTIVE state');
  assert.doesNotMatch(connection, /await [^;\n]*analysisKick/u, 'never awaited');
  assert.match(codeOnly(read('apps/api/src/voice/call/live-call.service.ts')), /analysisKick: \(sessionId\) => this\.analysis\?\.kick\(sessionId, 'CALL_ACTIVATED'\),/u);
});

test('L2 is the default (M1) and M1′ only when set exactly; the voice path kicks in memory and no reply path asks a permit', () => {
  const worker = codeOnly(read(`${ANALYSIS_DIR}call-analysis.worker.ts`));
  assert.match(worker, /return environment\[CALL_ANALYSIS_START_ENV\] === 'AT_COMMIT' \? 'AT_COMMIT' : 'AFTER_FIRST_AUDIO';/u, 'the default is L2\'s yield');
  assert.match(worker, /respectCriticalWindow: this\.deps\.start === 'AFTER_FIRST_AUDIO',/u);
  const signal = codeOnly(read(`${CALL_TURN_DIR}live-call-analysis.signal.ts`));
  assert.doesNotMatch(signal, /import [^;]*(?:supabase|service-role|data-api|repository)/iu, 'the signal reaches no database');
  assert.match(signal, /try \{[\s\S]*?\} catch/u, 'a kick never throws into the voice path');
  const engine = codeOnly(read(`${CALL_TURN_DIR}live-call-turn.engine.ts`));
  assert.doesNotMatch(engine, /await [^;\n]*analysis/u, 'the engine never awaits the analysis');
  // The live call reply, the typed reply and the voice-note reply never ask a background permit.
  for (const path of ['apps/api/src/conversation/live-call-reply.service.ts', 'apps/api/src/conversation/conversation.service.ts',
    ...files('apps/api/src/voice').filter((p) => p.endsWith('.ts') && !p.endsWith('.spec.ts'))]) {
    assert.doesNotMatch(codeOnly(read(path)), /BackgroundPermitGate|BACKGROUND_PERMIT_GATE|acquire_background_permit/u, `${path} asks no background permit`);
  }
  for (const path of files(ANALYSIS_DIR).filter((p) => p.endsWith('.ts') && !p.endsWith('.spec.ts'))) {
    assert.doesNotMatch(codeOnly(read(path)), /\bLogger\b|console\.|process\.stdout/u, `${path} logs nothing`);
  }
});

// S8B-05 CP3 review correction (A2 smoke in API CI): a proof that drives an event-writing command leaves no runtime event
// behind. The outbox names its subject `subject_user_id`, so the teardowns' `user_id` sweep never reaches it; a fixture event
// left PENDING is older than any later event and fills the publisher's oldest-first batch (claim_runtime_events(20)), which
// left the A2 smoke's own event PENDING after the CP3 proof. Every such teardown deletes by `subject_user_id` and the proof
// counts what is left of the runtime outbox after it.
test('every proof that writes runtime events removes its fixtures\' outbox rows by subject_user_id and proves none is left', () => {
  const EVENT_WRITERS = /server_commit_live_call_turn_v1|server_close_live_call_exchange_v1|server_end_call_v1|server_close_ended_call_exchange_v1|finalize_conversation_turn/u;
  const proofs = files('apps/api/scripts').filter((p) => p.endsWith('.ts')).filter((p) => {
    const text = read(p);
    return text.includes("column_name = 'user_id'") && EVENT_WRITERS.test(text);
  });
  assert.ok(proofs.includes('apps/api/scripts/s8b-05-cp3-live-analysis-proof.ts'), 'the CP3 proof is covered');
  assert.ok(proofs.includes('apps/api/scripts/s8b-05-cp2-spoken-turn-synthetic-proof.ts'), 'the CP2 proof is covered');
  for (const path of proofs) {
    const text = codeOnly(read(path));
    const teardown = text.slice(text.indexOf('async function teardown('));
    assert.match(teardown, /DELETE FROM public\.runtime_event_outbox WHERE subject_user_id = ANY\(\$1::uuid\[\]\)/u, `${path}: the teardown deletes its fixtures' events`);
    assert.match(text, /count\(\*\) FROM public\.runtime_event_outbox WHERE subject_user_id = ANY\(\$1::uuid\[\]\)\)::int AS (?:events|outbox_events)/u,
      `${path}: what the teardown left of the outbox is counted`);
  }
});

// S8B-05 CP3 R2 (API CI, the S6-06 media proof's P04 on db832c72): a proof that adds call segments and ends calls leaves no
// erasure key behind. The END seals the recording, which queues every never-uploaded segment's key (0183
// seal_call_recording_v1); the queue keys on storage_key, so the teardowns' `user_id` sweep never reaches it. Left behind,
// 426 `voice-call/` keys came due and filled the media erasure worker's oldest-first claim of 25, so P04's photo keys were
// never claimed. Every such teardown deletes its fixtures' keys before their objects, and the proof counts what is left.
test('every proof that seals call recordings removes its fixtures\' erasure queue keys and proves none is left', () => {
  const proofs = files('apps/api/scripts').filter((p) => p.endsWith('.ts')).filter((p) => {
    const text = read(p);
    return text.includes("column_name = 'user_id'") && /server_add_call_segment_v\d/u.test(text) && /server_end_call_v1/u.test(text);
  });
  assert.ok(proofs.includes('apps/api/scripts/s8b-05-cp3-live-analysis-proof.ts'), 'the CP3 proof is covered');
  for (const path of proofs) {
    const text = codeOnly(read(path));
    const teardown = text.slice(text.indexOf('async function teardown('));
    const queue = teardown.indexOf('DELETE FROM introduction_sharing_private.media_erasure_queue WHERE storage_key IN');
    const objects = teardown.indexOf('DELETE FROM voice_private.recording_objects WHERE recording_id IN');
    assert.ok(queue >= 0, `${path}: the teardown deletes its fixtures' erasure keys`);
    assert.ok(queue < objects, `${path}: before the objects that name them`);
    assert.match(text, /count\(\*\) FROM introduction_sharing_private\.media_erasure_queue WHERE storage_key = ANY\(\$2::text\[\]\)\)::int AS erasure_queue_keys/u,
      `${path}: what the teardown left of the erasure queue is counted`);
  }
  // verify-migration-0191's race fixtures are erased through the account erasure, which queues their keys the same way.
  const verifier = codeOnly(read('database/verify-migration-0191.mjs'));
  assert.match(verifier, /DELETE FROM introduction_sharing_private\.media_erasure_queue WHERE storage_key = ANY\(\$1::text\[\]\)/u, 'verify-0191 removes its fixtures\' erasure keys');
  assert.match(verifier, /DELETE FROM account_erasure_private\.media_pending WHERE storage_key = ANY\(\$1::text\[\]\)/u, 'and their pending-erasure rows');
  assert.match(verifier, /the race fixtures left erasure keys behind/u, 'and proves none is left');
  // QAN-BL-MATCH-07: every verifier that erases an account does it through the one runner, which takes out what was queued since it began and proves that none
  // is left. The three that run themselves seal no recording and hold no voice consent, so their accounts have no key to queue.
  const support = codeOnly(read('database/public-runtime-verifier-support.mjs'));
  const runner = support.slice(support.indexOf('export async function runVerifier('));
  assert.ok(runner.indexOf('await erasureQueueResidue()') < runner.indexOf('await body(setStage)') && runner.indexOf('await cleanup()') < runner.indexOf('await residue.remove()'), 'the runner looks before, and cleans after everything else');
  assert.match(support, /assert\.equal\(left, 0, 'the keys of the synthetic accounts are gone from the erasure queue'\)/u);
  const own = files('database').filter((p) => /verify-migration-\d{4}\.mjs$/u.test(p)).filter((p) => { const text = codeOnly(read(p)); return text.includes('server_erase_account_v1') && !text.includes('runVerifier('); });
  assert.deepEqual(own.map((p) => p.slice(-8, -4)).sort(), ['0278', '0282', '0283']);
  for (const path of own) assert.doesNotMatch(codeOnly(read(path)), /server_(?:add_call_segment|end_call|start_live_call|begin_voice|register_voice)|grantableVoiceConsent/u, path);
});

// S8B-05 CP4 (migration 0192; contract v1.2 P4 / P5, D-05-07, §5.2, CA-05-02 §2.2): barge-in, the typed turn in a call, the
// drain and the resume, F-01. Statically: 0192 is forward-only, one transaction, opens no gate and grants no client role;
// its verifier and the CP4 synthetic proof run in CI after CP3's, and the proof reaches no provider; F-01's files stay NOT
// INSTALLED in the repository (the proof plays a generated tone from a temporary directory); the call turn engine logs
// nothing and writes F-01 to the ANDEEL track only when heard; M2 joins the CP3 matrix, measured and reported.
const M0192 = 'database/migrations/0192_s8b_05_live_call_barge_in_text_turn_v1.sql';
const CP4_PROOF = 'apps/api/scripts/s8b-05-cp4-live-call-closure-proof.ts';

test('0192 is forward-only, one transaction, opens no voice gate, grants no client role, and its proofs run in CI after CP3', () => {
  const migration = read(M0192);
  assert.equal((migration.match(/^BEGIN;$/gmu) ?? []).length, 1);
  assert.equal((migration.match(/^COMMIT;$/gmu) ?? []).length, 1);
  const code = codeOnly(migration);
  assert.doesNotMatch(code, /set_voice_launch_capability_v1\(|(?:INSERT INTO|UPDATE)\s+voice_private\.voice_launch_capability_(?:states|events)/u, 'no gate is set');
  assert.match(code, /every voice capability scope must remain DISABLED/u, 'the deploy guard refuses an open gate');
  assert.doesNotMatch(code, /GRANT [^;]*TO (?:anon|authenticated|PUBLIC)\b/u, 'nothing is granted to a client role');
  for (const fn of ['server_record_call_barge_in_v1', 'server_close_live_call_text_exchange_v1', 'server_read_open_call_exchange_v1']) {
    assert.match(code, new RegExp(`CREATE FUNCTION public\\.${fn}\\(`, 'u'), fn);
  }
  assert.match(code, /CREATE TRIGGER conversation_turns_live_call_admission\s+BEFORE INSERT ON public\.conversation_turns/u,
    'the REST text turn is refused while a call of the session is live (the 0131 race)');
  const scripts = JSON.parse(read('package.json')).scripts;
  assert.equal(scripts['verify:live-call-barge-in-text-turn:integration'], 'node --env-file-if-exists=.env database/verify-migration-0192.mjs');
  assert.equal(scripts['prove:live-call-closure-synthetic:integration'],
    `node --env-file-if-exists=.env node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.scripts.json ${CP4_PROOF}`);
  const ci = read('.github/workflows/api-ci.yml');
  const at = (needle) => { const i = ci.indexOf(needle); assert.ok(i >= 0, `CI runs ${needle}`); return i; };
  assert.ok(at('run: npm run prove:live-analysis-synthetic:integration') < at('run: npm run verify:live-call-barge-in-text-turn:integration'), '0192 is verified after CP3');
  assert.ok(at('run: npm run verify:live-call-barge-in-text-turn:integration') < at('run: npm run prove:live-call-closure-synthetic:integration'), 'the CP4 proof after 0192');
  const proof = read(CP4_PROOF);
  assert.match(proof, /S8B05_CP4_PROOF_REFUSED: DATABASE_URL must name a loopback throwaway database/u);
  assert.doesNotMatch(codeOnly(proof), /api\.deepseek\.com|speechmatics\.com|googleapis\.com|aiplatform|openai\.com/u, 'the proof reaches no provider');
});

// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-VOICE-10 / F-01 recovery; the Product Owner's Final Corrective Execution
// directive, 2026-12-05, §6; was: "F-01 stays NOT_INSTALLED in the repository"): Listen's F-01 stays NOT_INSTALLED, and the
// call plays its own recovery lines - the PO-approved Egyptian copy and F-01's English line - from INSTALLED recordings, each
// pinned by its sha256 and its approved text, chosen by why the reply failed; never synthesized, and the engine logs nothing.
test('F-01 recovery: the call plays its pinned recovery recordings (Listen F-01 stays NOT_INSTALLED), never synthesized, and the engine logs nothing', () => {
  const manifest = JSON.parse(read('apps/api/fixtures/voice-tts/manifest.json'));
  assert.deepEqual([manifest.state, manifest.files.ar, manifest.files.en], ['NOT_INSTALLED', null, null], 'no Listen F-01 audio is committed (D-05-02)');
  const recovery = JSON.parse(read('apps/api/fixtures/voice-call-recovery/manifest.json'));
  assert.equal(recovery.set, 'CALL-RECOVERY');
  assert.equal(recovery.state, 'INSTALLED');
  assert.deepEqual(Object.keys(recovery.lines).sort(), ['CALL-R-01', 'CALL-R-02', 'CALL-R-03', 'CALL-R-EN']);
  assert.deepEqual(Object.fromEntries(Object.entries(recovery.lines).map(([id, l]) => [id, l.text])), {
    'CALL-R-01': 'معلش، حصلت مشكلة في الاتصال لحظة.', 'CALL-R-02': 'ممكن تكمل، أنا معاك.', 'CALL-R-03': 'في مشكلة مؤقتة، خلينا نحاول تاني.',
    'CALL-R-EN': "The spoken reply couldn't be completed. Writing is available.",
  }, 'the approved copy, verbatim');
  for (const [id, entry] of Object.entries(recovery.lines)) {
    const bytes = readFileSync(join(root, 'apps/api/fixtures/voice-call-recovery', entry.file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, `${id} matches its pinned digest`);
  }
  const line = codeOnly(read(`${CALL_TURN_DIR}call-failure-line.ts`));
  assert.match(line, /if \(loaded\.state !== 'READY'\) return null;/u, 'nothing is played while the files are not installed');
  assert.match(line, /CALL_RECOVERY_DIGEST_MISMATCH/u, 'a file that does not match its digest refuses to load');
  assert.doesNotMatch(line, /synthesize|SpeechSynthesis/u, 'no recovery line is synthesized at run time');
  assert.match(line, /if \(cause === 'INTERRUPTED'\) return null;/u, 'the person interrupting hears no line');
  assert.match(codeOnly(read('apps/api/src/voice/voice.module.ts')), /provide: LIVE_CALL_FAILURE_LINE, useFactory: \(\) => callFailureLine\(loadCallRecoveryLines\(\)\)/u);
  const reply = codeOnly(read(`${CALL_TURN_DIR}call-reply.ts`));
  // RE-ANCHORED by RECOVERY-01 Task 9.1 (2026-12-07; a declared re-anchor, QAN-BL-VOICE-10): speech lost part-way is no
  // longer left as silence - the SPEECH line follows the spoken audio. A line after reply audio is that case alone: the two
  // callers are the finish's, and only a failed segment reaches the second; a generation failure after audio plays none.
  assert.match(reply, /if \(this\.interrupted \|\| this\.closed \|\| this\.failurePackets\.length > 0\) return;/u,
    'once, never over a closed or interrupted exchange');
  // RE-ANCHORED by RECOVERY-01 Task 11 (2026-12-12, Gemini 429 in calls): the speech cause is SPEECH, or SPEECH_BUSY (the
  // temporary line, CALL-R-03) when the segment that ended the audio was refused for capacity.
  assert.match(reply, /const speechCause = this\.firstSpeechFailure\?\.capacity === true \? 'SPEECH_BUSY' : 'SPEECH';/u,
    'the earliest failed segment decides SPEECH or SPEECH_BUSY');
  assert.match(reply, /if \(producedMs === 0\) this\.sendFailureLine\(this\.generation === 'FAILED' \? this\.generationFailure \?\? 'UNKNOWN' : speechCause\);\n\s*else if \(this\.segmentFailed\) this\.sendFailureLine\(speechCause\);/u,
    'after reply audio, only the speech line of a segment that could not be synthesized');
  assert.equal(reply.match(/this\.sendFailureLine\(/gu)?.length, 2, 'the finish is the only caller');
  assert.match(codeOnly(read(`${CALL_TURN_DIR}live-call-turn.engine.ts`)), /if \(this\.endpointer\.state !== 'IDLE' \|\| this\.backlog\.length > 0 \|\| this\.finals\.length > 0\) \{/u,
    'never over a person already speaking again');
  for (const path of files(CALL_TURN_DIR).filter((p) => !p.endsWith('.spec.ts') && !p.includes('/testing/'))) {
    assert.doesNotMatch(codeOnly(read(path)), /console\.|Logger\b|\.log\(/u, `${path} logs nothing`);
  }
  const proof = read(CP4_PROOF);
  assert.match(proof, /mkdtempSync\(join\(tmpdir\(\), 's8b05-cp4-f01-'\)\)/u, 'the proof\'s tone lives in a temporary directory');
  assert.match(proof, /rmSync\(dir, \{ recursive: true, force: true \}\)/u, 'and is removed');
});

test('M2 joins the CP3 matrix (five calls, post-response through the real gate), measured against the same five calls and reported', () => {
  const proof = read('apps/api/scripts/s8b-05-cp3-live-analysis-proof.ts');
  const code = codeOnly(proof);
  assert.match(code, /\{ key: 'M0_M2', start: null, profile: null, calls: WORKLOAD\.m2Calls \}/u);
  assert.match(code, /key: `M2_\$\{profile\}`, start: 'AFTER_FIRST_AUDIO' as const, profile, calls: WORKLOAD\.m2Calls, postResponse: true/u);
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Analysis Execution Architecture correction, M1; the Product Owner's
  // decision of 2026-12-05; declared): the real post-response gate is permit-only - a delivery no longer takes the session
  // semantic lease, only its clock-advancing writes take the 0220 short write lease - so its constructor takes the permit gate
  // alone. The pin still requires the REAL gate over the REAL permit gate; M2 now measures permit contention only.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0222, Addendum D, QAN-BL-INTEL-13; declared): the 0220 short write lease is
  // retired - clock-advancing writes take no lease; the v2 coordinators revalidate exactly current_sp and the identity version.
  // The constructor pin below is unchanged.
  assert.match(code, /new DatabasePostResponseBackgroundGate\(new DatabaseBackgroundPermitGate\(serviceApi\)\)/u, 'the post-response work takes the real gate');
  assert.match(code, /const base = mode\.key\.startsWith\('M2_'\) \? 'M0_M2' : 'M0';/u, 'M2 is measured against the same five calls with everything off');
  assert.match(code, /every post-response delivery ran, delayed and never dropped/u);
  assert.doesNotMatch(code, /if \(impact\.M2_/u, 'M2 is reported, not enforced (the speed criterion stays the Product Owner\'s GCR-01)');
});
