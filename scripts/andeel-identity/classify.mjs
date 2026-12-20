// ANDEEL — FULL IDENTITY MIGRATION-01: the shared classifier of the census and the apply step (plan §4).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { ACTIVE_DOCS, CONSENT_SOURCES, KEEP_PATHS, OCCURRENCE, TOKEN_RULES } from './rules.mjs';
import { HISTORICAL_PINS } from './historical-pins.mjs';
import { classifyPath as proseKind } from '../validation/change-planner.mjs';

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
  // Live = not a script and not prose (VAL-01's own classification of prose: docs and Markdown).
  const live = files.filter((p) => !p.startsWith('scripts/') && proseKind(p).kind !== 'DOC');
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
// A regex escape of punctuation (`qandeel\.app\/`, `@qandeel\/mobile`) is part of the token; the token is classified
// unescaped, so a regex in a test reads as the value it matches (rehearsal r7).
const ESCAPED = /[./\-()$^]/u;
function tokenAround(line, index, length) {
  let a = index;
  let b = index + length;
  const inToken = (i) => TOKEN_CHAR.test(line[i]) || (line[i] === '\\' && ESCAPED.test(line[i + 1] ?? ''));
  while (a > 0 && (inToken(a - 1) || (line[a - 2] === '\\' && ESCAPED.test(line[a - 1])))) a -= 1;
  while (b < line.length && inToken(b)) b += 1;
  return line.slice(Math.max(0, a - 1), Math.min(line.length, b + 1)).replace(/\\([./\-()$^])/gu, '$1');
}

export function classifyToken(token) {
  for (const rule of TOKEN_RULES) if (rule.re.test(token)) return { id: rule.id, keep: Boolean(rule.keep), layer: rule.layer ?? null, why: rule.why ?? rule.row };
  return { id: 'UNCLASSIFIED', keep: true, why: 'no rule covers it: never changed' };
}

/**
 * STORED CODES (rehearsal 2026-12-19): every quoted literal the applied migrations store that carries the former name
 * ('QANDEEL_OUTPUT', 'QANDEEL_REPLY', 'qandeel_replay_media', ...). They are data in CHECK constraints, rows and
 * identity-derivation domains, so code and database must change them as ONE unit: the DB layer, never L1. A code is
 * matched as a whole word wherever it appears. The bare name is not a stored code here: 'QANDEEL' is the role value
 * (M-18, already DB), and the lowercase 'qandeel' is stored only as the personal-export speaker label inside function
 * bodies, which the DB generator rewrites, while in code it is an ordinary property key (rehearsal r3: 4 type errors).
 */
let storedCodes = null;
export function storedCodePattern() {
  if (storedCodes) return storedCodes;
  const codes = new Set();
  for (const p of trackedFiles().filter((f) => /^database\/migrations\/.+\.sql$/u.test(f))) {
    for (const m of (readText(p) ?? '').matchAll(/'((?:qandeel|QANDEEL)[A-Za-z0-9_.]*)'/gu)) codes.add(m[1]);
  }
  // Dotted keys a migration stores or reads (set_config / current_setting names such as qandeel.erasure_...) too (r7).
  const words = [...codes].filter((c) => c.includes('_') || c.includes('.')).sort((a, b) => b.length - a.length)
    .map((c) => c.replace(/\./gu, '\\.'));
  const alt = words.length ? [`(?<![A-Za-z0-9_.])(?:${words.join('|')})(?![A-Za-z0-9_])`] : [];
  storedCodes = alt.length ? new RegExp(alt.join('|'), 'u') : /$^/u;
  return storedCodes;
}

/**
 * KEPT-PATH REFERENCES (rehearsal 2026-12-19): a kept file keeps its name, so a live file that names it (a test that
 * reads a frozen canonical record, for example) must keep naming it.
 */
let keptNames = null;
export function keptFileNames(files, active) {
  if (keptNames) return keptNames;
  // Every segment (directory or file) of a kept path that carries the former name, unless a migrating path has the
  // same segment (then the name is ambiguous and the reference is classified by its token, as before).
  const segs = (p) => p.split('/').filter((s) => /qandeel/iu.test(s));
  const kept = new Set();
  const moving = new Set();
  for (const p of files) {
    if (!/qandeel/iu.test(p)) continue;
    for (const s of segs(p)) (classifyPath(p, active)?.keep ? kept : moving).add(s);
  }
  keptNames = [...kept].filter((s) => !moving.has(s)).sort((a, b) => b.length - a.length);
  return keptNames;
}

function insideKeptName(line, index, names) {
  for (const n of names) {
    for (let at = line.indexOf(n); at !== -1; at = line.indexOf(n, at + 1)) if (index >= at && index < at + n.length) return n;
  }
  return null;
}

/**
 * KEPT-TEXT PINS (rehearsal 2026-12-19): a test or verifier that asserts text a KEPT file holds (a record heading, an
 * applied migration's body, a frozen proof's source) must keep asserting it. The literal around the occurrence is
 * looked up verbatim: kept if it exists in kept text and nowhere in text that migrates (then it pins history, not code).
 */
export const isTestLike = (p) => /^tests\/|\/__tests__\/|\.(spec|test)\.[cm]?[jt]sx?$|^database\/(tests\/|verify-)/u.test(p);
let corpora = null;
function corpusOf(files, active) {
  if (corpora) return corpora;
  const kept = [];
  const moving = [];
  for (const p of files) {
    const t = readText(p);
    if (!t || !/qandeel/iu.test(t)) continue;
    const c = classifyPath(p, active);
    if (c?.keep || c?.editorial) kept.push(t); // an editorial file is unchanged by the code layers, as a kept one is
    else if (!isTestLike(p)) moving.push(t); // the assertions themselves are not what they assert about
  }
  corpora = { kept: kept.join('\n\u0000\n'), moving: moving.join('\n\u0000\n') };
  return corpora;
}

/** The literal fragment around an occurrence: up to the string / regex delimiters, regex escapes undone. */
export function literalAround(line, index, length) {
  const stop = /['"`/]/u;
  let a = index;
  while (a > 0 && !(stop.test(line[a - 1]) && line[a - 2] !== '\\')) a -= 1;
  let b = index + length;
  while (b < line.length && !(stop.test(line[b]) && line[b - 1] !== '\\')) b += 1;
  if (a === 0 || b === line.length) return ''; // not inside a literal: code, not an asserted text (rehearsal r5)
  let frag = line.slice(a, b);
  if (/\\[sdwbS]|[*+?]\)|\[\^/u.test(frag)) frag = frag.slice(0, Math.max(0, frag.search(/\\[sdwbS]|\(|\[|[*+?]/u))); // regex: the literal prefix only
  frag = frag.replace(/\\(.)/gu, '$1').replace(/^\^/u, '').replace(/\$$/u, '');
  return frag;
}

function pinsKeptText(path, line, index, length, files, active) {
  if (!files || !isTestLike(path)) return false;
  const frag = literalAround(line, index, length);
  if (frag.length < length + 6) return false; // too little context to say what it pins
  if (!/\s/u.test(frag)) return false; // an asserted TEXT is prose; a bare name or path is code, classified by its token (r7)
  const { kept, moving } = corpusOf(files, active);
  return kept.includes(frag) && !moving.includes(frag);
}

/**
 * FROZEN BLOBS (rehearsal r5): a file whose current git blob a contract pins ("byte-identical to its merged blob") is a
 * frozen artifact. Its PROSE (comments) keeps the former name; a functional occurrence still migrates, and the pinning
 * contract then fails visibly, to be re-anchored by an explicit decision, never silently.
 */
let frozen = null;
export function frozenFiles(files) {
  if (frozen) return frozen;
  const pinText = files.filter((p) => /^tests\/.+\.test\.mjs$|^database\/tests\//u.test(p)).map((p) => readText(p) ?? '').join('\n');
  frozen = new Set();
  for (const row of execFileSync('git', ['ls-files', '-s', '-z'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean)) {
    const [meta, path] = row.split('\t');
    const sha = meta.split(' ')[1];
    if (/qandeel/iu.test(readText(path) ?? '') && pinText.includes(sha)) frozen.add(path);
  }
  return frozen;
}

/** Every occurrence of the former identity in one file, classified. */
export function occurrencesOf(path, text, active, files = null) {
  const byPath = classifyPath(path, active);
  const names = files ? keptFileNames(files, active) : [];
  const out = [];
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(OCCURRENCE)) {
      const token = tokenAround(line, m.index, m[0].length);
      let c = byPath ?? classifyToken(token);
      if (!c.keep && c.layer !== 'DB' && storedCodePattern().test(token)) {
        c = { id: 'M-18B-STORED-CODE', keep: false, layer: 'DB', why: 'a value the applied migrations store: moves with the database, as one unit' };
      }
      if (!c.keep && c.id === 'M-PROSE' && files && frozenFiles(files).has(path)) {
        c = { id: 'K-FROZEN-BLOB-PROSE', keep: true, why: 'prose in a file a contract pins byte for byte' };
      }
      // RECORDED KEYS (r7): a dotted key (qandeel.routing.decisions) that a kept canonical record names is part of
      // that contract's vocabulary: code, record and the contract asserting both keep it (a stored one is DB, above).
      // Anchored to the start of the dotted name (never com.qandeel.mobile, the app ID) and never a domain.
      let key = /(?<![A-Za-z0-9_.])qandeel(?:\.[A-Za-z0-9_-]+)+/u.exec(token)?.[0];
      if (key && /^qandeel\.(?:app|com|dev|net|org)(?:\.|$)/u.test(key)) key = undefined;
      if (!c.keep && c.layer === 'L1' && key && files && corpusOf(files, active).kept.includes(key)) {
        c = { id: 'K-RECORDED-KEY', keep: true, why: `a key a kept record names (${key})` };
      }
      // The role value lowercased inside a test ID (`qandeel-lock-${subject.toLowerCase()}`) is M-18, not the prefix.
      if (!c.keep && line.slice(Math.max(0, m.index - 5), m.index) === 'lock-') {
        c = { id: 'M-18-ROLE-VALUE', keep: false, layer: 'DB', why: 'the role value, lowercased into a test ID suffix (rehearsal r5)' };
      }
      // FORMER-NAME ALIAS (rehearsal r5): written as an alternative next to its own new name (qandeel|andeel), the
      // former name is recognised on purpose; renaming it would leave andeel|andeel and stop recognising it.
      const mapped = mapName(m[0]);
      if (!c.keep && (line.includes(`${m[0]}|${mapped}`) || line.includes(`${mapped}|${m[0]}`))) {
        c = { id: 'K-FORMER-ALIAS', keep: true, why: 'the former name recognised beside the new one' };
      }
      const kept = !c.keep && insideKeptName(line, m.index, names);
      if (kept) c = { id: 'K-KEPT-PATH-REF', keep: true, why: `names the kept file ${kept}` };
      if (!c.keep && pinsKeptText(path, line, m.index, m[0].length, files, active)) {
        c = { id: 'K-KEPT-TEXT-PIN', keep: true, why: 'asserts text only a kept (historical) file holds' };
      }
      const pin = !c.keep && HISTORICAL_PINS.find((p) => (p.path === path || mapPath(p.path) === path) && p.test(line)); // also after its move (idempotence)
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
