// ANDEEL — FULL IDENTITY MIGRATION-01: dry-run census of the former identity in every tracked file (plan §4).
//
// Usage: node scripts/andeel-identity/census.mjs --out <dir outside the repository>
// Writes census.json (every occurrence with its rule) and census.md (counts by rule, layer and area). Changes nothing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { activeScripts, classifyPath, occurrencesOf, readText, trackedFiles } from './classify.mjs';

const args = process.argv.slice(2);
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
if (!outDir) { console.error('usage: census.mjs --out <dir outside the repository>'); process.exit(2); }

const files = trackedFiles();
const active = activeScripts(files);
const occurrences = [];
const pathRenames = [];
for (const path of files) {
  if (/qandeel/iu.test(path)) {
    const p = classifyPath(path, active);
    pathRenames.push({ path, rule: p?.keep ? p.id : 'M-PATH', keep: Boolean(p?.keep) });
  }
  const text = readText(path);
  if (text && /qandeel|قنديل/iu.test(text)) occurrences.push(...occurrencesOf(path, text, active, files));
}

const tally = (rows, key) => rows.reduce((acc, r) => ((acc[key(r)] = (acc[key(r)] ?? 0) + 1), acc), {});
const area = (p) => p.split('/').slice(0, p.startsWith('apps/') ? 3 : 2).join('/');
const migrating = occurrences.filter((r) => !r.keep);
const summary = {
  generatedOn: new Date().toISOString().slice(0, 10),
  head: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
  trackedFiles: files.length,
  activeScripts: active.size,
  occurrences: occurrences.length,
  kept: occurrences.length - migrating.length,
  migrating: migrating.length,
  filesMigrating: new Set(migrating.map((r) => r.path)).size,
  byLayer: tally(migrating, (r) => (r.editorial ? 'EDITORIAL' : r.layer ?? 'none')),
  byRule: tally(occurrences, (r) => r.rule),
  migratingByArea: tally(migrating, (r) => area(r.path)),
  pathRenames: { migrate: pathRenames.filter((p) => !p.keep).length, keep: pathRenames.filter((p) => p.keep).length },
  unclassified: occurrences.filter((r) => r.rule === 'UNCLASSIFIED').length,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'census.json'), JSON.stringify({ summary, pathRenames, occurrences }, null, 1));
const table = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} |`).join('\n');
writeFileSync(join(outDir, 'census.md'), `# ANDEEL identity census (dry run, ${summary.generatedOn}, ${summary.head})

- Tracked files: ${summary.trackedFiles}; active scripts: ${summary.activeScripts}
- Occurrences: ${summary.occurrences}: KEPT ${summary.kept}, MIGRATING ${summary.migrating} in ${summary.filesMigrating} files
- Path renames: ${summary.pathRenames.migrate} to migrate, ${summary.pathRenames.keep} kept
- Unclassified: ${summary.unclassified}

## Migrating, by layer
| Layer | Occurrences |
|---|---|
${table(summary.byLayer)}

## By rule
| Rule | Occurrences |
|---|---|
${table(summary.byRule)}

## Migrating, by area
| Area | Occurrences |
|---|---|
${table(summary.migratingByArea)}
`);
console.log(JSON.stringify({ ...summary, byRule: undefined, migratingByArea: undefined }, null, 1));
