// INTEL-SEMANTIC-REVIEW-01 (ISR-01) - what the preflight and the paid admission read of a local evaluation database
// (operator-only; never a CI step). Read-only, 127.0.0.1 only, isr_* databases only; the one write is dropping a simulated
// clone the PREFLIGHT ITSELF created (isr_s<stamp>_<hex>), named by the caller from that run's own started.json.
//
// The database keeps NO migration ledger (isr-db.mjs applies the files in order and records nothing). So a template is
// identified by three things, none of them a claim: the migration FILES at head (count, last name), a PROBE that the
// objects the newest migration file creates exist in the database, and a FINGERPRINT of its functions and columns.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import profileLib from './isr-profile.cjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const NAME = /^isr_[a-z0-9_]+$/u;
const PORTS = [55630, 55640];
const connect = async (database, port) => {
  if (!NAME.test(database) || !PORTS.includes(Number(port))) throw new Error(`refused: ${database}:${port} is not a local isr_* database`);
  const pg = createRequire(join(REPO, 'apps', 'api', 'package.json'))('pg');
  const c = new pg.Client({ host: '127.0.0.1', port: Number(port), user: 'postgres', password: 'postgres', database });
  await c.connect();
  return c;
};

export function migrationFiles() {
  const files = readdirSync(join(REPO, 'database', 'migrations')).filter((f) => /^\d{4}_.*\.sql$/u.test(f)).sort();
  return { count: files.length, last: files.at(-1) ?? null, files };
}
/** The schema-qualified functions and tables a migration file CREATES (comments stripped; pg_temp helpers are not objects). */
export function createdObjects(sql) {
  const code = sql.replace(/--[^\n]*/gu, '');
  const found = new Set();
  for (const m of code.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?(FUNCTION|TABLE)\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)/giu)) {
    if (m[2].toLowerCase() !== 'pg_temp') found.add(`${m[1].toUpperCase()}:${m[2].toLowerCase()}.${m[3].toLowerCase()}`);
  }
  return [...found].sort();
}
/** The fingerprint, and whether the newest migration that creates anything is present. One short connection. */
export async function inspectDatabase(database, port) {
  const { files } = migrationFiles();
  let probeFile = null; let objects = [];
  for (const f of [...files].reverse()) { objects = createdObjects(readFileSync(join(REPO, 'database', 'migrations', f), 'utf8')); if (objects.length) { probeFile = f; break; } }
  const c = await connect(database, port);
  try {
    const [fp] = (await c.query(profileLib.SCHEMA_FINGERPRINT_SQL)).rows;
    const missing = [];
    for (const o of objects) {
      const [kind, qualified] = o.split(':'); const [schema, name] = qualified.split('.');
      const sql = kind === 'FUNCTION' ? 'SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = $1 AND p.proname = $2'
        : "SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname = $2 AND c.relkind IN ('r', 'p')";
      if ((await c.query(sql, [schema, name])).rowCount === 0) missing.push(o);
    }
    return { fingerprint: fp.fingerprint, fingerprintObjects: fp.objects, probe: { file: probeFile, objects: objects.length, missing } };
  } finally { await c.end(); }
}
/** Drops ONE simulated clone the preflight created. Refuses every other name. */
export async function dropSimulatedClone(database, port) {
  if (!/^isr_s\d{14}_[0-9a-f]{6}$/u.test(database)) throw new Error(`refused: ${database} is not a simulated run clone`);
  if (!PORTS.includes(Number(port))) throw new Error('refused: not a local evaluation cluster');
  const pg = createRequire(join(REPO, 'apps', 'api', 'package.json'))('pg');
  const admin = new pg.Client({ host: '127.0.0.1', port: Number(port), user: 'postgres', password: 'postgres', database: 'postgres' });
  await admin.connect();
  try { await admin.query(`DROP DATABASE IF EXISTS ${database}`); } finally { await admin.end(); }
}
