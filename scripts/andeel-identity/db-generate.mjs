// ANDEEL FULL IDENTITY MIGRATION-01 — DB layer generator (design: docs/brand/ANDEEL_FULL_IDENTITY_DB_AND_DATA_PROTECTION_DESIGN_v1.md §2).
//
//   DATABASE_URL=<fresh database built from every migration on the integration base> \
//     node scripts/andeel-identity/db-generate.mjs <number> [--out database/migrations]
//
// Reads the catalogue and writes, for one migration number N:
//   database/migrations/<N>_andeel_identity_db_rename_v1.sql       forward, one transaction
//   database/andeel-identity/<N>_inverse.sql                        exact inverse (rehearsal / rollback only)
//   database/andeel-identity/<N>_name_map.json                      the identifier map the code DB layer uses
//
// Scope: object NAMES only (schemas, tables, sequences, columns, indexes, constraints, triggers, functions, types).
// Stored VALUES are never touched: the role value 'QANDEEL', contract IDs QANDEEL_*_Vn (D-3), digest domains and
// every recorded row stay byte-identical. Function bodies are re-created from pg_get_functiondef with only the
// identifier map applied, because PostgreSQL keeps PL/pgSQL and SQL bodies as text and does not follow a rename.
import pg from 'pg';
import { mkdirSync, writeFileSync } from 'node:fs';

const number = process.argv[2];
if (!/^\d{4}$/u.test(number ?? '')) { console.error('usage: db-generate.mjs <NNNN>'); process.exit(2); }
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const q = async (sql) => (await client.query(sql)).rows;
const ident = (s) => (/^[a-z_][a-z0-9_]*$/u.test(s) ? s : `"${s.replace(/"/g, '""')}"`);
const rename = (s) => s.replace(/qandeel/g, 'andeel');
const USER_NS = `n.nspname not in ('pg_catalog','information_schema','pg_toast') and n.nspname not like 'pg_temp%' and n.nspname not like 'pg_toast_temp%'
  and not exists (select 1 from pg_depend d where d.objid = n.oid and d.deptype = 'e')`;

const schemas = await q(`select n.nspname as name from pg_namespace n where ${USER_NS} and n.nspname like '%qandeel%' order by 1`);
const relations = await q(`select n.nspname as ns, c.relname as name, c.relkind as kind from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where ${USER_NS} and c.relname like '%qandeel%' and c.relkind in ('r','p','v','m','S','f')
  and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype in ('i','a') and d.classid = 'pg_class'::regclass and c.relkind = 'S')
  order by 1, 2`);
const ownedSequences = await q(`select n.nspname as ns, c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where ${USER_NS} and c.relname like '%qandeel%' and c.relkind = 'S'
  and exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype in ('i','a') and d.classid = 'pg_class'::regclass) order by 1, 2`);
const columns = await q(`select n.nspname as ns, c.relname as rel, a.attname as name from pg_attribute a join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace where ${USER_NS} and a.attname like '%qandeel%' and a.attnum > 0 and not a.attisdropped
  and c.relkind in ('r','p','v','m','f') order by 1, 2, 3`);
const indexes = await q(`select n.nspname as ns, c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where ${USER_NS} and c.relkind in ('i','I') and c.relname like '%qandeel%'
  and not exists (select 1 from pg_constraint k where k.conindid = c.oid) order by 1, 2`);
const constraints = await q(`select n.nspname as ns, r.relname as rel, k.conname as name from pg_constraint k join pg_class r on r.oid = k.conrelid
  join pg_namespace n on n.oid = r.relnamespace where ${USER_NS} and k.conname like '%qandeel%' order by 1, 2, 3`);
const triggers = await q(`select n.nspname as ns, r.relname as rel, t.tgname as name from pg_trigger t join pg_class r on r.oid = t.tgrelid
  join pg_namespace n on n.oid = r.relnamespace where ${USER_NS} and not t.tgisinternal and t.tgname like '%qandeel%' order by 1, 2, 3`);
const functions = await q(`select n.nspname as ns, p.proname as name, pg_get_function_identity_arguments(p.oid) as args, p.prokind as kind
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where ${USER_NS} and p.proname like '%qandeel%'
  and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') order by 1, 2, 3`);
const types = await q(`select n.nspname as ns, t.typname as name from pg_type t join pg_namespace n on n.oid = t.typnamespace
  where ${USER_NS} and t.typname like '%qandeel%' and t.typtype in ('e','d','c') and (t.typrelid = 0 or (select relkind from pg_class where oid = t.typrelid) = 'c') order by 1, 2`);

// A name that is also a function PARAMETER (an RPC argument or result column the API binds to) is the function's
// interface: renaming it would change the row type (PostgreSQL refuses in place) and the API contract. It is kept,
// and so is the object (a column) that shares it, so body and interface stay one name.
const interfaceNames = new Set((await q(`select distinct a as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
  unnest(p.proargnames) a where ${USER_NS} and a like '%qandeel%'`)).map((r) => r.name));
const keptInterface = columns.filter((c) => interfaceNames.has(c.name)).map((c) => `${c.ns}.${c.rel}.${c.name}`);
columns.splice(0, columns.length, ...columns.filter((c) => !interfaceNames.has(c.name)));
// The identifier map: every renamed name, as a whole identifier. Longest first so a prefix never wins.
const names = new Set([...schemas.map((r) => r.name), ...relations.map((r) => r.name), ...ownedSequences.map((r) => r.name),
  ...columns.map((r) => r.name), ...indexes.map((r) => r.name), ...constraints.map((r) => r.name), ...triggers.map((r) => r.name),
  ...functions.map((r) => r.name), ...types.map((r) => r.name)].filter((n) => !interfaceNames.has(n)));
const map = Object.fromEntries([...names].sort((a, b) => b.length - a.length || a.localeCompare(b)).map((n) => [n, rename(n)]));
const escaped = Object.keys(map).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const pattern = escaped.length ? new RegExp(`(?<![A-Za-z0-9_$])(?:${escaped.join('|')})(?![A-Za-z0-9_$])`, 'g') : null;
const applyMap = (text) => (pattern ? text.replace(pattern, (m) => map[m]) : text);

// Function bodies that name any renamed identifier (including the renamed functions themselves).
const bodies = await q(`select p.oid, n.nspname as ns, p.proname as name, pg_get_function_identity_arguments(p.oid) as args, pg_get_functiondef(p.oid) as def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where ${USER_NS} and p.prokind in ('f','p')
  and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') order by 2, 3, 4`);
const rewritten = bodies.filter((b) => pattern && (pattern.lastIndex = 0, pattern.test(b.def))).map((b) => ({ ...b, after: applyMap(b.def) }));

const fwd = []; const inv = [];
const both = (f, i) => { fwd.push(f); inv.unshift(i); };
for (const s of schemas) both(`ALTER SCHEMA ${ident(s.name)} RENAME TO ${ident(rename(s.name))};`, `ALTER SCHEMA ${ident(rename(s.name))} RENAME TO ${ident(s.name)};`);
const nsNow = (ns) => ident(rename(ns));
const kindWord = { r: 'TABLE', p: 'TABLE', v: 'VIEW', m: 'MATERIALIZED VIEW', S: 'SEQUENCE', f: 'FOREIGN TABLE' };
for (const r of relations) both(`ALTER ${kindWord[r.kind]} ${nsNow(r.ns)}.${ident(r.name)} RENAME TO ${ident(rename(r.name))};`,
  `ALTER ${kindWord[r.kind]} ${nsNow(r.ns)}.${ident(rename(r.name))} RENAME TO ${ident(r.name)};`);
for (const r of ownedSequences) both(`ALTER SEQUENCE ${nsNow(r.ns)}.${ident(r.name)} RENAME TO ${ident(rename(r.name))};`,
  `ALTER SEQUENCE ${nsNow(r.ns)}.${ident(rename(r.name))} RENAME TO ${ident(r.name)};`);
for (const c of columns) both(`ALTER TABLE ${nsNow(c.ns)}.${ident(rename(c.rel))} RENAME COLUMN ${ident(c.name)} TO ${ident(rename(c.name))};`,
  `ALTER TABLE ${nsNow(c.ns)}.${ident(rename(c.rel))} RENAME COLUMN ${ident(rename(c.name))} TO ${ident(c.name)};`);
for (const r of indexes) both(`ALTER INDEX ${nsNow(r.ns)}.${ident(r.name)} RENAME TO ${ident(rename(r.name))};`,
  `ALTER INDEX ${nsNow(r.ns)}.${ident(rename(r.name))} RENAME TO ${ident(r.name)};`);
for (const k of constraints) both(`ALTER TABLE ${nsNow(k.ns)}.${ident(rename(k.rel))} RENAME CONSTRAINT ${ident(k.name)} TO ${ident(rename(k.name))};`,
  `ALTER TABLE ${nsNow(k.ns)}.${ident(rename(k.rel))} RENAME CONSTRAINT ${ident(rename(k.name))} TO ${ident(k.name)};`);
for (const t of triggers) both(`ALTER TRIGGER ${ident(t.name)} ON ${nsNow(t.ns)}.${ident(rename(t.rel))} RENAME TO ${ident(rename(t.name))};`,
  `ALTER TRIGGER ${ident(rename(t.name))} ON ${nsNow(t.ns)}.${ident(rename(t.rel))} RENAME TO ${ident(t.name)};`);
for (const t of types) both(`ALTER TYPE ${nsNow(t.ns)}.${ident(t.name)} RENAME TO ${ident(rename(t.name))};`,
  `ALTER TYPE ${nsNow(t.ns)}.${ident(rename(t.name))} RENAME TO ${ident(t.name)};`);
for (const f of functions) {
  const word = f.kind === 'p' ? 'PROCEDURE' : 'FUNCTION';
  const args = applyMap(f.args);
  both(`ALTER ${word} ${nsNow(f.ns)}.${ident(f.name)}(${args}) RENAME TO ${ident(rename(f.name))};`,
    `ALTER ${word} ${nsNow(f.ns)}.${ident(rename(f.name))}(${args}) RENAME TO ${ident(f.name)};`);
}
// Bodies last (forward) / first (inverse): CREATE OR REPLACE keeps the OID, owner, ACL, SECURITY DEFINER and proconfig.
const fwdBodies = rewritten.map((b) => `${b.after};`);
const invBodies = rewritten.map((b) => `${b.def};`);

// Name registries: a row that holds an object's NAME as text (not a regclass, so PostgreSQL does not follow the rename)
// refers to that object, and follows it. The account-erasure coverage registry (0164) is the only one: a full scan of every
// text, name, text[] and json column of a database built from every migration finds no other row naming a renamed object.
const registry = (await q(`select relation from account_erasure_private.coverage_registry order by 1`))
  .filter((r) => applyMap(r.relation) !== r.relation);
const lit = (s) => `'${s.replace(/'/g, "''")}'`;
const fwdRegistry = registry.map((r) => `UPDATE account_erasure_private.coverage_registry SET relation = ${lit(applyMap(r.relation))} WHERE relation = ${lit(r.relation)};`);
const invRegistry = registry.map((r) => `UPDATE account_erasure_private.coverage_registry SET relation = ${lit(r.relation)} WHERE relation = ${lit(applyMap(r.relation))};`);

const header = (title) => `-- ${title}\n-- GENERATED by scripts/andeel-identity/db-generate.mjs from the catalogue of a fresh database built from every\n-- migration before ${number}. Do not edit by hand: regenerate. Object NAMES only (and the registry rows that hold one);\n-- no other stored value changes.\n`;
const forward = `${header(`${number} — ANDEEL FULL IDENTITY MIGRATION-01: database identifiers (forward)`)}BEGIN;\n\n${fwd.join('\n')}\n\n${fwdBodies.join('\n\n')}\n\n${fwdRegistry.join('\n')}\n\nNOTIFY pgrst, 'reload schema';\nCOMMIT;\n`;
const inverse = `${header(`${number} — inverse (rehearsal and rollback only; never in the migration series)`)}BEGIN;\n\n${invRegistry.join('\n')}\n\n${inv.join('\n')}\n\n${invBodies.join('\n\n')}\n\nNOTIFY pgrst, 'reload schema';\nCOMMIT;\n`;
const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'database/migrations';
mkdirSync('database/andeel-identity', { recursive: true });
writeFileSync(`${out}/${number}_andeel_identity_db_rename_v1.sql`, forward);
writeFileSync(`database/andeel-identity/${number}_inverse.sql`, inverse);
writeFileSync(`database/andeel-identity/${number}_name_map.json`, `${JSON.stringify({ migration: number, map, keptInterfaceNames: [...interfaceNames].sort(), keptColumns: keptInterface }, null, 2)}\n`);
console.log(JSON.stringify({ schemas: schemas.length, relations: relations.length, ownedSequences: ownedSequences.length, columns: columns.length,
  indexes: indexes.length, constraints: constraints.length, triggers: triggers.length, functions: functions.length, types: types.length,
  bodiesRewritten: rewritten.length, names: Object.keys(map).length }));
await client.end();
