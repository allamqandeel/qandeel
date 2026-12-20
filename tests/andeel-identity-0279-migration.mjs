// ANDEEL FULL IDENTITY MIGRATION-01 — migration 0279 as the content contracts read it.
//
// 0279 is GENERATED (scripts/andeel-identity/db-generate.mjs): it renames the database names that carried QANDEEL and
// re-creates, with only that name map applied, the 65 function bodies that named one of them. A contract that scans every
// migration's text for a substrate it forbids would otherwise read those 65 earlier bodies a second time. They are not new
// substrate: database/verify-migration-0279.mjs proves on real PostgreSQL that each re-created body is exactly the body it
// replaces, under the map alone (C2), and that the migration is reproducible (C3). So a content contract reads 0279 WITHOUT
// those re-creations - and this helper first proves that what remains is nothing but renames, the six erasure-registry rows
// that hold a renamed name, the PostgREST reload notice and the one transaction.
import assert from 'node:assert/strict';

export const MIGRATION_0279 = '0279_andeel_identity_db_rename_v1.sql';
export const RECREATIONS_0279 = 65;

const RECREATION = /^CREATE OR REPLACE FUNCTION [a-z_0-9]+\.[a-z_0-9]+\([\s\S]*?\bAS (\$[A-Za-z_0-9]*\$)[\s\S]*?\1\n;\n/gmu;
const REMAINDER = [
  /^BEGIN;$/u, /^COMMIT;$/u, /^NOTIFY pgrst, 'reload schema';$/u,
  /^ALTER (?:SCHEMA|TABLE|SEQUENCE|INDEX|TRIGGER|FUNCTION) [^;]+ RENAME (?:CONSTRAINT [a-z_0-9]+ |COLUMN [a-z_0-9]+ )?TO [a-z_0-9]+;$/u,
  /^UPDATE account_erasure_private\.coverage_registry SET relation = '[a-z_0-9.]+' WHERE relation = '[a-z_0-9.]+';$/u,
];

/** 0279's text without its 65 generated re-creations, after proving the remainder is renames and registry rows only. */
export function without0279Recreations(text) {
  const recreations = [...text.matchAll(RECREATION)];
  assert.equal(recreations.length, RECREATIONS_0279, `${MIGRATION_0279} re-creates exactly the ${RECREATIONS_0279} generated bodies`);
  const rest = recreations.reduce((remaining, [statement]) => remaining.replace(statement, ''), text);
  for (const line of rest.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('--'))) {
    assert.ok(REMAINDER.some((shape) => shape.test(line)), `${MIGRATION_0279} outside its re-creations holds only renames and registry rows: ${line.slice(0, 120)}`);
  }
  return rest;
}
