// ANDEEL — FULL IDENTITY MIGRATION-01: dry-run census of the former identity in every tracked file.
//
// Usage: node scripts/andeel-identity/census.mjs [--out <dir>]
// Writes census.json (every occurrence with its rule) and census.md (counts by rule and by area). It changes nothing.
// The apply step (a later phase) uses the same classification; an occurrence no rule classifies is reported here as
// UNCLASSIFIED and would never be changed.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACTIVE_DOCS, CONSENT_SOURCES, KEEP_PATHS, OCCURRENCE, TOKEN_RULES } from './rules.mjs';

const args = process.argv.slice(2);
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
if (!outDir) { console.error('usage: census.mjs --out <dir outside the repository>'); process.exit(2); }
const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean);

const TOKEN_CHAR = /[A-Za-z0-9_@./:$\-]/u;
function tokenAround(line, index, length) {
  let a = index;
  let b = index + length;
  while (a > 0 && TOKEN_CHAR.test(line[a - 1])) a -= 1;
  while (b < line.length && TOKEN_CHAR.test(line[b])) b += 1;
  return line.slice(Math.max(0, a - 1), Math.min(line.length, b + 1));
}

function classifyPath(path) {
  for (const rule of KEEP_PATHS) if (rule.test(path)) return { id: rule.id, keep: true, why: rule.why };
  if (ACTIVE_DOCS.has(path)) return { id: 'M-22-ACTIVE-DOC', keep: false, why: 'active governance document: migrated editorially' };
  if (CONSENT_SOURCES.has(path)) return { id: 'M-24-CONSENT-REVIEW', keep: false, why: 'database-versioned consent text: a new version, reviewed row by row' };
  return null;
}

function classifyToken(token) {
  for (const rule of TOKEN_RULES) if (rule.re.test(token)) return { id: rule.id, keep: Boolean(rule.keep), why: rule.why ?? rule.row };
  return { id: 'UNCLASSIFIED', keep: true, why: 'no rule covers it: never changed' };
}

const occurrences = [];
const pathRenames = [];
for (const path of files) {
  if (/qandeel/iu.test(path)) {
    const p = classifyPath(path);
    pathRenames.push({ path, rule: p?.keep ? p.id : 'M-PATH', keep: Boolean(p?.keep) });
  }
  let text;
  try {
    const buffer = readFileSync(path);
    if (buffer.subarray(0, 8000).includes(0)) continue;
    text = buffer.toString('utf8');
  } catch {
    continue;
  }
  if (!/qandeel|قنديل/iu.test(text)) continue;
  const byPath = classifyPath(path);
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (const m of line.matchAll(OCCURRENCE)) {
      const token = tokenAround(line, m.index, m[0].length);
      const c = byPath ?? classifyToken(token);
      occurrences.push({ path, line: i + 1, token: token.slice(0, 120), rule: c.id, keep: c.keep });
    }
  });
}

const tally = (rows, key) => rows.reduce((acc, r) => ((acc[key(r)] = (acc[key(r)] ?? 0) + 1), acc), {});
const byRule = tally(occurrences, (r) => r.rule);
const area = (p) => p.split('/').slice(0, p.startsWith('apps/') ? 3 : 2).join('/');
const migrating = occurrences.filter((r) => !r.keep);
const summary = {
  generatedOn: new Date().toISOString().slice(0, 10),
  head: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
  trackedFiles: files.length,
  occurrences: occurrences.length,
  kept: occurrences.length - migrating.length,
  migrating: migrating.length,
  filesMigrating: new Set(migrating.map((r) => r.path)).size,
  byRule,
  migratingByArea: tally(migrating, (r) => area(r.path)),
  pathRenames: { migrate: pathRenames.filter((p) => !p.keep).length, keep: pathRenames.filter((p) => p.keep).length },
  unclassified: occurrences.filter((r) => r.rule === 'UNCLASSIFIED').length,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'census.json'), JSON.stringify({ summary, pathRenames, occurrences }, null, 1));
const table = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} |`).join('\n');
writeFileSync(join(outDir, 'census.md'), `# ANDEEL identity census (dry run, ${summary.generatedOn}, ${summary.head})

- Tracked files: ${summary.trackedFiles}
- Occurrences: ${summary.occurrences} — KEPT ${summary.kept}, MIGRATING ${summary.migrating} in ${summary.filesMigrating} files
- Path renames: ${summary.pathRenames.migrate} to migrate, ${summary.pathRenames.keep} kept
- Unclassified: ${summary.unclassified}

## By rule
| Rule | Occurrences |
|---|---|
${table(byRule)}

## Migrating, by area
| Area | Occurrences |
|---|---|
${table(summary.migratingByArea)}
`);
console.log(JSON.stringify(summary, null, 1));
