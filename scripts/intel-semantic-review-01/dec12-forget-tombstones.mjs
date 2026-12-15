// INTEL-SEMANTIC-REVIEW-01 DEC-12 - the historical FORGET tombstones: the read-only DRY RUN, and the operator act.
//
//   dry-run  --url=<postgres url> [--out=<file.json>]
//            Read-only (one READ ONLY transaction, rolled back): what the governed erasure of the historical tombstones
//            would delete, AGGREGATES ONLY (database/isr-01-dec12-forget-tombstones.mjs) - no id, no content, persons as
//            P1, P2, ... Runs on any database of the product, with or without the 0235+ objects.
//   execute  --url=<postgres url> --limit=<n>
//            The operator act (cognition_private.operator_bind_historical_forget_tombstones_v1(true, n), migration 0245):
//            binds the person's own 0235 suppression for each BIND tombstone; the CognitiveErasureWorker then erases each
//            Memory's closure through 0237's governed gate. REFUSED on any database whose name does not start with
//            "isr_" (the disposable verification clones): the Product Owner sees the dry run's result before any execution
//            on original data (DEC-12 "Dry run first"), and that execution is a separate, authorised operator step.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import process from 'node:process';
import { dryRunForgetTombstones } from '../../database/isr-01-dec12-forget-tombstones.mjs';

const pg = createRequire(new URL('../../apps/api/package.json', import.meta.url))('pg');
const [cmd, ...rest] = process.argv.slice(2);
const opt = (name, fallback = null) => rest.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const stop = (message) => { console.error(message); process.exit(2); };
const url = opt('url');
if (!url) stop('usage: dry-run --url=<postgres url> [--out=<file>] | execute --url=<postgres url> --limit=<n>');

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const [{ db, ro }] = (await client.query("SELECT current_database() AS db, current_setting('default_transaction_read_only') AS ro")).rows;
  if (cmd === 'dry-run') {
    const result = { task: 'INTEL-SEMANTIC-REVIEW-01 DEC-12', kind: 'DRY_RUN', at: new Date().toISOString(), databaseReadOnly: ro === 'on',
      ...(await dryRunForgetTombstones(client)) };
    const out = opt('out');
    if (out) writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify({ written: out ?? null, tombstones: result.tombstones, wouldErase: result.wouldErase }, null, 2));
  } else if (cmd === 'execute') {
    if (!/^isr_/u.test(db)) stop(`refused: execute runs only on the disposable isr_* clones (this database is "${db}")`);
    const limit = Number(opt('limit', '100'));
    const [{ r }] = (await client.query('SELECT cognition_private.operator_bind_historical_forget_tombstones_v1(true, $1) AS r', [limit])).rows;
    console.log(JSON.stringify(r));
  } else {
    stop(`unknown command ${cmd}`);
  }
} finally {
  await client.end();
}
