/**
 * RECOVERY-01 Task 9.1 v1.3-A §3 — the C04#7 `\|final` artifact replayed OFFLINE (free, no network) through the production
 * release guard and its two parsers, to separate provider output / intent parser / speech parser / release guard. The
 * captured raw output (the provider's own text deltas, concatenated before any parser) is cut into small deltas; each piece
 * the guard releases is shown, then the end decision. Synthetic text only.
 *   ts-node t91-final-repro.ts <luna-texts.jsonl> <bodies dir> <conv#k>
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IncrementalReleaseGuard } from '../../../apps/api/src/model-router/incremental-release-guard';
import { stripReplyIntentMarkup } from '../../../apps/api/src/reply-intents/reply-intent-markup';

const [textsPath, bodiesDir, key] = process.argv.slice(2) as [string, string, string];
const [conv, k] = key.split('#');
const row = readFileSync(textsPath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { conv: string; k: number; released: string; raw: Array<{ n: number; raw: string }> })
  .find((r) => r.conv === conv && r.k === Number(k));
if (!row) throw new Error('no such turn');
const raw = row.raw[0]!.raw;
const bodyFile = readdirSync(bodiesDir).find((f) => f.startsWith(`${conv}-${String(k).padStart(2, '0')}-`))!;
const instructions = (JSON.parse(JSON.parse(readFileSync(join(bodiesDir, bodyFile), 'utf8')).body) as { instructions: string }).instructions;

console.log('PROVIDER OUTPUT contains \|final:', raw.includes('\|final'), '| occurrences:', raw.split('\|final').length - 1);
console.log('PROMPT contains "final":', /final/u.test(instructions));
const intents = stripReplyIntentMarkup(raw, { final: true });
console.log('INTENT PARSER (whole):', JSON.stringify(intents.kind === 'OK' ? { kind: intents.kind, counts: intents.counts, textHasFinal: intents.text.includes('\|final') } : intents));
for (const size of [1, 4, 16]) {
  const guard = new IncrementalReleaseGuard({ serverGuidance: instructions, safetyGuided: false });
  const pieces: string[] = [];
  for (let i = 0; i < raw.length; i += size) { const p = guard.push(raw.slice(i, i + size)); if (p) pieces.push(p); }
  const end = guard.end();
  console.log(`GUARD (deltas of ${size} chars): released pieces=${JSON.stringify(pieces)}`);
  console.log(`  end=${JSON.stringify({ kind: end.kind, reason: (end as { reason?: string }).reason ?? null, intents: (end as { intents?: unknown }).intents ?? null })}`);
}
console.log('PRODUCTION RELEASED (captured):', JSON.stringify(row.released));
