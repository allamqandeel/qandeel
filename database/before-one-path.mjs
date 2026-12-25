// Import this for its effect, first, in a verifier of a migration BEFORE 0304 that proves how a person stands who agreed and for whom only
// some responsibilities (or none) are switched on. Since 0304 agreeing starts the one path, so such a person no longer comes about by
// itself; the control that starts it is set aside on this throwaway database while the verifier runs, and put back when it ends, however it
// ends. Nothing else of 0304 is touched: every function runs as it is now.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const HERE = fileURLToPath(import.meta.url);
const set = async (state) => {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    const { rows } = await c.query("SELECT 1 FROM pg_trigger WHERE tgname = 'consent_heads_start_learning' AND tgrelid = to_regclass('cognition_private.consent_heads')");
    if (rows.length > 0) await c.query(`ALTER TABLE cognition_private.consent_heads ${state} TRIGGER consent_heads_start_learning`);
  } finally { await c.end(); }
};
if (process.argv[1] === HERE) await set('ENABLE');
else if (process.env.DATABASE_URL) {
  await set('DISABLE');
  process.on('exit', () => {
    if (spawnSync(process.execPath, [HERE], { stdio: 'inherit' }).status !== 0) { console.error('before-one-path: the control was not put back'); process.exitCode = 1; }
  });
}
