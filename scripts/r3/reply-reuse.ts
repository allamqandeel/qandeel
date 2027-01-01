// ANDEEL R3 WP4-B - how much of a Personal reply's request the provider can reuse as one written conversation grows. Free and pure: the
// product's own assembler and rendering over a made conversation; no database, no network. <out.json> [exchanges, default 400]
import { writeFileSync } from 'node:fs';
import { CONVERSATION_READ_PAGE } from '../../apps/api/src/conversation/context-builder.service';
import { rankEarlierExchanges } from '../../apps/api/src/conversation/earlier-exchanges';
import { IntegratedContextBudgetAssemblerService } from '../../apps/api/src/intelligence-runtime/integrated-context-budget-assembler.service';
import { renderModelRequest } from '../../apps/api/src/model-router/personal-request';
import { estimateInputTokens } from '../../apps/api/src/model-router/input-token-estimate';

const [out, count] = [process.argv[2], Number(process.argv[3] ?? 400)];
let x = 12345; const r = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
const letters = 'بتثجحخدرزسشصضطعغفقكلمنهوي';
const vocabulary = Array.from({ length: 3000 }, () => Array.from({ length: 3 + Math.floor(r() * 4) }, () => letters[Math.floor(r() * letters.length)]).join(''));
// A few words are said all the time and most are rare, as in any language.
const words = (n: number) => Array.from({ length: n }, () => vocabulary[Math.floor(vocabulary.length * r() ** 3)]).join(' ');
const exchanges = Array.from({ length: count }, () => ({ user: words(8 + Math.floor(r() * 30)), reply: words(25 + Math.floor(r() * 50)) }));
const items = exchanges.map((_, i) => (i % 3 === 0 ? [{ h: `m${i}`, kind: 'TOLD', about: 'THIS_PERSON', state: 'CURRENT', statement: words(15), said: '2027-01-01' }] : []));
const assembler = new IntegratedContextBudgetAssemblerService({ recordContextBudgetBytes() {}, recordContextBudgetSourceDecision() {} } as never);
let before: string[] = []; const rows: object[] = [];
for (let i = 1; i < count; i += 1) {
  const page = exchanges.slice(Math.max(0, i - CONVERSATION_READ_PAGE), i); const message = exchanges[i].user;
  const { request } = assembler.assemble({ path: 'FAST', instructionSet: 'x', instructions: 'i'.repeat(20000), currentUserContent: message, locale: 'ar', latencyBudgetMs: 1,
    messages: [...page.flatMap(({ user, reply }) => [{ role: 'USER' as const, content: user }, { role: 'ASSISTANT' as const, content: reply }]), { role: 'USER', content: message }],
    earlierExchanges: (older: never) => rankEarlierExchanges(older, message), knowledgePlaced: exchanges.slice(0, i).flatMap(({ user }, k) => (items[k].length ? [{ said: user, items: items[k] }] : [])).slice(-100),
    moment: { now: `turn ${i}` } } as never);
  const rendered = renderModelRequest(request); const mine = (rendered as { repeatedTo?: readonly number[] }).repeatedTo
    ?? rendered.messages.flatMap(({ role }, index) => (role === 'USER' && index < rendered.messages.length - 1 ? [index] : [])).slice(-2);
  const marks = [rendered.prefix![0], rendered.prefix!.join(''), ...mine.map((at) => rendered.prefix!.join('') + rendered.messages.slice(0, at + 1).map(({ content }) => content).join(''))];
  const whole = rendered.instructions + rendered.messages.map(({ content }) => content).join('');
  const reused = marks.filter((m) => before.includes(m)).pop() ?? '';
  const size = estimateInputTokens(whole); const [kept, marked] = [estimateInputTokens(reused), estimateInputTokens(marks[marks.length - 1])];
  rows.push({ i, size, reused: kept, usd: (kept * 0.01 + (marked - kept) * 0.125 + (size - marked) * 0.1) / 1e6 }); before = marks;
}
writeFileSync(out, JSON.stringify(rows));
const mean = (from: number, to: number) => { const part = rows.slice(from, to) as { size: number; reused: number; usd: number }[]; const m = (k: 'size' | 'reused' | 'usd') => part.reduce((s, row) => s + row[k], 0) / part.length;
  return `${from}-${to}: size ${Math.round(m('size'))} reused ${Math.round(m('reused'))} usd ${m('usd').toFixed(5)}`; };
console.log([[10, 50], [80, 120], [180, 220], [count - 60, count - 1]].map(([a, b]) => mean(a, b)).join('\n'));
