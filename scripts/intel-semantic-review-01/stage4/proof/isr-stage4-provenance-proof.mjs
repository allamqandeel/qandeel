#!/usr/bin/env node
// ISR-01 ARC 2 / Stage 4: the END-TO-END provenance proof (PO "Final Cognitive Freedom & Knowledge Integrity Completion",
// 2026-12-22, section 4). FREE: it reads the database a simulated replay of proof/s4p-provenance-01.json left, and sends
// nothing anywhere.
//
//   node isr-stage4-launch.mjs --case=<abs proof/s4p-provenance-01.json> --arch=stage4 --base=arc1 --template=<isr_ template with 0290>
//   node proof/isr-stage4-provenance-proof.mjs --db=<the run's isr_s4r... database> --run=<abs run dir>
//
// The replay is the APPLICATION: the capture service, its semantic verifier, the repository and the commands of 0290. The
// stand-in model's answers cite real known items (isr-stage4-fixtures.cjs, the bracketed directives of the proof case).
// What is asserted is the final state the product's own read functions give:
//   1. knowledge formed from several earlier Memories records every one of them as a source;
//   2. a correction's replacement records the Memory it replaces;
//   3. after one source was corrected, the dependents were shown to the model first, marked, and what it left alone is
//      served again (the dependency says when it was looked at);
//   4. after the other source was corrected in the LAST turn, the dependent is held: not servable, not in the reply's
//      knowledge, its Picture sentence not valid - while it is still ACTIVE (nothing was decided for the model);
//   5. independent knowledge, the replacements and a dependent whose source change was reviewed are served.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(resolve(HERE, '..', '..', '..', '..'), 'package.json'));
const { Client } = require('pg');
const arg = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const db = arg('db'); const run = arg('run');
if (!/^isr_s4r[a-z0-9_]+$/u.test(db ?? '') || !run || !isAbsolute(run) || !existsSync(run)) {
  console.error('usage: --db=<isr_s4r... run database on 127.0.0.1:55840> --run=<abs run dir>'); process.exit(2);
}
const client = new Client({ connectionString: `postgres://postgres:postgres@127.0.0.1:55840/${db}` });
await client.connect();
const rows = async (sql, v = []) => (await client.query(sql, v)).rows;
try {
  const memories = await rows(`SELECT m.id, m.user_id, m.status, m.content, m.supersedes_memory_id FROM public.memories m ORDER BY m.created_at, m.id`);
  const user = memories[0]?.user_id;
  assert.ok(user && memories.every((m) => m.user_id === user), 'one person');
  const by = (token, status) => {
    const found = memories.filter((m) => m.content.includes(token) && (status === undefined || m.status === status));
    assert.equal(found.length, 1, `exactly one ${status ?? ''} Memory holding the proof token`);
    return found[0];
  };
  const A = by('محاسب', 'SUPERSEDED'); const A2 = by('مدير حسابات', 'ACTIVE');
  const B = by('شبرا', 'SUPERSEDED'); const B2 = by('شقة إيجار', 'ACTIVE');
  const I = by('صيد السمك', 'ACTIVE'); const D = by('أنقل سكني', 'ACTIVE'); const D2 = by('عربية صغيرة', 'ACTIVE');
  assert.ok(!D.content.includes('⟦') && !A2.content.includes('⟦'), 'no directive reached a Memory');
  assert.deepEqual([A2.supersedes_memory_id, B2.supersedes_memory_id], [A.id, B.id], 'each replacement succeeds its target');

  // 1 / 2: the recorded sources.
  const sources = await rows(`SELECT memory_id AS m, source_memory_id AS s, source_turn_id AS t, reviewed_at IS NOT NULL AS reviewed
    FROM cognition_private.memory_evidence_sources WHERE user_id = $1`, [user]);
  const memorySources = (m) => sources.filter((r) => r.m === m.id && r.s !== null).map((r) => r.s).sort();
  assert.deepEqual(memorySources(D), [A.id, B.id].sort(), 'the multi-source Memory records both of its sources');
  assert.deepEqual(memorySources(D2), [A.id], 'the single-source Memory records its source');
  assert.deepEqual([memorySources(A2), memorySources(B2)], [[A.id], [B.id]], 'each replacement records what it replaces');
  assert.deepEqual(memorySources(I), [], 'independent knowledge records no Memory source');

  // 3: the first source change was shown and looked at; the second (the last turn) has not been yet.
  const row = (m, s) => sources.find((r) => r.m === m.id && r.s === s.id);
  assert.deepEqual([row(D, A).reviewed, row(D2, A).reviewed, row(D, B).reviewed], [true, true, false], 'looked at after the first correction; pending after the last');
  const shown = JSON.parse(readFileSync(join(run, 'stage4-fixture-observations.json'), 'utf8'));
  assert.ok(shown.sourcesCited >= 3 && shown.corrections === 2, 'the stand-in cited real known items and corrected two of them');
  assert.ok(shown.reviewShown >= 2 && shown.linksShown >= 2, 'the application showed the model what rests on what, and what to review');

  // 4 / 5: what the product's own read functions give now.
  const barred = async (m) => (await rows("SELECT cognition_private.subject_barred_v1($1, 'MEMORY', $2) AS b", [user, m.id]))[0].b;
  const all = [A, A2, B, B2, I, D, D2];
  const servable = (await rows('SELECT s AS id FROM cognition_private.servable_memory_ids_v1($1, $2::uuid[]) s', [user, all.map((m) => m.id)])).map((r) => r.id).sort();
  assert.deepEqual([await barred(D), await barred(D2), await barred(I), await barred(A2), await barred(B2)], [true, false, false, false, false], 'held: the dependent of the unreviewed change only');
  assert.deepEqual(servable, [A2.id, B2.id, I.id, D2.id].sort(), 'servable: the replacements, the independent Memory and the reviewed dependent');
  const [{ k }] = await rows('SELECT public.server_active_knowledge_v1($1::uuid, $2::uuid[], $3::text[], $4::uuid[], $5::uuid[], $6::text[], $7::text[], $8::text) AS k',
    [user, [], [], [], all.map((m) => m.id), [], [], null]);
  const text = JSON.stringify(k);
  for (const m of [A, B, D]) assert.ok(!text.includes(m.id) && !text.includes(m.content), 'the reply\'s knowledge holds no replaced or held Memory');
  const picture = await rows(`SELECT p.id, (p.id IN (SELECT v.id FROM cognition_private.personal_picture_valid_v1($1) v)) AS valid, p.memory_ids
    FROM cognition_private.personal_picture p WHERE p.user_id = $1`, [user]);
  const pictureFacts = {
    sentences: picture.length, valid: picture.filter((p) => p.valid).length,
    onReplacedOrHeld: picture.filter((p) => (p.memory_ids ?? []).some((id) => [A.id, B.id, D.id].includes(id))).length,
    validOnReplacedOrHeld: picture.filter((p) => p.valid && (p.memory_ids ?? []).some((id) => [A.id, B.id, D.id].includes(id))).length };
  assert.equal(pictureFacts.validOnReplacedOrHeld, 0, 'no Picture sentence resting on a replaced or held Memory is valid');
  const result = { proof: 'ISR01_STAGE4_PROVENANCE_PROOF_V1', ok: true, db, paidRequests: 0,
    memories: { total: memories.length, active: memories.filter((m) => m.status === 'ACTIVE').length, superseded: memories.filter((m) => m.status === 'SUPERSEDED').length },
    sourceRows: { total: sources.length, memorySources: sources.filter((r) => r.s !== null).length, turnSources: sources.filter((r) => r.t !== null).length, reviewed: sources.filter((r) => r.reviewed).length },
    shownToTheModel: { sourcesCited: shown.sourcesCited, corrections: shown.corrections, linksShown: shown.linksShown, reviewShown: shown.reviewShown },
    final: { heldForReview: 1, servable: servable.length, knowledgeVersion: k.version ?? null, knowledgeState: k.state ?? null }, picture: pictureFacts };
  writeFileSync(join(run, 'provenance-proof.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result));
} finally {
  await client.end();
}
