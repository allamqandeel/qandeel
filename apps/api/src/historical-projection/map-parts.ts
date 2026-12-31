// R3 WP2 (AM-03) - only what changed crosses the network.
//
// A map answer is mostly long lists (topics, links, what each region knows) of which almost nothing differs from the last
// answer. Each long list is cut into parts named by the digest of their own words; the phone names the parts it holds, and
// only the others are sent. The phone lays the parts out in the order THIS answer names them, so what it draws is always
// this answer, whole: a rename, a merge, a forgetting or a deletion, seen or missed, needs no message of its own, and a
// part no answer names is never drawn again. Nothing is remembered on the server, and a digest the phone does not hold is
// answered with its part.
//
// The cuts follow the words themselves (an entry whose own hash says so ends a part), so an entry added or removed changes
// one part, not all that follow it.

import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

/** A list shorter than this travels inside the answer. */
const SHORT_LIST = 24;
/** About this many entries to a part; a longer list has larger parts, so that naming them stays small. */
const PART_ENTRIES = 32;
const MOST_PARTS = 128;
/** The most part names one request may state (a phone holds a few hundred; the rest would only be sent again). */
export const MOST_HELD_PARTS = 2048;
const PART_NAME = /^[A-Za-z0-9_-]{16}$/u;

export const PARTS_KEY = '$parts';

/** What the phone says it holds (`x-andeel-held`): anything that is not a part's name is ignored. */
export function heldParts(header: string | undefined): ReadonlySet<string> {
  if (header === undefined || header.length === 0) return new Set();
  return new Set(header.split(',', MOST_HELD_PARTS).filter((name) => PART_NAME.test(name)));
}

function endsPart(entry: string, every: number): boolean {
  let h = 2166136261;
  for (let i = 0; i < entry.length; i += 1) h = Math.imul(h ^ entry.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return ((h >>> 0) % every) === 0;
}

/** The answer as text: `{"map":1, ...beside, "value":<value, long lists named by part>, "parts":{<name>:[...]}}`. */
export function packMapAnswer(value: unknown, held: ReadonlySet<string>, beside: Readonly<Record<string, unknown>> = {}): string {
  const parts: string[] = [];
  const sent = new Set<string>();
  const list = (entries: readonly string[]): string => {
    let every = PART_ENTRIES;
    while (entries.length / every > MOST_PARTS) every *= 2;
    const names: string[] = [];
    let from = 0;
    for (let i = 0; i < entries.length; i += 1) {
      if (i + 1 < entries.length && !endsPart(entries[i], every) && i + 1 - from < every * 4) continue;
      const body = `[${entries.slice(from, i + 1).join(',')}]`;
      const name = createHash('sha256').update(body).digest('base64url').slice(0, 16);
      names.push(name);
      if (!held.has(name) && !sent.has(name)) { sent.add(name); parts.push(`"${name}":${body}`); }
      from = i + 1;
    }
    return `{"${PARTS_KEY}":${JSON.stringify(names)}}`;
  };
  const pack = (node: unknown): string => {
    if (Array.isArray(node)) {
      return node.length < SHORT_LIST ? `[${node.map(pack).join(',')}]` : list(node.map((entry) => JSON.stringify(entry)));
    }
    if (node !== null && typeof node === 'object') {
      return `{${Object.entries(node).filter(([, inner]) => inner !== undefined).map(([key, inner]) => `${JSON.stringify(key)}:${pack(inner)}`).join(',')}}`;
    }
    return JSON.stringify(node);
  };
  const extra = Object.entries(beside).map(([key, inner]) => `${JSON.stringify(key)}:${JSON.stringify(inner)},`).join('');
  return `{"map":1,${extra}"value":${pack(value)},"parts":{${parts.join(',')}}}`;
}

/** The bytes to answer with, compressed when the asker reads gzip and there is something to save. */
export function mapAnswerBytes(text: string, acceptEncoding: string | undefined): { readonly bytes: Buffer; readonly encoding: 'gzip' | null } {
  const bytes = Buffer.from(text, 'utf8');
  if (bytes.length < 1024 || !/\bgzip\b/iu.test(acceptEncoding ?? '')) return { bytes, encoding: null };
  return { bytes: gzipSync(bytes, { level: 5 }), encoding: 'gzip' };
}
