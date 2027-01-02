// Real-PostgreSQL verifier for migration 0279 (ANDEEL FULL IDENTITY MIGRATION-01: the database identifiers, the Product
// Owner's authorization of 2026-12-19). 0279 is GENERATED (scripts/andeel-identity/db-generate.mjs): it renames the 92
// database names that carried QANDEEL to ANDEEL, re-creates the 65 function bodies that named one of them with only that
// map applied, and renames the 6 erasure-registry rows that hold one of those names. No other stored value changes.
//
//   C1  the forward state: every current name exists, no former name is left; the 12 kept interface names (RPC parameters
//       and result columns the API contract still uses) and the one kept column are unchanged; the registry holds no
//       former name and covers every renamed relation it covered before
//   C2  RENAME ONLY: inside one rolled-back transaction the generated inverse restores every former name, and every
//       re-created body is then exactly the live body read under the former names (formerNames, the exact inverse of the
//       map); object identities (OIDs), owners, ACLs, SECURITY DEFINER and settings are unchanged by the inverse
//   C3  REPRODUCIBLE: in the same transaction the forward migration applied again returns the catalogue to the state it
//       started from, byte for byte (names, bodies, owners, ACLs, settings, the registry)
//   C4  0279 is one transaction, grants nothing, creates and drops nothing (renames and CREATE OR REPLACE of the 65
//       generated bodies only)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';
import { ANDEEL_0279_NAMES, formerNames } from './andeel-identity-0279.mjs';
import { forgottenEvidence0301Applied, withoutWithholding } from './isr-01-0301-anchor.mjs';
import { before0318, EXPORT_0318 } from './pmc-0318-anchor.mjs';
import { withoutReplyParts0342 } from './replay-parts-0342-anchor.mjs';

const MIGRATION = readFileSync(new URL('./migrations/0279_andeel_identity_db_rename_v1.sql', import.meta.url), 'utf8');
const INVERSE = readFileSync(new URL('./andeel-identity/0279_inverse.sql', import.meta.url), 'utf8');
const { keptInterfaceNames, keptColumns } = JSON.parse(readFileSync(new URL('./andeel-identity/0279_name_map.json', import.meta.url), 'utf8'));
const FORMER = Object.keys(ANDEEL_0279_NAMES);
const CURRENT = Object.values(ANDEEL_0279_NAMES);
/** The file's statements without its own BEGIN / COMMIT, so it runs inside the verifier's transaction. */
const body = (text) => text.replace(/^BEGIN;$/mu, '').replace(/^COMMIT;$/mu, '');

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
const rows = async (sql, values = []) => (await client.query(sql, values)).rows;
let stage = 'connect';

/** Every user object's identity and posture, keyed by OID. */
async function catalogue() {
  const user = "n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast') AND n.nspname NOT LIKE 'pg_temp%' AND n.nspname NOT LIKE 'pg_toast_temp%'";
  return {
    namespaces: await rows(`SELECT n.oid::text, n.nspname, n.nspowner::text, coalesce(n.nspacl::text, '') acl FROM pg_namespace n WHERE ${user} ORDER BY 1`),
    relations: await rows(`SELECT c.oid::text, c.relname, c.relkind, c.relowner::text, coalesce(c.relacl::text, '') acl FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE ${user} ORDER BY 1`),
    functions: await rows(`SELECT p.oid::text, p.proname, p.prosrc, p.proowner::text, coalesce(p.proacl::text, '') acl, p.prosecdef, coalesce(p.proconfig::text, '') config,
        pg_get_function_identity_arguments(p.oid) args, pg_get_function_result(p.oid) result
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE ${user} ORDER BY 1`),
    triggers: await rows(`SELECT t.oid::text, t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE ${user} AND NOT t.tgisinternal ORDER BY 1`),
    constraints: await rows(`SELECT k.oid::text, k.conname FROM pg_constraint k JOIN pg_namespace n ON n.oid = k.connamespace WHERE ${user} ORDER BY 1`),
    columns: await rows(`SELECT c.oid::text || '.' || a.attnum AS id, a.attname FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE ${user} AND a.attnum > 0 AND NOT a.attisdropped ORDER BY 1`),
    registry: await rows('SELECT relation, coverage FROM account_erasure_private.coverage_registry ORDER BY 1'),
  };
}
/** Every name the catalogue holds (bare, and schema-qualified for relations and functions). */
function names(cat) {
  return new Set([...cat.namespaces.map((r) => r.nspname), ...cat.relations.map((r) => r.relname), ...cat.functions.map((r) => r.proname),
    ...cat.triggers.map((r) => r.tgname), ...cat.constraints.map((r) => r.conname), ...cat.columns.map((r) => r.attname)]);
}
const bare = (name) => name.slice(name.lastIndexOf('.') + 1);

async function main() {
  await client.connect();
  stage = 'C1 forward state';
  let live = await catalogue();
  const present = names(live);
  for (const name of CURRENT) assert.ok(present.has(bare(name)), `C1 ${name} exists`);
  for (const name of FORMER) assert.ok(!present.has(bare(name)), `C1 no ${name} is left`);
  for (const kept of keptInterfaceNames) {
    const [{ n }] = await rows(`SELECT count(*)::int n FROM pg_proc WHERE $1 = ANY (proargnames)`, [kept]);
    const [{ c }] = await rows('SELECT count(*)::int c FROM pg_attribute WHERE attname = $1 AND attnum > 0 AND NOT attisdropped', [kept]);
    assert.ok(n + c > 0, `C1 the kept interface name ${kept} is still used, unchanged`);
  }
  for (const column of keptColumns) {
    const [table, attname] = [column.slice(0, column.lastIndexOf('.')), column.slice(column.lastIndexOf('.') + 1)];
    const [{ ok }] = await rows('SELECT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass($1) AND attname = $2 AND NOT attisdropped) ok', [table, attname]);
    assert.ok(ok, `C1 the kept column ${column} is unchanged`);
  }
  for (const { relation } of live.registry) assert.ok(!FORMER.some((former) => relation === former || bare(relation) === bare(former) && relation.endsWith(bare(former))), `C1 the registry holds no former name: ${relation}`);
  for (const { relation } of live.registry) {
    const [{ ok }] = await rows('SELECT to_regclass($1) IS NOT NULL ok', [relation.includes('.') ? relation : `public.${relation}`]);
    assert.ok(ok, `C1 the registry names an existing relation: ${relation}`);
  }
  console.log('0279 C1 the forward state pass');

  stage = 'C4 the migration text';
  assert.equal((MIGRATION.match(/^BEGIN;$/gmu) ?? []).length, 1, 'C4 one transaction');
  assert.equal((MIGRATION.match(/^COMMIT;$/gmu) ?? []).length, 1, 'C4 one transaction');
  const executable = MIGRATION.replace(/^\s*--.*$/gmu, '');
  assert.doesNotMatch(executable, /^\s*(?:GRANT|REVOKE|DROP|CREATE (?:TABLE|INDEX|SCHEMA|TRIGGER|ROLE|POLICY|VIEW))\b/gmu, 'C4 grants, drops and creates nothing');
  const recreated = [...MIGRATION.matchAll(/^CREATE OR REPLACE FUNCTION ([a-z_0-9]+)\.([a-z_0-9]+)\(/gmu)].map((m) => `${m[1]}.${m[2]}`);
  assert.equal(recreated.length, 65, 'C4 the 65 generated bodies');
  console.log('0279 C4 the migration text pass');

  await client.query('BEGIN');
  try {
    // RE-ANCHORED by R3 WP6 (0342, 2027-01-01; declared): three reply-intent functions learn of several parts. Exactly that is undone in this rolled-back transaction.
    stage = 'C2 before 0342';
    const opened = MIGRATION.slice(MIGRATION.indexOf('CREATE OR REPLACE FUNCTION public.open_my_reply_action_v1('));
    await withoutReplyParts0342((sql) => client.query(sql), rows, opened.slice(0, opened.indexOf(';', opened.search(/^\$function\$/mu)) + 1));
    live = await catalogue();
    stage = 'C2 rename only';
    await client.query(body(INVERSE));
    const before = await catalogue();
    const restored = names(before);
    for (const name of FORMER) assert.ok(restored.has(bare(name)), `C2 the inverse restores ${name}`);
    for (const name of CURRENT) assert.ok(!restored.has(bare(name)), `C2 the inverse leaves no ${name}`);
    for (const kind of ['namespaces', 'relations', 'functions', 'triggers', 'constraints', 'columns']) {
      assert.deepEqual(before[kind].map((r) => r.oid ?? r.id), live[kind].map((r) => r.oid ?? r.id), `C2 ${kind}: the same objects (OIDs)`);
    }
    const byOid = new Map(before.functions.map((f) => [f.oid, f]));
    const rewritten = [];
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 Stage 5 (0293): a function created after 0279 under the current names has no former
    // body, so the inverse leaves it as it is. Each is named here; verify-migration-0293 proves its behaviour.
    const createdSince = new Set(['server_open_memory_confirmation_v1', 'replay_parts_v1']); // the second: R3 WP6 (0342), proven by its verifier
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0297; declared): the availability read names no topic named with forgotten words. 0279's generated
    // statements know the body before that one counted edit, so it is compared (here and in C3) with exactly that edit undone.
    const EDITED_SINCE = 'read_my_andeel_capability_availability_v1';
    const withheld = await forgottenEvidence0301Applied(rows);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 Stage 6B (0308; declared): the settings page records when the choice was made. Exactly its three edits are undone.
    const CHOICE_0308 = [['lock_security, proactive_chosen_at, updated_at)', 'lock_security, updated_at)'],
      ["p_lock_security, CASE WHEN p_proactive <> 'ALLOW' THEN CURRENT_TIMESTAMP END, CURRENT_TIMESTAMP)", 'p_lock_security, CURRENT_TIMESTAMP)'],
      ['\n      proactive_chosen_at = CASE WHEN p.proactive IS DISTINCT FROM EXCLUDED.proactive THEN CURRENT_TIMESTAMP ELSE p.proactive_chosen_at END, /* ISR-01 (0308) */', '']];
    const withoutChoice = (body) => CHOICE_0308.reduce((text, [edited, former]) => {
      assert.equal(text.split(edited).length, 2, '0308 made this edit exactly once');
      return text.replace(edited, () => former);
    }, body);
    const generatedFrom = (f) => (withheld && f.proname === EDITED_SINCE ? withoutWithholding(f.prosrc, EDITED_SINCE)
      : f.proname === 'set_own_activity_preferences_v1' && f.prosrc.includes('proactive_chosen_at') ? withoutChoice(f.prosrc)
      // RE-ANCHORED by Protection & Memory Control (0318, 2026-12-28; declared): the export leaves out what they asked to forget. Exactly 0318's edits are undone.
      : f.proname === 'build_personal_export_v1' ? before0318(EXPORT_0318, f.prosrc.replace(/\r/gu, '')) : f.prosrc);
    for (const f of live.functions) {
      const prior = byOid.get(f.oid);
      assert.equal(prior.prosrc, createdSince.has(f.proname) ? f.prosrc : formerNames(generatedFrom(f)), `C2 ${f.proname}: the body is the former body under the map alone`);
      if (prior.prosrc !== f.prosrc) rewritten.push(f.proname);
      assert.deepEqual([prior.proowner, prior.acl, prior.prosecdef, prior.config, formerNames(prior.args), formerNames(prior.result)],
        [f.proowner, f.acl, f.prosecdef, f.config, formerNames(f.args), formerNames(f.result)], `C2 ${f.proname}: owner, ACL, definer, settings, signature`);
    }
    // A generated statement re-creates a body that names a renamed object in its text, its signature or its result type;
    // only the first kind changes prosrc. Every changed body is one of the 65 generated statements.
    const generated = new Set(recreated.map(bare));
    assert.deepEqual(rewritten.filter((name) => !generated.has(name)), [], 'C2 every changed body is a generated statement');
    assert.ok(rewritten.length > 0 && rewritten.length <= 65, 'C2 the changed bodies are a subset of the 65 generated statements');
    console.log(`0279 C2 ${rewritten.length} bodies differ, each by the map alone`);
    for (const kind of ['namespaces', 'relations']) {
      const prior = new Map(before[kind].map((r) => [r.oid, r]));
      for (const r of live[kind]) assert.deepEqual({ ...prior.get(r.oid), relname: undefined, nspname: undefined }, { ...r, relname: undefined, nspname: undefined }, `C2 ${kind} ${r.oid}: owner and ACL unchanged`);
    }
    console.log('0279 C2 rename only (the inverse, rolled back) pass');

    stage = 'C3 reproducible';
    await client.query(body(MIGRATION));
    const again = await catalogue();
    assert.deepEqual(again, { ...live, functions: live.functions.map((f) => ({ ...f, prosrc: generatedFrom(f) })) }, 'C3 the forward migration returns the catalogue to the state it started from');
    console.log('0279 C3 reproducible pass');
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
  }
  await client.end();
  console.log('verify-migration-0279: every check passed');
}

main().catch(async (error) => {
  console.error(`verify-migration-0279 FAILED at stage: ${stage}`);
  console.error(error);
  await client.end().catch(() => undefined);
  process.exitCode = 1;
});
