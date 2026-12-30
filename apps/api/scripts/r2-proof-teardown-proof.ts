/**
 * R2 WP1 — the proof of the shared fixture cleanup (`support/proof-teardown.ts`, QAN-BL-CI-05). Everything happens inside one
 * transaction that is rolled back, its own tables included, so it leaves nothing and needs no cleanup itself.
 *
 *   L1  a row two foreign keys away from the person goes, and another person's stays;
 *   L2  a key the schema clears (ON DELETE SET NULL) is cleared, and its row stays;
 *   L3  a storage-key queue, which names no person, loses the fixture's keys only;
 *   L4  a row the cleanup cannot reach is reported by name: a planted leak FAILS;
 *   L5  the former per-proof rule (delete by `user_id`) leaves the rows below it behind, and is reported: the defect of QAN-BL-CI-05;
 *   L6  outside the replica role it refuses, so it can never run against guarded rows by mistake.
 *
 * Run: DATABASE_URL=<loopback throwaway database> npm run prove:proof-teardown:integration
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eraseFixtureHumans, residueOf, tableCounts, type TeardownClient } from './support/proof-teardown';

// `pg` ships no types here, and ts-node reads no ambient declaration, so the module is named the way every other proof names it.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Client } = require('pg') as {
  Client: new (config: { connectionString: string }) => TeardownClient & { connect(): Promise<void>; end(): Promise<void> };
};

function loopbackUrl(): string {
  const url = process.env.DATABASE_URL ?? '';
  let host = '';
  try { host = new URL(url).hostname; } catch { /* refused below */ }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) throw new Error('R2_TEARDOWN_PROOF_REFUSED: DATABASE_URL must name a loopback throwaway database');
  return url;
}

async function main(): Promise<void> {
  const client = new Client({ connectionString: loopbackUrl() });
  await client.connect();
  const [mine, other] = [randomUUID(), randomUUID()];
  const count = async (from: string) => Number((await client.query(`SELECT count(*) AS n FROM ${from}`)).rows[0].n);
  const pass = (name: string) => process.stdout.write(`PASS ${name}\n`);
  try {
    await client.query('BEGIN');
    await client.query(`CREATE TABLE public.r2_owned (id uuid PRIMARY KEY, user_id uuid NOT NULL, storage_key text);
      CREATE TABLE public.r2_child (owned_id uuid NOT NULL REFERENCES public.r2_owned(id) ON DELETE CASCADE, n int NOT NULL, PRIMARY KEY (owned_id, n));
      CREATE TABLE public.r2_grandchild (owned_id uuid NOT NULL, n int NOT NULL, FOREIGN KEY (owned_id, n) REFERENCES public.r2_child(owned_id, n));
      CREATE TABLE public.r2_note (id int PRIMARY KEY, owned_id uuid REFERENCES public.r2_owned(id) ON DELETE SET NULL);
      CREATE TABLE public.r2_queue (storage_key text PRIMARY KEY);
      CREATE TABLE public.r2_unlinked (who uuid NOT NULL)`);
    await client.query("SET LOCAL session_replication_role = 'replica'");
    await client.query("INSERT INTO public.r2_note VALUES (1, NULL), (2, NULL)");
    const before = await tableCounts(client);
    const plant = async (human: string, note: number) => {
      const id = randomUUID();
      await client.query('INSERT INTO public.r2_owned VALUES ($1, $2, $3)', [id, human, `r2/${human}`]);
      await client.query('INSERT INTO public.r2_child VALUES ($1, 1), ($1, 2)', [id]);
      await client.query('INSERT INTO public.r2_grandchild VALUES ($1, 2)', [id]);
      await client.query('UPDATE public.r2_note SET owned_id = $1 WHERE id = $2', [id, note]);
      await client.query('INSERT INTO public.r2_queue VALUES ($1)', [`r2/${human}`]);
    };

    await plant(mine, 1);
    await plant(other, 2);
    await eraseFixtureHumans(client, [mine]);
    assert.deepEqual([await count('public.r2_owned'), await count('public.r2_child'), await count('public.r2_grandchild')], [1, 2, 1]);
    assert.equal(await count(`public.r2_owned WHERE user_id = '${other}'`), 1);
    pass('L1 a row two keys away goes, another person\'s stays');
    assert.deepEqual((await client.query('SELECT owned_id IS NULL AS cleared FROM public.r2_note ORDER BY id')).rows, [{ cleared: true }, { cleared: false }]);
    pass('L2 a key the schema clears is cleared, its row stays');
    assert.deepEqual((await client.query('SELECT storage_key FROM public.r2_queue')).rows, [{ storage_key: `r2/${other}` }]);
    pass('L3 the storage-key queue loses the fixture\'s keys only');
    await eraseFixtureHumans(client, [other]);
    assert.deepEqual(residueOf(before, await tableCounts(client)), []);

    await client.query('INSERT INTO public.r2_unlinked VALUES ($1)', [mine]);
    await eraseFixtureHumans(client, [mine]);
    assert.deepEqual(residueOf(before, await tableCounts(client)), ['r2_unlinked: 0 -> 1']);
    pass('L4 a planted leak is reported by its table\'s name');
    await client.query('DELETE FROM public.r2_unlinked');

    await plant(mine, 1);
    await client.query('DELETE FROM public.r2_owned WHERE user_id = $1', [mine]);
    const former = residueOf(before, await tableCounts(client));
    assert.deepEqual(former, ['r2_child: 0 -> 2', 'r2_grandchild: 0 -> 1', 'r2_queue: 0 -> 1']);
    pass('L5 the former rule, by user_id alone, leaves rows behind and is reported');

    await client.query("SET LOCAL session_replication_role = 'origin'");
    await assert.rejects(eraseFixtureHumans(client, [mine]), /PROOF_TEARDOWN_REFUSED/u);
    pass('L6 refused outside the replica role');
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
    await client.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`R2_TEARDOWN_PROOF_FAILED ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
