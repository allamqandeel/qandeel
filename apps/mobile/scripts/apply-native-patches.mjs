#!/usr/bin/env node
/**
 * S8B-07 CP2-A.2 CP-β — the reproducible native patches of installed dependencies, applied at install (the root
 * `postinstall`). Today there is exactly one, React Native Skia 2.7.0's `fontVariations` mapping (option (a), approved
 * by the PO 2026-11-28): the declared `SkTextStyle.fontVariations` reaches skparagraph's `TextStyle::setFontArguments`.
 * A style without `fontVariations` is built exactly as before. Android and iOS compile the same patched header.
 *
 * Fail-closed and idempotent, per patch:
 *  - the package is absent (an install without the mobile workspace)  → skipped, said so;
 *  - the installed version is not the patch's                         → FAIL (an upgrade must re-decide the patch);
 *  - the file already has the patched SHA-256                         → nothing written;
 *  - the file has the original SHA-256                                → the hunk is applied by exact context, and the
 *                                                                       result must have the patched SHA-256;
 *  - anything else                                                    → FAIL, the file untouched.
 *
 * Usage: node apps/mobile/scripts/apply-native-patches.mjs [--check] [--root <dir containing node_modules>]
 *   --check  verify only (exit 1 unless every present package is patched); never writes.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

export const NATIVE_PATCHES = Object.freeze([
  Object.freeze({
    id: 'react-native-skia-2.7.0-fontVariations',
    pkg: '@shopify/react-native-skia',
    version: '2.7.0',
    file: 'cpp/api/JsiSkTextStyle.h',
    patch: join(HERE, '..', 'patches', 'react-native-skia-2.7.0-fontVariations.patch'),
    originalSha256: '11b96f43601ba4882c5c18aeadfc789ff53a24d4e36617edec814f74dcfed0da',
    patchedSha256: '7cee09e9b5bb686bee4b6161c91af86521e61f3c3e8cb7a86a1413e57b4747d4',
  }),
]);

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const lf = (text) => text.replace(/\r\n/g, '\n');

/** Applies a unified diff of ONE file to `source` by exact context (every hunk must match where it says, or it throws). */
export function applyUnifiedDiff(source, diff) {
  const lines = source.split('\n');
  const hunks = [];
  let hunk = null;
  for (const line of lf(diff).split('\n')) {
    const head = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (head !== null) { hunk = { start: Number(head[1]), old: [], neu: [] }; hunks.push(hunk); continue; }
    if (hunk === null || line.startsWith('--- ') || line.startsWith('+++ ')) continue;
    if (line.startsWith('+')) hunk.neu.push(line.slice(1));
    else if (line.startsWith('-')) hunk.old.push(line.slice(1));
    else if (line.startsWith(' ')) { hunk.old.push(line.slice(1)); hunk.neu.push(line.slice(1)); }
    else if (line === '') continue;
    else throw new Error(`unsupported diff line: ${line}`);
  }
  if (hunks.length === 0) throw new Error('the patch has no hunk');
  let offset = 0;
  for (const h of hunks) {
    const at = h.start - 1 + offset;
    const found = lines.slice(at, at + h.old.length);
    if (found.length !== h.old.length || found.some((l, i) => l !== h.old[i])) throw new Error(`hunk @@ -${h.start} does not match its context`);
    lines.splice(at, h.old.length, ...h.neu);
    offset += h.neu.length - h.old.length;
  }
  return lines.join('\n');
}

/** One patch against the install rooted at `root`: { id, state: 'absent' | 'patched' | 'applied' | 'unpatched' }. */
export function applyNativePatch(p, root, { check = false } = {}) {
  const dir = join(root, 'node_modules', ...p.pkg.split('/'));
  if (!existsSync(join(dir, 'package.json'))) return { id: p.id, state: 'absent' };
  const version = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version;
  if (version !== p.version) throw new Error(`${p.id}: installed ${p.pkg} is ${version}, the patch is for ${p.version} — re-decide the patch before upgrading`);
  const target = join(dir, ...p.file.split('/'));
  const source = readFileSync(target, 'utf8');
  const have = sha256(source);
  if (have === p.patchedSha256) return { id: p.id, state: 'patched' };
  if (have !== p.originalSha256) throw new Error(`${p.id}: ${p.file} has SHA-256 ${have}, neither the original nor the patched file — left untouched`);
  if (check) return { id: p.id, state: 'unpatched' };
  const out = applyUnifiedDiff(source, readFileSync(p.patch, 'utf8'));
  if (sha256(out) !== p.patchedSha256) throw new Error(`${p.id}: the patched result has SHA-256 ${sha256(out)}, not ${p.patchedSha256} — left untouched`);
  writeFileSync(`${target}.partial`, out, 'utf8');
  renameSync(`${target}.partial`, target);
  return { id: p.id, state: 'applied' };
}

function main(argv) {
  const check = argv.includes('--check');
  const r = argv.indexOf('--root');
  const root = resolve(r === -1 ? join(HERE, '..', '..', '..') : argv[r + 1]);
  let ok = true;
  for (const p of NATIVE_PATCHES) {
    const res = applyNativePatch(p, root, { check });
    if (res.state === 'unpatched') ok = false;
    console.log(`native patch ${res.id}: ${res.state}`);
  }
  if (!ok) { console.error('native patches: not applied (run npm install, or node apps/mobile/scripts/apply-native-patches.mjs)'); process.exit(1); }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`native patches: FAILED — ${e.message}`); process.exit(1); }
}
