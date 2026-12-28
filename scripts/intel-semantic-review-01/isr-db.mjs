// INTEL-SEMANTIC-REVIEW-01 (ISR-01) — local evaluation database tool (operator-only; never a CI step).
//
//   node scripts/intel-semantic-review-01/isr-db.mjs template [--port=55630] [--name=isr_tpl]
//       builds a migrated TEMPLATE database on a local loopback cluster the operator started: the Supabase-compatible
//       bootstrap, then every migration in order. 0216 (pgvector) is skipped when the cluster has no `vector` extension,
//       exactly as the real-experience database qre2 was built (exact SQL cosine over real[] instead); this is recorded.
//   node scripts/intel-semantic-review-01/isr-db.mjs clone <name> [--port=55630] [--from=isr_tpl]
//       a fresh disposable database for one evaluation run (CREATE DATABASE ... TEMPLATE ...).
//
// Refuses anything but 127.0.0.1, and any database name outside ^isr_[a-z0-9_]+$; never drops a database it did not name.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const pg = createRequire(join(REPO, 'apps', 'api', 'package.json'))('pg');
const args = process.argv.slice(2);
const opt = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const port = Number(opt('port', '55630'));
const NAME = /^isr_[a-z0-9_]+$/u;
const client = (db) => new pg.Client({ host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: db });
const stop = (why) => { console.error(`[isr-db] STOP: ${why}`); process.exit(2); };

async function template() {
  const name = opt('name', 'isr_tpl');
  if (!NAME.test(name)) stop(`database name ${name} is outside ^isr_[a-z0-9_]+$`);
  const admin = client('postgres'); await admin.connect();
  if ((await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])).rowCount) stop(`${name} exists; remove it yourself if it is yours`);
  await admin.query(`CREATE DATABASE ${name}`);
  const vector = (await admin.query("SELECT 1 FROM pg_available_extensions WHERE name = 'vector'")).rowCount > 0;
  await admin.end();
  const c = client(name); await c.connect();
  const applied = []; const skipped = [];
  // Roles are cluster-wide: a second template on the same cluster finds them already created, so only those three
  // statements are made idempotent; the rest of the bootstrap runs exactly as written.
  const bootstrap = readFileSync(join(REPO, 'database', 'supabase-compatible-bootstrap.sql'), 'utf8')
    .replace(/^CREATE ROLE (anon|authenticated|service_role) NOLOGIN;$/gmu, (_, r) => `DO $r$ BEGIN CREATE ROLE ${r} NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $r$;`);
  await c.query(bootstrap);
  const dir = join(REPO, 'database', 'migrations');
  for (const f of readdirSync(dir).filter((x) => /^\d{4}_.*\.sql$/u.test(x)).sort()) {
    if (f.startsWith('0216_') && !vector) { skipped.push(f); continue; }
    const t0 = Date.now();
    try { await c.query(readFileSync(join(dir, f), 'utf8')); applied.push(f); }
    catch (e) { await c.query('ROLLBACK').catch(() => undefined); await c.end(); stop(`${f}: ${e.message}`); }
    if (Date.now() - t0 > 5000) console.log(`[isr-db] ${f} ${Date.now() - t0} ms`);
  }
  await c.end();
  console.log(JSON.stringify({ template: name, port, applied: applied.length, last: applied.at(-1), skipped, pgvector: vector }));
}
async function clone() {
  const name = args[1]; const from = opt('from', 'isr_tpl');
  if (!NAME.test(name ?? '') || !NAME.test(from)) stop('clone <isr_name> [--from=isr_tpl]');
  const admin = client('postgres'); await admin.connect();
  await admin.query(`CREATE DATABASE ${name} TEMPLATE ${from}`);
  // As hosted databases run: a rule in whole days (a recording kept 30 days) must not see this machine's summer time when the test clock moves.
  await admin.query(`ALTER DATABASE ${name} SET timezone TO 'UTC'`);
  await admin.end();
  console.log(JSON.stringify({ clone: name, from, port }));
}
// apply <isr_name> --files=0245_a.sql[,0246_b.sql]: applies migration files of this worktree, in the order given, to a
// clone of a template that already carries every earlier migration (parallel work packages share one template).
async function apply() {
  const name = args[1];
  if (!NAME.test(name ?? '')) stop('apply <isr_name> --files=<migration.sql,...>');
  const files = opt('files', '').split(',').filter(Boolean);
  if (!files.length || files.some((f) => !/^\d{4}_[a-z0-9_]+\.sql$/u.test(f))) stop('--files must name migration files');
  const c = client(name); await c.connect();
  for (const f of files) {
    try { await c.query(readFileSync(join(REPO, 'database', 'migrations', f), 'utf8')); }
    catch (e) { await c.query('ROLLBACK').catch(() => undefined); await c.end(); stop(`${f}: ${e.message}`); }
  }
  await c.end();
  console.log(JSON.stringify({ applied: files, db: name, port }));
}
const cmd = args[0];
if (cmd === 'template') await template(); else if (cmd === 'clone') await clone(); else if (cmd === 'apply') await apply();
else stop('usage: template | clone <name> | apply <name> --files=...');
