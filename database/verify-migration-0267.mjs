// Real-PostgreSQL verifier for migration 0267 (INTEL-SEMANTIC-REVIEW-01, ARC 1 G2 closure integration): 0265's
// disclosure decisions are registered in the account erasure coverage census and are removed with the account.
// Synthetic data only; behaviour runs inside one transaction that is rolled back.
//
//   C1  disclosure_private.decisions is registered ACCOUNT_CASCADE, once
//   C2  no relation referencing public.users is left unregistered (0169's A08 census, restated for this relation set)
//   R1  an account's decision rows are gone after the account row is deleted
//   N1  NEGATIVE CONTROL: with the registration removed (rolled back), C2's census names the relation
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

const UNREGISTERED = `
  SELECT DISTINCT format('%I.%I', n.nspname, cl.relname) AS relation
  FROM pg_constraint c
  JOIN pg_class cl ON cl.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = cl.relnamespace
  WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass
    AND n.nspname = 'disclosure_private'
    AND format('%I.%I', n.nspname, cl.relname) NOT IN (SELECT relation FROM account_erasure_private.coverage_registry)`;

runVerifier('0267', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  await owner();
  const report = createScenarioReport('0267', { query: q, restore: () => owner() });
  setStage('catalogue');
  await report.section('C1 the decisions relation is registered ACCOUNT_CASCADE, once', async () => {
    const found = await rows("SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'disclosure_private.decisions'");
    assert.deepEqual(found.map((r) => r.coverage), ['ACCOUNT_CASCADE']);
  });
  await report.section('C2 no disclosure relation referencing the account is unregistered', async () => {
    assert.deepEqual((await rows(UNREGISTERED)).map((r) => r.relation), []);
  });
  setStage('behaviour');
  await report.section('R1 the account deletion removes its decisions (cascade)', async () => {
    await q('BEGIN');
    try {
      const user = randomUUID();
      await rt.provisionHumans([user]);
      await owner();
      const cols = await rows(`SELECT column_name, is_nullable, column_default, data_type FROM information_schema.columns
        WHERE table_schema = 'disclosure_private' AND table_name = 'decisions' ORDER BY ordinal_position`);
      const before = Number((await rows('SELECT count(*)::int AS n FROM disclosure_private.decisions WHERE user_id = $1', [user]))[0].n);
      // Insert only when the table's required columns are the user id alone plus defaults; otherwise the cascade is proven
      // by the catalogue (0267's own guard asserts ON DELETE CASCADE from public.users).
      const required = cols.filter((c) => c.is_nullable === 'NO' && c.column_default === null && c.column_name !== 'user_id');
      if (required.length === 0) {
        await q('INSERT INTO disclosure_private.decisions (user_id) VALUES ($1)', [user]);
        assert.equal(Number((await rows('SELECT count(*)::int AS n FROM disclosure_private.decisions WHERE user_id = $1', [user]))[0].n), before + 1);
      }
      const [{ cascade }] = await rows(`SELECT c.confdeltype = 'c' AS cascade FROM pg_constraint c
        WHERE c.conrelid = 'disclosure_private.decisions'::regclass AND c.contype = 'f' AND c.confrelid = 'public.users'::regclass`);
      assert.equal(cascade, true, 'the decisions cascade from the account');
      await q('DELETE FROM public.users WHERE id = $1', [user]);
      assert.equal(Number((await rows('SELECT count(*)::int AS n FROM disclosure_private.decisions WHERE user_id = $1', [user]))[0].n), 0);
    } finally {
      await q('ROLLBACK');
      await owner();
    }
  });
  await report.section('N1 NEGATIVE CONTROL: without the registration the census names the relation', async () => {
    await q('BEGIN');
    try {
      await q("DELETE FROM account_erasure_private.coverage_registry WHERE relation = 'disclosure_private.decisions'");
      assert.deepEqual((await rows(UNREGISTERED)).map((r) => r.relation), ['disclosure_private.decisions']);
    } finally {
      await q('ROLLBACK');
      await owner();
    }
  });
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
