// ANDEEL FULL IDENTITY MIGRATION-01 — the identifier map of migration 0279, for verifiers.
//
// 0279 renames 92 database names (QANDEEL → ANDEEL) and re-creates the 65 function bodies that named one of them, with
// only that map applied (scripts/andeel-identity/db-generate.mjs; its exact inverse restores every catalogue byte).
// A verifier that compares a LIVE function body (prosrc, pg_get_functiondef) with the text a historical migration wrote
// reads the live body through formerNames(): the same text, under the names that migration used; or it reads the
// historical text through asLive(): the same text under the names the live database has (the identity before 0279).
// A verifier that calls or looks up an object by name uses the current name. Stored values (the role value 'QANDEEL', contract IDs, digest
// domains, GUC keys) are not names and are never mapped.
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';

const { map } = JSON.parse(readFileSync(new URL('./andeel-identity/0279_name_map.json', import.meta.url), 'utf8'));
const inverse = Object.fromEntries(Object.entries(map).map(([former, current]) => [current, former]));
const escape = (name) => name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const patternOf = (names) => new RegExp(`(?<![A-Za-z0-9_$])(?:${[...names].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![A-Za-z0-9_$])`, 'gu');
const forward = patternOf(Object.keys(map));
const backward = patternOf(Object.keys(inverse));

/** The 0279 map, former name → current name. */
export const ANDEEL_0279_NAMES = Object.freeze({ ...map });

/** A text under the names it has once 0279 is applied (0279's own body rewrite). */
export const currentNames = (text) => text.replace(forward, (name) => map[name]);

/** A text under the names it had before 0279 (the exact inverse of 0279's body rewrite). */
export const formerNames = (text) => text.replace(backward, (name) => inverse[name]);

/**
 * Whether the database a verifier runs on (DATABASE_URL) has 0279 applied, asked once when this module loads. Without a
 * DATABASE_URL (a static test), or on a database before 0279, it is false and asLive() changes nothing.
 */
async function probe0279() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return false;
  const client = new pg.Client({ connectionString });
  try {
    await client.connect();
    const { rows } = await client.query("SELECT to_regprocedure('public.andeel_keepalive()') IS NOT NULL AS applied");
    return rows[0].applied === true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => undefined);
  }
}
export const IDENTITY_0279_APPLIED = await probe0279();

/** A historical migration's text read under the live identity: currentNames() once 0279 is applied, unchanged before. */
export const asLive = (text) => (IDENTITY_0279_APPLIED ? currentNames(text) : text);
