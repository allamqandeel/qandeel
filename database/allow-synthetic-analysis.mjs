// R3 WP4-A (0326, AM-01): lets analysis run on an ISOLATED database that has no consent text - the verifiers of the older path, recovery, and synthetic
// comparisons. Everywhere else the absence of a text is a refusal. OPERATOR TOOLING, never part of a release.
//
//   node database/allow-synthetic-analysis.mjs --confirm SYNTHETIC_ONLY        (DATABASE_URL, a loopback server)
//
// It writes the one row of cognition_private.synthetic_analysis_allowance as the database's owner: no role of the product can. It refuses a server that is not on
// this machine, and a database where anybody has already agreed to a text.
import { pathToFileURL } from 'node:url';
import process from 'node:process';
import pg from 'pg';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export async function allowSyntheticAnalysis(databaseUrl) {
  if (!databaseUrl || !LOOPBACK.has(new URL(databaseUrl).hostname)) throw new Error('REFUSED: only a database on this machine');
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const { rows } = await client.query('SELECT EXISTS (SELECT 1 FROM cognition_private.consent_events) AS people, EXISTS (SELECT 1 FROM cognition_private.consent_texts) AS texts');
    if (rows[0].people || rows[0].texts) throw new Error('REFUSED: a consent text or somebody\'s agreement is already here');
    await client.query('INSERT INTO cognition_private.synthetic_analysis_allowance DEFAULT VALUES ON CONFLICT DO NOTHING');
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] !== '--confirm' || process.argv[3] !== 'SYNTHETIC_ONLY') throw new Error('REFUSED: --confirm SYNTHETIC_ONLY is required');
  await allowSyntheticAnalysis(process.env.DATABASE_URL);
  console.log('synthetic analysis is allowed on this isolated database');
}
