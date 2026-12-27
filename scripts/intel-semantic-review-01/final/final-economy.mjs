// ANDEEL - final evaluation: what each version costs, apart from how good it is. Confirmed cost, unresolved reservations and the guard's careful
// figure stand in three separate columns and are never added into one "cost". Reads a finished run; sends nothing.
//   node final-economy.mjs <run folder>...
import { existsSync, readFileSync } from 'node:fs'; import { join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
const json = (f) => JSON.parse(readFileSync(f, 'utf8')); const lines = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : []);
const r6 = (x) => Math.round(x * 1e6) / 1e6; const sum = (l, f) => l.reduce((t, x) => t + Number(f(x) ?? 0), 0); const pct = (l, p) => { const s = [...l].sort((a, b) => a - b); return s.length === 0 ? null : Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]); };
/** `attempts`: the guard's records. Confirmed: the provider reported its usage. Unresolved: no usage came back, so the whole reservation is charged. */
export function moneyOf(attempts) { const reported = attempts.filter((a) => a.usage); const open = attempts.filter((a) => !a.usage); return { confirmedUsd: r6(sum(reported, (a) => a.actualUsd)), unresolvedUsd: r6(sum(open, (a) => a.actualUsd ?? a.reservationUsd)), guardUsd: r6(sum(attempts, (a) => a.actualUsd ?? a.reservationUsd)), requests: attempts.length, unresolvedRequests: open.length }; }
export function economyOf(dir) {
  const final = json(join(dir, 'final.json')); const calls = json(join(dir, 'calls.json')); const turns = json(join(dir, 'turns.json')); const known = json(join(dir, 'understanding.json')); const sent = lines(join(dir, 'requests.jsonl')); const spend = join(dir, '..', '..', '..', 'spend', final.mode, dir.replace(/[\\/]+$/u, '').split(/[\\/]/u).at(-1), 'spend-state.json');
  const money = moneyOf(json(spend).attempts); const messages = turns.filter((t) => !t.error).length; const llm = calls.filter((c) => !/EMBEDDING/u.test(c.role)); const kind = (c) => (/EMBEDDING/u.test(c.role) ? 'search' : /REPLY/u.test(c.role) ? 'conversation' : 'background');
  const u = (c, ...k) => k.map((x) => c.usage?.[x]).find((x) => x !== undefined) ?? 0; const input = sum(llm, (c) => u(c, 'input', 'promptTokens')); const memories = (known.memories ?? []).filter((m) => m.status === 'ACTIVE');
  const per = (x) => (messages === 0 ? null : r6(x / messages)); const minute = turns.length < 2 ? null : (turns.at(-1).startedAt - turns[0].startedAt) / 60_000;
  return { run: final.run, mode: final.mode, messages,
    money: { ...money, confirmedPerMessage: per(money.confirmedUsd), unresolvedPerMessage: per(money.unresolvedUsd), guardPerMessage: per(money.guardUsd), guardPerThousandMessages: per(money.guardUsd * 1000) },
    requestsPerMessage: { all: per(calls.length), ...Object.fromEntries(['conversation', 'background', 'search'].map((k) => [k, per(calls.filter((c) => kind(c) === k).length)])) },
    tokensPerMessage: { input: per(input), cached: per(sum(llm, (c) => u(c, 'cached'))), cacheWritten: per(sum(llm, (c) => u(c, 'cacheWrite'))), output: per(sum(llm, (c) => u(c, 'output'))), reasoning: per(sum(llm, (c) => u(c, 'reasoning', 'reasoningTokens'))), embedding: per(sum(calls.filter((c) => kind(c) === 'search'), (c) => u(c, 'promptTokens', 'input'))) }, cachedShare: input === 0 ? null : r6(sum(llm, (c) => u(c, 'cached')) / input),
    byRole: Object.fromEntries([...new Set(calls.map((c) => c.role))].sort().map((role) => { const mine = calls.filter((c) => c.role === role); return [role, { requests: mine.length, usd: r6(sum(mine, (c) => c.usd)) }]; })),
    replyMs: { median: pct(turns.map((t) => t.replyMs), 0.5), p95: pct(turns.map((t) => t.replyMs), 0.95) }, backgroundMs: { median: pct(llm.filter((c) => kind(c) === 'background' && c.ms).map((c) => c.ms), 0.5), p95: pct(llm.filter((c) => kind(c) === 'background' && c.ms).map((c) => c.ms), 0.95) }, searchMs: { median: pct(calls.filter((c) => kind(c) === 'search' && c.ms).map((c) => c.ms), 0.5) }, runMinutes: minute === null ? null : Math.round(minute * 10) / 10,
    suppliedBytesPerRequest: { conversation: pct(calls.filter((c) => kind(c) === 'conversation').map((c) => c.bytes), 0.5), background: pct(calls.filter((c) => kind(c) === 'background').map((c) => c.bytes), 0.5) },
    failures: { timedOut: sent.filter((s) => /Abort|Timeout/iu.test(s.error ?? '')).length, httpErrors: sent.filter((s) => s.status !== null && s.status >= 400).length, unansweredMessages: turns.length - messages }, held: { knowledge: memories.length, understandings: (known.readings ?? []).length },
    // Only after reading says which knowledge was useful (final-read.mjs KNOWN); never from its number alone.
    costPerUsefulKnowledge: null };
}
export const perUseful = (guardUsd, useful) => (useful > 0 ? r6(guardUsd / useful) : null);

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) for (const d of process.argv.slice(2)) console.log(JSON.stringify(economyOf(resolve(d)), null, 1));
