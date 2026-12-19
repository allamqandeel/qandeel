// ANDEEL — FULL IDENTITY MIGRATION-01: the shared classifier of the census and the apply step (plan §4).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { ACTIVE_DOCS, CONSENT_SOURCES, KEEP_PATHS, OCCURRENCE, TOKEN_RULES } from './rules.mjs';
import { HISTORICAL_PINS } from './historical-pins.mjs';

export const trackedFiles = () => execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean);

export function readText(path) {
  try {
    const buffer = readFileSync(path);
    if (buffer.subarray(0, 8000).includes(0)) return null;
    return buffer.toString('utf8');
  } catch {
    return null;
  }
}

/**
 * A script under scripts/<task>/ is ACTIVE only when something live names it: a package.json script, a workflow, a
 * test, the database / apps trees, or another active file. Everything else under scripts/ is a historical harness whose
 * recorded runs are evidence (KEPT, plan §4.1 refinement 2).
 */
export function activeScripts(files) {
  const scripts = files.filter((p) => p.startsWith('scripts/') && !p.startsWith('scripts/andeel-identity/'));
  const live = files.filter((p) => !p.startsWith('scripts/') && !p.startsWith('docs/') && !/^(QANDEEL|ANDEEL)_[A-Z_]+\.md$/u.test(p));
  const haystack = live.map((p) => readText(p) ?? '').join('\n');
  const active = new Set();
  let frontier = scripts.filter((s) => haystack.includes(s) || haystack.includes(s.replace(/^scripts\//u, '')));
  frontier.forEach((s) => active.add(s));
  // Transitive: a script named by an active script (by path, or by its basename from its own directory) is active.
  while (frontier.length) {
    const text = frontier.map((p) => readText(p) ?? '').join('\n');
    frontier = scripts.filter((s) => !active.has(s) && (text.includes(s) || text.includes(`./${s.split('/').pop()}`) || text.includes(`/${s.split('/').pop()}'`)));
    frontier.forEach((s) => active.add(s));
  }
  return active;
}

export function classifyPath(path, active) {
  for (const rule of KEEP_PATHS) if (rule.test(path)) return { id: rule.id, keep: true, why: rule.why };
  if (path.startsWith('scripts/') && !path.startsWith('scripts/andeel-identity/') && !active.has(path)) {
    return { id: 'K-HISTORICAL-HARNESS', keep: true, why: 'historical task harness: no live file runs it' };
  }
  if (ACTIVE_DOCS.has(path)) return { id: 'M-22-ACTIVE-DOC', keep: false, editorial: true, why: 'active governance document: migrated editorially' };
  if (CONSENT_SOURCES.has(path)) return { id: 'M-24-CONSENT-REVIEW', keep: false, editorial: true, why: 'database-versioned consent text: new version, row by row' };
  return null;
}

const TOKEN_CHAR = /[A-Za-z0-9_@./:$-]/u;
function tokenAround(line, index, length) {
  let a = index;
  let b = index + length;
  while (a > 0 && TOKEN_CHAR.test(line[a - 1])) a -= 1;
  while (b < line.length && TOKEN_CHAR.test(line[b])) b += 1;
  return line.slice(Math.max(0, a - 1), Math.min(line.length, b + 1));
}

export function classifyToken(token) {
  for (const rule of TOKEN_RULES) if (rule.re.test(token)) return { id: rule.id, keep: Boolean(rule.keep), layer: rule.layer ?? null, why: rule.why ?? rule.row };
  return { id: 'UNCLASSIFIED', keep: true, why: 'no rule covers it: never changed' };
}

/** Every occurrence of the former identity in one file, classified. */
export function occurrencesOf(path, text, active) {
  const byPath = classifyPath(path, active);
  const out = [];
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(OCCURRENCE)) {
      const token = tokenAround(line, m.index, m[0].length);
      let c = byPath ?? classifyToken(token);
      const pin = !c.keep && HISTORICAL_PINS.find((p) => p.path === path && p.test(line));
      if (pin) c = { id: 'K-HISTORICAL-PIN', keep: true, why: pin.why };
      out.push({ path, line: i + 1, index: m.index, text: m[0], token: token.slice(0, 120), rule: c.id, keep: c.keep, layer: c.layer, editorial: Boolean(c.editorial) });
    }
  });
  return out;
}

/** qandeel → andeel, Qandeel → Andeel, QANDEEL → ANDEEL (the case of the first letter carries over). */
export function mapName(s) {
  const rest = s.slice(1);
  return s[0] === s[0].toUpperCase() ? rest[0].toUpperCase() + rest.slice(1) : rest;
}

/** A path's new name: every non-kept segment's former name mapped. */
export const mapPath = (path) => path.replace(/qandeel/giu, mapName);
