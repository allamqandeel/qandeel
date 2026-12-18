// Real-PostgreSQL verifier for migration 0268 (INTEL-SEMANTIC-REVIEW-01, ARC 1 G2 device round): the write fence's refusal
// is a controlled outcome (SQLSTATE PT409, HTTP 409 on the Data API), never a 55000 that PostgREST answers with HTTP 500.
// Catalogue only: the fence's behaviour under PT409 is exercised by the re-anchored fence verifiers (0236, 0238, 0243, 0244,
// 0247, 0252, 0258), and the absorbers' recorded outcomes by 0238, 0242, 0247 and 0262, which all run after this migration.
//
//   C1  the fence raises its refusal twice, both with PT409, and never with 55000
//   C2  no function anywhere raises COGNITION_KNOWLEDGE_DISCARDED with 55000
//   C3  every function that absorbs the refusal (compares the message) catches PT409
//   C4  each absorber keeps catching its other 55000 refusals (the edit added PT409, it removed nothing)
//   N1  NEGATIVE CONTROL: erase_run_v1, which catches only its own COGNITION_ERASURE_RESIDUE, is unchanged (55000 only)
import assert from 'node:assert/strict';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const src = async (fn) => (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [fn]))[0].prosrc;
const count = (text, pattern) => (text.match(pattern) ?? []).length;

const ABSORBERS = [
  'public.server_record_evidence_item_v1(uuid,jsonb)',
  'public.server_record_understanding_revision_v1(uuid,jsonb)',
  'public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)',
  'cognition_private.erasure_reevaluate_kept_readings_v1(cognition_private.erasure_runs)',
];

// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (migration 0270, 2026-12-17; a declared re-anchor): 0270's statement
// writer absorbs the refusal of its own table's fence into its DISCARDED answer. It was written after 0268, so it catches
// PT409 (C3) and has no earlier 55000 refusal of its own to keep catching (C4 stays the four's). Present only with 0270.
const ABSORBER_0270 = 'public.server_record_evidence_statement_v1(uuid,uuid,text)';
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 corrective completion (migration 0272, 2026-12-18; a declared
// re-anchor): 0272's grounded revision writes the statement of its evidence item itself (inside its all-or-none) and
// absorbs that same fence refusal into its answered outcome, exactly as 0270's statement writer does. Written after 0268:
// it catches PT409 (C3) and has no earlier 55000 refusal of its own (C4 stays the four's). Present only with 0272.
const ABSORBER_0272 = 'cognition_private.record_grounded_revision_v1(uuid,jsonb,text,jsonb)';

runVerifier('0268', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  await owner();
  const report = createScenarioReport('0268', { query: q, restore: () => owner() });
  setStage('catalogue');
  await report.section('C1 the fence raises its refusal with PT409, twice, never 55000', async () => {
    const fence = await src('cognition_private.knowledge_write_fence_v1()');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (migration 0271, 2026-12-17; a declared re-anchor): 0271 adds one
    // more site of the same refusal, also PT409 (a marked interpretation write of a person who is not ACTIVE). Still never 55000.
    const [{ applied0271 }] = await rows("SELECT to_regclass('cognition_private.reconciliation_items') IS NOT NULL AS applied0271");
    assert.equal(count(fence, /RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409'/gu), applied0271 ? 3 : 2);
    assert.equal(count(fence, /RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = '55000'/gu), 0);
  });
  await report.section('C2 no function raises the fence refusal with 55000', async () => {
    const bad = await rows(String.raw`SELECT oid::regprocedure::text AS fn FROM pg_proc
      WHERE prosrc ~ $r$RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = '55000'$r$`);
    assert.deepEqual(bad.map((r) => r.fn), []);
  });
  await report.section('C3 every absorber of the refusal catches PT409', async () => {
    const found = await rows(String.raw`SELECT oid::regprocedure::text AS fn FROM pg_proc
      WHERE prosrc ~ $r$(=|<>) 'COGNITION_KNOWLEDGE_DISCARDED'$r$ ORDER BY 1`);
    const [{ applied }] = await rows("SELECT to_regprocedure($1) IS NOT NULL AS applied", [ABSORBER_0270]);
    const [{ applied0272 }] = await rows("SELECT to_regprocedure($1) IS NOT NULL AS applied0272", [ABSORBER_0272]);
    const absorbers = [...ABSORBERS, ...(applied ? [ABSORBER_0270] : []), ...(applied0272 ? [ABSORBER_0272] : [])];
    assert.deepEqual(found.map((r) => r.fn).sort(), absorbers.map((f) => f.replace(/^public\./u, '')).sort());
    for (const fn of absorbers) assert.match(await src(fn), /SQLSTATE 'PT409'/u, fn);
  });
  await report.section('C4 the absorbers still catch their other 55000 refusals', async () => {
    for (const fn of ABSORBERS) assert.match(await src(fn), /object_not_in_prerequisite_state OR SQLSTATE 'PT409'|SQLSTATE '55000' OR SQLSTATE 'PT409'/u, fn);
  });
  await report.section('N1 NEGATIVE CONTROL: erase_run_v1 keeps catching 55000 only', async () => {
    const erase = await src('cognition_private.erase_run_v1(uuid,integer)');
    assert.match(erase, /EXCEPTION WHEN SQLSTATE '55000' THEN/u);
    assert.doesNotMatch(erase, /PT409/u);
  });
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
