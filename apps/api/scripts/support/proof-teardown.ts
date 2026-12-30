/**
 * The ONE cleanup of the live-call proofs' fixtures (R2 WP1, QAN-BL-CI-05).
 *
 * Each proof used to keep its own list of what to delete, and a table missing from a list left rows that broke a later
 * proof in the shared CI database: the runtime outbox, the erasure queue, the provider-call usage and ratings. Here the
 * tables come from the database itself:
 *
 *   1. seed  - every row that names a fixture human: `user_id` / `subject_user_id`, and any foreign key to a users table;
 *   2. close - every row whose foreign key points at a row already found, repeated until nothing new is found. A key that
 *              the schema clears rather than cascades (ON DELETE SET NULL / SET DEFAULT) is cleared, and its row stays;
 *   3. the storage keys of the recordings found, wherever a queue holds a `storage_key` (they carry no user and no key).
 *
 * A new table that hangs off a person, or off anything of theirs, is therefore covered the day its migration lands.
 * `residueOf` then compares every base table's row count with the count before the proof: a leftover of any kind fails.
 */

export interface TeardownClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
}

const APP_TABLES = `c.relkind = 'r' AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'`;

/** Every base table's row count. */
export async function tableCounts(client: TeardownClient): Promise<Record<string, number>> {
  const { rows } = await client.query(`SELECT c.oid::regclass::text AS name FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE ${APP_TABLES} ORDER BY 1`);
  const counts: Record<string, number> = {};
  for (let from = 0; from < rows.length; from += 100) {
    const part = rows.slice(from, from + 100).map((row) => String(row.name));
    const text = part.map((name) => `SELECT ${literal(name)} AS name, count(*)::int AS n FROM ${name}`).join(' UNION ALL ');
    for (const row of (await client.query(text)).rows) counts[String(row.name)] = Number(row.n);
  }
  return counts;
}

/** What differs from before: `table: before -> after`. Empty is the only pass. */
export function residueOf(before: Record<string, number>, after: Record<string, number>): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
    .filter((name) => before[name] !== after[name])
    .map((name) => `${name}: ${before[name] ?? 'absent'} -> ${after[name] ?? 'absent'}`);
}

const literal = (value: string): string => `'${value.replaceAll("'", "''")}'`;

/**
 * Removes every row of the fixture humans, inside the caller's transaction. The caller has set
 * `session_replication_role = 'replica'` (the product's immutability guards are not the proof's to satisfy), so no trigger
 * and no foreign key action runs: what a delete reaches is decided here, from the catalog.
 */
export async function eraseFixtureHumans(client: TeardownClient, humans: readonly string[], extraStorageKeys: readonly string[] = []): Promise<void> {
  if (humans.length === 0) return;
  const role = (await client.query('SHOW session_replication_role')).rows[0]?.session_replication_role;
  if (role !== 'replica') throw new Error('PROOF_TEARDOWN_REFUSED: the replica role is not set in this transaction');
  await client.query('CREATE TEMP TABLE proof_doomed (rel oid NOT NULL, tid tid NOT NULL, round int NOT NULL, PRIMARY KEY (rel, tid)) ON COMMIT DROP');

  const named = (await client.query(`SELECT a.attrelid::regclass::text AS rel, a.attrelid::text AS oid, quote_ident(a.attname) AS col
    FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid = a.attrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE ${APP_TABLES} AND a.attnum > 0 AND NOT a.attisdropped AND a.atttypid = 'uuid'::regtype
      AND (a.attname IN ('user_id', 'subject_user_id') OR (a.attname = 'id' AND c.relname = 'users'))`)).rows;
  for (const { rel, oid, col } of named) {
    await client.query(`INSERT INTO proof_doomed SELECT ${String(oid)}::oid, ctid, 0 FROM ${String(rel)} WHERE ${String(col)} = ANY($1::uuid[]) ON CONFLICT DO NOTHING`, [humans]);
  }

  // Single- and multi-column keys alike: the pairs are read in the key's own order.
  const keys = (await client.query(`SELECT k.conrelid::regclass::text AS child, k.conrelid::text AS child_oid, k.confrelid::regclass::text AS parent,
      k.confrelid::text AS parent_oid, k.confdeltype::text AS action,
      (SELECT string_agg(format('c.%I = p.%I', ca.attname, pa.attname), ' AND ' ORDER BY u.i) FROM unnest(k.conkey, k.confkey) WITH ORDINALITY AS u(cn, pn, i)
        JOIN pg_catalog.pg_attribute ca ON ca.attrelid = k.conrelid AND ca.attnum = u.cn JOIN pg_catalog.pg_attribute pa ON pa.attrelid = k.confrelid AND pa.attnum = u.pn) AS pairs,
      (SELECT string_agg(format('%I = %s', ca.attname, CASE WHEN k.confdeltype = 'd' THEN 'DEFAULT' ELSE 'NULL' END), ', ')
        FROM unnest(CASE WHEN cardinality(k.confdelsetcols) > 0 THEN k.confdelsetcols ELSE k.conkey END) AS s(cn)
        JOIN pg_catalog.pg_attribute ca ON ca.attrelid = k.conrelid AND ca.attnum = s.cn) AS clear
    FROM pg_catalog.pg_constraint k JOIN pg_catalog.pg_class c ON c.oid = k.conrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE k.contype = 'f' AND ${APP_TABLES}`)).rows;
  const clears = (action: unknown) => action === 'n' || action === 'd';
  for (let round = 0; ; round += 1) {
    const parents = new Set((await client.query('SELECT DISTINCT rel::text AS rel FROM proof_doomed WHERE round = $1', [round])).rows.map((row) => String(row.rel)));
    if (parents.size === 0) break;
    for (const key of keys) {
      if (clears(key.action) || !parents.has(String(key.parent_oid))) continue;
      await client.query(`INSERT INTO proof_doomed SELECT ${String(key.child_oid)}::oid, c.ctid, $1::int + 1 FROM ${String(key.child)} c
        JOIN ${String(key.parent)} p ON ${String(key.pairs)} JOIN proof_doomed d ON d.rel = ${String(key.parent_oid)}::oid AND d.tid = p.ctid AND d.round = $1::int
        ON CONFLICT DO NOTHING`, [round]);
    }
  }

  // A queue of storage keys names neither a person nor a key of theirs: the keys are read from the objects found above.
  const stores = (await client.query(`SELECT a.attrelid::regclass::text AS rel, a.attrelid::text AS oid FROM pg_catalog.pg_attribute a
    JOIN pg_catalog.pg_class c ON c.oid = a.attrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE ${APP_TABLES} AND a.attname = 'storage_key' AND NOT a.attisdropped`)).rows;
  const storageKeys = new Set<string>(extraStorageKeys);
  for (const { rel, oid } of stores) {
    for (const row of (await client.query(`SELECT t.storage_key FROM ${String(rel)} t JOIN proof_doomed d ON d.rel = ${String(oid)}::oid AND d.tid = t.ctid
      WHERE t.storage_key IS NOT NULL`)).rows) storageKeys.add(String(row.storage_key));
  }
  if (storageKeys.size > 0) {
    for (const { rel, oid } of stores) {
      await client.query(`INSERT INTO proof_doomed SELECT ${String(oid)}::oid, ctid, -1 FROM ${String(rel)} WHERE storage_key = ANY($1::text[]) ON CONFLICT DO NOTHING`, [[...storageKeys]]);
    }
  }

  // Clear first: an UPDATE moves a row to a new ctid, so only rows that stay are touched, and only before anything goes.
  const found = new Set((await client.query('SELECT DISTINCT rel::text AS rel FROM proof_doomed')).rows.map((row) => String(row.rel)));
  for (const key of keys) {
    if (!clears(key.action) || !found.has(String(key.parent_oid))) continue;
    await client.query(`UPDATE ${String(key.child)} c SET ${String(key.clear)} FROM ${String(key.parent)} p, proof_doomed d
      WHERE ${String(key.pairs)} AND d.rel = ${String(key.parent_oid)}::oid AND d.tid = p.ctid
        AND NOT EXISTS (SELECT 1 FROM proof_doomed own WHERE own.rel = ${String(key.child_oid)}::oid AND own.tid = c.ctid)`);
  }
  const doomed = (await client.query('SELECT DISTINCT rel::text AS oid, rel::regclass::text AS rel FROM proof_doomed')).rows;
  for (const { rel, oid } of doomed) {
    await client.query(`DELETE FROM ${String(rel)} t USING proof_doomed d WHERE d.rel = ${String(oid)}::oid AND d.tid = t.ctid`);
  }
  await client.query('DROP TABLE proof_doomed');
}
