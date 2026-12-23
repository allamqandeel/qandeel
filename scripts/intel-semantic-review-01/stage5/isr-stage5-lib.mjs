// ISR-01 ARC 2 / Stage 5 evaluation tooling: what the Stage 5 tools share. Reads files only: no network, no database, no
// provider, no write under a run directory. Nothing here is imported by the product.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function parseArgs(argv, known) {
  const args = {};
  for (const a of argv) {
    const m = /^--([a-z0-9-]+)(?:=([\s\S]+))?$/u.exec(a);
    if (!m || !known.includes(m[1]) || m[1] in args) throw new Error(`unknown or repeated option ${a}`);
    args[m[1]] = m[2] ?? true;
  }
  return args;
}
/** A sealed path is never opened by a Stage 5 tool. */
export function refuseSealed(path) {
  if (/sealed/iu.test(String(path))) throw new Error('a sealed path is never opened by this tool');
  return path;
}
export const readJson = (file) => JSON.parse(readFileSync(refuseSealed(file), 'utf8'));
export const readJsonl = (file) => readFileSync(refuseSealed(file), 'utf8').split(/\r?\n/u).filter((l) => l.trim() !== '').map((l) => JSON.parse(l));

/** The text of one message, whichever way the adapter carries it (a string, or typed parts). */
export function messageText(message) {
  const c = message?.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((p) => (typeof p === 'string' ? p : String(p?.text ?? ''))).join('');
  return '';
}

/** One stored run: the requests, the replies, the turns and the calls, indexed by turn id. */
export function readRun(dir) {
  const maybe = (name, read = readJson) => (existsSync(join(refuseSealed(dir), name)) ? read(join(dir, name)) : null);
  const briefs = maybe('briefs.jsonl', readJsonl) ?? [];
  const replies = maybe('replies.json') ?? [];
  const turns = maybe('turns.json') ?? [];
  const calls = maybe('calls.json') ?? [];
  const by = (rows) => new Map(rows.map((r) => [r.turn, r]));
  // A turn may have more than one request (a retry): the last one is the one that answered.
  return { dir, briefs, briefOf: by(briefs), replyOf: by(replies), turnOf: by(turns), callOf: by(calls.filter((c) => c.role === 'LUNA_REPLY')), calls, order: turns.length > 0 ? turns.map((t) => t.turn) : briefs.map((b) => b.turn) };
}
export const caseTurns = (theCase) => theCase.conversations.flatMap((c) => c.turns.map((t) => ({ conversation: c.id, day: c.day, channel: c.channel, ...t })));

// The product's own conservative estimate (model-router/input-token-estimate.ts), read from its source so that it is one figure.
const WEIGHTS_FILE = new URL('../../../apps/api/src/model-router/input-token-estimate.ts', import.meta.url);
let weights = null;
export function estimateTokens(text) {
  if (!weights) {
    const source = readFileSync(WEIGHTS_FILE, 'utf8');
    const w = (name) => { const m = new RegExp(`${name}:\\s*(\\d+)`, 'u').exec(source); if (!m) throw new Error(`the estimate's ${name} was not found`); return Number(m[1]); };
    weights = { latin: w('LATIN_LETTER_PER_BYTE'), arabic: w('ARABIC_LETTER'), space: w('ASCII_SPACE'), punct: w('ASCII_PUNCTUATION'), digit: w('DIGIT'), nl: w('NEWLINE_OR_OTHER_SPACE'), other: w('OTHER_PUNCTUATION'), rest: w('OTHER_PER_BYTE') };
  }
  let units = 0;
  for (const ch of String(text)) {
    if (/\p{Script=Latin}/u.test(ch)) units += weights.latin * Buffer.byteLength(ch);
    else if (/[\p{Script=Arabic}\p{M}]/u.test(ch) && /[\p{L}\p{M}]/u.test(ch)) units += weights.arabic;
    else if (ch === ' ') units += weights.space;
    else if (/\p{Nd}/u.test(ch)) units += weights.digit;
    else if (/\s/u.test(ch)) units += weights.nl;
    else if (/[!-~]/u.test(ch)) units += weights.punct;
    else if (/\p{P}/u.test(ch)) units += weights.other;
    else units += weights.rest * Buffer.byteLength(ch);
  }
  return Math.ceil(units / 100);
}
/** A run directory's figures for one turn that a reader needs beside a reply. */
export const cell = (text) => String(text ?? '—').replace(/\|/gu, '\\|').replace(/\r?\n/gu, '<br>');
export const fence = (text) => { const ticks = '`'.repeat(Math.max(3, ...[...String(text).matchAll(/`+/gu)].map((m) => m[0].length + 1))); return `${ticks}text\n${text}\n${ticks}`; };
