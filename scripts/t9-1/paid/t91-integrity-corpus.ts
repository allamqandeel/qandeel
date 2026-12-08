/**
 * RECOVERY-01 Task 9.1 v1.4 §1 / §6 (QAN-BL-VOICE-14) — OFFLINE (free, no network) replay of EVERY captured raw provider
 * output of the v1.3 paid runs through the production release guard and its two parsers, the way the router drives them:
 * the raw output is cut into deltas of several sizes (chunk-boundary independence); the router's stop rules are simulated
 * (a stream that reached its bound completes only when the message was whole; with the v1.4 correction the router stops
 * reading as soon as the message has ended). For each reply it reports what the person would hear, whether any protocol
 * text is in it, the action kept, and whether every chunking agrees. Synthetic conversations only; nothing is sent anywhere.
 *   ts-node t91-integrity-corpus.ts <out.json> <texts.jsonl>...
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { IncrementalReleaseGuard } from '../../../apps/api/src/model-router/incremental-release-guard';

interface Row { conv?: string; k?: number; source?: string; variant?: string; raw?: Array<{ raw: string; status?: string; incomplete?: string }> | string; text?: string; status?: string; incomplete?: string | null }

/** Protocol text the person must never hear: a marker opener or closing, a channel word with its colon, a role or special token, an escaped pipe. */
const PROTOCOL = /\[\[|\]\]|act:|pref:|said:|speech:|say:|<\||\|>|\\\|/u;
const SIZES = [1, 2, 3, 4, 7, 16, 64];

const [out, ...files] = process.argv.slice(2) as [string, ...string[]];
const cases: Array<{ file: string; key: string; raw: string; bound: boolean }> = [];
for (const file of files) {
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    const row = JSON.parse(line) as Row;
    const key = row.conv !== undefined ? `${row.conv}#${row.k}` : `${row.source}/${row.variant}`;
    if (Array.isArray(row.raw)) for (const r of row.raw) cases.push({ file, key, raw: r.raw, bound: r.status === 'incomplete' && r.incomplete === 'max_output_tokens' });
    else if (typeof row.text === 'string') cases.push({ file, key, raw: row.text, bound: row.status === 'incomplete' && row.incomplete === 'max_output_tokens' });
  }
}

type Guard = IncrementalReleaseGuard & { messageEnded?: boolean; messageWholeAtBound?: boolean; endsInsideIntentMarker?: boolean };
const results = cases.map((c) => {
  const runs = SIZES.map((size) => {
    const guard = new IncrementalReleaseGuard({ serverGuidance: '', safetyGuided: false }) as Guard;
    let heard = '';
    let stoppedAtMessageEnd = false;
    for (let i = 0; i < c.raw.length; i += size) {
      heard += guard.push(c.raw.slice(i, i + size));
      if (guard.messageEnded === true) { stoppedAtMessageEnd = true; break; }
    }
    // The router: a stream that reached its output bound completes only when the words were already whole.
    const whole = guard.messageWholeAtBound ?? guard.endsInsideIntentMarker ?? false;
    if (c.bound && !stoppedAtMessageEnd && !whole) return { size, outcome: 'WITHHELD_TAIL/TRUNCATED', heard, action: null as string | null, rejected: 0 };
    const end = guard.end();
    if (end.kind === 'COMPLETE') {
      heard += end.tail;
      return { size, outcome: 'COMPLETE', heard, action: end.intents.action ? JSON.stringify(end.intents.action) : null, rejected: end.intents.rejectedActions ?? 0, text: end.text };
    }
    return { size, outcome: `${end.kind}/${end.reason}`, heard, action: null, rejected: 0 };
  });
  const first = runs[0]!;
  const agree = runs.every((r) => r.outcome === first.outcome && r.heard === first.heard && r.action === first.action);
  return {
    file: c.file.split(/[\\/]/u).slice(-2).join('/'), key: c.key, bound: c.bound, outcome: first.outcome, heard: first.heard,
    protocolInHeard: runs.some((r) => PROTOCOL.test(r.heard)), heardIsText: 'text' in first ? first.heard === first.text : null,
    action: first.action, rejectedActions: first.rejected, chunkingsAgree: agree,
  };
});
const summary = {
  replies: results.length,
  protocolInHeard: results.filter((r) => r.protocolInHeard).map((r) => `${r.file} ${r.key}`),
  chunkingDisagree: results.filter((r) => !r.chunkingsAgree).map((r) => `${r.file} ${r.key}`),
  outcomes: results.reduce<Record<string, number>>((m, r) => ({ ...m, [r.outcome]: (m[r.outcome] ?? 0) + 1 }), {}),
  actionsKept: results.filter((r) => r.action !== null).length,
  heardDiffersFromText: results.filter((r) => r.heardIsText === false).map((r) => `${r.file} ${r.key}`),
};
writeFileSync(out, JSON.stringify({ summary, results }, null, 1));
console.log(JSON.stringify(summary, null, 1));
