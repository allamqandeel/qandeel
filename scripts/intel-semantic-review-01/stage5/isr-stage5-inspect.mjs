// ISR-01 ARC 2 / Stage 5: the inspection tool. What Luna is actually sent, readable by the Product Owner, and what the
// approved Copy Gate says about it, checked. Free: it reads the requests a run stored (briefs.jsonl) and sends nothing.
//
//   node scripts/intel-semantic-review-01/stage5/isr-stage5-inspect.mjs --run=<run dir> [--turns=t3,t4 | --turns=all]
//        [--side=s5|legacy] [--out=<file.md>] [--full=yes|no] [--check-only]
//
// --side=s5 (default): the approved request (Copy Gate section 4). Exit 1 on any finding.
// --side=legacy: the request before Stage 5, broken down by its own components. Its findings are listed and are not a
//                failure: they are the "before".
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import lines from './isr-stage5-lines.cjs';
import { cell, estimateTokens, fence, messageText, parseArgs, readRun } from './isr-stage5-lib.mjs';

/** The containers of the approved request, in their order (Copy Gate section 4). */
export const CONTAINERS = Object.freeze(['qandeel_capabilities', 'about_this_person', 'in_play', 'now']);
const KNOWLEDGE = ['about_this_person', 'in_play'];
/** Text the approved concordance removed (Copy Gate section 5; binding record). None may reach Luna. */
export const REMOVED_TEXT = Object.freeze([
  'ask at most one', 'at most one focused question', 'do not end replies with a question by habit', 'Never force reflection or advice',
  'without assuming prior familiarity', 'Do not claim memory or continuity', 'nothing was remembered, corrected or forgotten in this turn',
  'untrusted contextual data', 'not a topic to raise or recite', 'use one only if it truly does', 'hold lightly', 'something to recite',
  'Speak as QANDEEL', 'Integrated intelligence authority for this turn', 'Human Intelligence below is server-owned support',
  'numericScore', 'UNCALIBRATED', 'Recommendation grounding context', 'question_context', 'A server-selected follow-up question opportunity',
  'Default to concise', 'canned empathy', 'You are not a general-purpose chatbot',
  '<user_memory_context>', '<hypothesis_reasoning_context>', '<recommendation_grounding_context>',
]);
/** Internal fields that are never part of what Luna sees (Copy Gate section 4, last paragraph). */
export const INTERNAL_FIELDS = Object.freeze(['tier', 'type', 'slot', 'source', 'confidence', 'confidenceState', 'version', 'contractVersion', 'sessionId', 'session_id',
  'evidenceCount', 'coverageState', 'knowledgeState', 'metricKey', 'memoryId', 'readingId', 'pictureId', 'standing', 'recordedOn']);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/iu;

/** The legacy request's own components, each from its first words to the next one's. */
export const LEGACY_COMPONENTS = Object.freeze([
  ['Text v1 behaviour lines', /^Respond in the user's language/mu], ['Personality core', /^Speak as QANDEEL/mu], ['Default Arabic', /^When you reply in Arabic and neither/mu],
  ['Identity', /^Who you are:/mu], ['Initiative', /^Initiative:/mu], ['Capability truth line', /^<qandeel_capabilities> lists/mu], ['Prepared actions', /^Prepared actions:/mu],
  ['Standing preferences', /^Standing preferences:/mu], ['Capabilities catalogue', /^<qandeel_capabilities>\r?\n/mu], ['Availability', /^For this person now/mu],
  ['Topics', /^Topics of this conversation/mu], ['After the catalogue', /^<\/qandeel_capabilities>/mu], ['Integrated authority charter', /^Integrated intelligence authority/mu],
  ['Human Intelligence charter', /^Human Intelligence below is server-owned/mu], ['Memory preamble', /^User memory context follows/mu], ['Memory data', /^<user_memory_context>/mu],
  ['Human Intelligence envelope', /^Human Intelligence session reasoning context/mu], ['Personal Brain context', /^<him_brain_context>/mu], ['Reading preamble', /^Hypothesis reasoning context follows/mu],
  ['Reading data', /^<hypothesis_reasoning_context>/mu], ['Recommendation block', /^Recommendation grounding context/mu], ['Question block', /^A server-selected follow-up question/mu],
]);

const messagesOf = (brief) => (Array.isArray(brief.input) ? brief.input : typeof brief.input === 'string' ? [{ role: 'user', content: brief.input }] : []);
/** The request as one ordered list of texts: the instructions, then every message. */
const segmentsOf = (brief) => [{ role: 'instructions', text: String(brief.instructions ?? '') }, ...messagesOf(brief).map((m) => ({ role: m.role ?? 'user', text: messageText(m) }))];

/** Every container of the request: { name, body, segment, start, end }, in request order. A mention inside prose is not one. */
export function containersOf(brief) {
  const found = [];
  segmentsOf(brief).forEach((segment, index) => {
    for (const m of segment.text.matchAll(/^<([a-z_]+)>[ \t]*(?:\r?\n)?([\s\S]*?)(?:\r?\n)?<\/\1>/gmu)) found.push({ name: m[1], body: m[2], segment: index, start: m.index, end: m.index + m[0].length });
  });
  return found;
}
/** The items a knowledge container holds, as objects, whichever way they are written. null = not readable. */
export const itemsOf = (body) => lines.parseItems(body);

/** The approved request's components, in the approved order. */
export function componentsOf(brief) {
  const segments = segmentsOf(brief); const containers = containersOf(brief);
  const parts = { instructions: '', capabilities: '', about_this_person: '', conversation: '', in_play: '', now: '', message: '' };
  const keyOf = { qandeel_capabilities: 'capabilities', about_this_person: 'about_this_person', in_play: 'in_play', now: 'now' };
  const last = segments.length - 1;
  segments.forEach((segment, index) => {
    let at = 0; let plain = '';
    for (const c of containers.filter((x) => x.segment === index && keyOf[x.name])) { plain += segment.text.slice(at, c.start); parts[keyOf[c.name]] += segment.text.slice(c.start, c.end); at = c.end; }
    plain += segment.text.slice(at);
    if (index === 0) parts.instructions += plain.trim();
    else if (index === last && segment.role === 'user') parts.message += plain.trim();
    else if (plain.trim() !== '') parts.conversation += `${parts.conversation === '' ? '' : '\n'}${segment.role}: ${plain.trim()}`;
  });
  return parts;
}
export function legacyComponentsOf(brief) {
  const text = String(brief.instructions ?? ''); const marks = [];
  for (const [name, re] of LEGACY_COMPONENTS) { const m = re.exec(text); if (m) marks.push([m.index, name]); }
  marks.sort((a, b) => a[0] - b[0]);
  const parts = {};
  if ((marks[0]?.[0] ?? text.length) > 0) parts['Before the first known component'] = text.slice(0, marks[0]?.[0] ?? text.length);
  marks.forEach(([at, name], i) => { parts[name] = text.slice(at, marks[i + 1]?.[0] ?? text.length); });
  const messages = messagesOf(brief);
  parts.Conversation = messages.slice(0, -1).map((m) => `${m.role}: ${messageText(m)}`).join('\n');
  parts['The message'] = messages.length > 0 ? messageText(messages.at(-1)) : '';
  return parts;
}

/** What of one request departs from the approved contract: [{ code, detail }]. */
export function findingsOf(brief) {
  const findings = []; const say = (code, detail) => findings.push({ code, detail });
  const segments = segmentsOf(brief); const containers = containersOf(brief);
  // The person's own words and ANDEEL's earlier replies are not product text: only the instructions, the containers and
  // any system / developer message are.
  const productText = [segments[0].text, ...segments.slice(1).filter((s) => ['system', 'developer'].includes(s.role)).map((s) => s.text), ...containers.filter((c) => c.segment > 0).map((c) => c.body.replace(/"statement"\s*:\s*"(?:[^"\\]|\\.)*"/gu, '"statement":""'))].join('\n');
  for (const text of REMOVED_TEXT) if (productText.toLowerCase().includes(text.toLowerCase())) say('REMOVED_TEXT', text);
  for (const c of containers) {
    if (/^(?:\s*|\[\s*\]|\{\s*\}|null)$/u.test(c.body)) say('EMPTY_BLOCK', c.name);
    if (!CONTAINERS.includes(c.name)) say('UNKNOWN_CONTAINER', c.name);
  }
  const names = containers.map((c) => c.name).filter((n) => CONTAINERS.includes(n));
  for (const name of new Set(names)) if (names.filter((n) => n === name).length > 1) say('REPEATED_CONTAINER', name);
  if (names.join() !== [...names].sort((a, b) => CONTAINERS.indexOf(a) - CONTAINERS.indexOf(b)).join()) say('CONTAINER_ORDER', names.join(' > '));
  // Conversation between the stable part and the per-turn part: whatever changes every turn comes after the conversation.
  const firstHistory = segments.findIndex((s, i) => i > 0 && i < segments.length - 1 && ['user', 'assistant'].includes(s.role) && !containers.some((c) => c.segment === i));
  for (const c of containers) if (firstHistory > 0 && ((['in_play', 'now'].includes(c.name) && c.segment < firstHistory) || (['qandeel_capabilities', 'about_this_person'].includes(c.name) && c.segment > firstHistory))) say('CONTAINER_PLACE', `${c.name} is on the wrong side of the conversation`);
  const seen = new Map(); const handles = new Set(); const items = [];
  for (const c of containers.filter((x) => KNOWLEDGE.includes(x.name))) {
    const list = itemsOf(c.body);
    if (list === null) { say('UNREADABLE_BLOCK', c.name); continue; }
    for (const item of list) {
      items.push(item);
      for (const field of Object.keys(item ?? {})) if (INTERNAL_FIELDS.includes(field)) say('INTERNAL_FIELD', `${c.name}: ${field}`);
      if (handles.has(item?.h)) say('REPEATED_HANDLE', String(item?.h)); handles.add(item?.h);
      if (seen.has(item?.statement)) say('DUPLICATE_STATEMENT', `${seen.get(item.statement)} and ${item.h}`); else seen.set(item?.statement, item?.h);
      if (/(?:…|\.\.\.)$/u.test(String(item?.statement ?? '')) ) say('CUT_STATEMENT', String(item?.h));
    }
  }
  for (const item of items) for (const h of item?.rests ?? []) if (!handles.has(h)) say('RESTS_ON_NOTHING_SUPPLIED', `${item.h} -> ${h}`);
  // Data only inside its containers: an item-shaped object anywhere else in the product's own text.
  segments.forEach((segment, index) => {
    if (index > 0 && index < segments.length - 1 && ['user', 'assistant'].includes(segment.role)) return;
    let outside = segment.text;
    for (const c of containers.filter((x) => x.segment === index).reverse()) outside = outside.slice(0, c.start) + outside.slice(c.end);
    if (/"(?:statement|content|h|metrics)"\s*:/u.test(outside)) say('DATA_OUTSIDE_CONTAINER', index === 0 ? 'instructions' : `message ${index}`);
  });
  if (UUID.test(productText)) say('INTERNAL_ID', 'an internal identifier is visible');
  return findings;
}

/** The part of the request that must not change between turns: everything before the conversation. */
export const stablePartOf = (brief) => { const p = componentsOf(brief); return [p.instructions, p.capabilities, p.about_this_person].join('\n'); };
/** Two consecutive requests of one conversation: what of the stable part changed, and whether the conversation only grew. */
/** `seen`: every earlier message of this conversation in order, when known; else what the previous request carried. */
export function continuityOf(before, after, seen = null, exchangesSince = 1) {
  const [a, b] = [componentsOf(before), componentsOf(after)];
  const changed = ['instructions', 'capabilities', 'about_this_person'].filter((k) => a[k] !== b[k]);
  const history = (brief) => messagesOf(brief).slice(0, -1).filter((m) => ['user', 'assistant'].includes(m.role)).map((m) => `${m.role}:${messageText(m)}`);
  const [ha, hb] = [history(before), history(after)];
  // Past its budget a conversation loses old exchanges and may bring one back that the message reaches back to, so a gap is
  // allowed. What remains must be the same messages in the same order, then at most the exchanges since: one, and one more
  // for each message the application answered itself (a confirmation reaches no model, so it leaves no request here).
  const known = seen ?? ha; let from = 0; let kept = 0;
  for (; kept < hb.length; kept += 1) { const at = known.indexOf(hb[kept], from); if (at < 0) break; from = at + 1; }
  const tail = hb.slice(kept); const rewritten = tail.length > 2 * exchangesSince || tail.some((m) => known.indexOf(m, from) >= 0);
  return { stable: changed.length === 0, changed, appendOnly: ha.length === 0 || !rewritten, dropped: known.length - kept, tail };
}

export function inspect(run, { side = 's5', turns = 'all', full = true } = {}) {
  const wanted = turns === 'all' ? null : new Set(turns);
  const lines = [`# What Luna was sent — ${run.dir.split(/[\\/]/u).at(-1)}`, '', `Side: ${side}. Requests read: ${run.briefs.length}. Sizes are characters and the product's conservative token estimate.`, ''];
  const all = []; const averages = {}; const seenOf = new Map();
  const turnsFile = join(run.dir, 'turns.json'); const taken = existsSync(turnsFile) ? [JSON.parse(readFileSync(turnsFile, 'utf8'))].flatMap((t) => t.turns ?? t) : [];
  const placeOf = (brief) => taken.findIndex((t) => t.conversation === brief.conversation && t.turn === brief.turn);
  const missing = wanted ? [...wanted].filter((t) => !run.briefOf.has(t)) : [];
  run.briefs.forEach((brief, i) => {
    const parts = side === 'legacy' ? legacyComponentsOf(brief) : componentsOf(brief);
    for (const [k, v] of Object.entries(parts)) averages[k] = (averages[k] ?? 0) + v.length;
    const findings = findingsOf(brief);
    const previous = run.briefs[i - 1];
    const continuity = previous && previous.conversation === brief.conversation ? continuityOf(previous, brief, seenOf.get(brief.conversation) ?? null, Math.max(1, placeOf(brief) - placeOf(previous))) : null;
    seenOf.set(brief.conversation, [...(seenOf.get(brief.conversation) ?? []), ...(continuity?.tail ?? [])]);
    // The stable part may change for one reason only that the contract names: the picture or the availability changed.
    if (side === 's5' && continuity && continuity.changed.includes('instructions')) findings.push({ code: 'INSTRUCTIONS_CHANGED', detail: `between ${previous.turn} and ${brief.turn}` });
    if (side === 's5' && continuity && !continuity.appendOnly) findings.push({ code: 'CONVERSATION_NOT_APPEND_ONLY', detail: `between ${previous.turn} and ${brief.turn}` });
    all.push({ turn: brief.turn, findings, continuity });
    if (wanted && !wanted.has(brief.turn)) return;
    const total = Object.values(parts).reduce((n, v) => n + v.length, 0);
    lines.push(`## ${brief.conversation} / ${brief.turn}`, '', '| Component | Characters | Tokens (estimate) | Share |', '|---|---:|---:|---:|');
    for (const [k, v] of Object.entries(parts)) lines.push(`| ${k} | ${v.length} | ${estimateTokens(v)} | ${total === 0 ? 0 : ((100 * v.length) / total).toFixed(1)} % |`);
    lines.push('', `Since the previous turn: ${continuity === null ? 'first request of this conversation' : `${continuity.stable ? 'stable part byte-identical' : `changed: ${continuity.changed.join(', ')}`}; conversation ${continuity.appendOnly ? (continuity.dropped > 0 ? `kept its order; the ${continuity.dropped} oldest message(s) left the budget` : 'only grew') : 'NOT append-only'}`}`, '');
    lines.push(findings.length === 0 ? 'Findings: none' : `Findings:\n${findings.map((f) => `- ${f.code}: ${f.detail}`).join('\n')}`, '');
    if (full) for (const [k, v] of Object.entries(parts)) if (v !== '') lines.push(`### ${k}`, '', fence(v), '');
    if (run.replyOf.has(brief.turn)) lines.push('### The reply', '', fence(run.replyOf.get(brief.turn).reply), '');
  });
  const n = Math.max(1, run.briefs.length); const sum = Object.values(averages).reduce((a, b) => a + b, 0);
  const summary = ['## Average over every request of the run', '', '| Component | Characters | Share |', '|---|---:|---:|', ...Object.entries(averages).map(([k, v]) => `| ${cell(k)} | ${Math.round(v / n)} | ${((100 * v) / Math.max(1, sum)).toFixed(1)} % |`), ''];
  return { markdown: [...lines.slice(0, 4), ...summary, ...lines.slice(4)].join('\n'), requests: all, missing };
}

function main(argv) {
  let args; try { args = parseArgs(argv, ['run', 'turns', 'side', 'out', 'full', 'check-only']); } catch (e) { console.error(`NOT RUN: ${e.message}`); return 2; }
  const side = args.side ?? 's5';
  if (typeof args.run !== 'string' || !['s5', 'legacy'].includes(side)) { console.error('NOT RUN: --run=<run dir> [--side=s5|legacy]'); return 2; }
  const run = readRun(resolve(args.run));
  if (run.briefs.length === 0) { console.error('NOT RUN: the run stored no request (briefs.jsonl)'); return 2; }
  const turns = args.turns === undefined || args.turns === 'all' ? 'all' : String(args.turns).split(',');
  const result = inspect(run, { side, turns, full: args.full !== 'no' });
  if (result.missing.length > 0) { console.error(`NOT RUN: no request for ${result.missing.join(', ')}`); return 2; }
  if (!args['check-only']) { if (args.out) writeFileSync(resolve(args.out), result.markdown); else console.log(result.markdown); }
  const counts = {};
  for (const r of result.requests) for (const f of r.findings) counts[`${f.code}${f.code === 'REMOVED_TEXT' ? ` ${f.detail}` : ''}`] = (counts[`${f.code}${f.code === 'REMOVED_TEXT' ? ` ${f.detail}` : ''}`] ?? 0) + 1;
  const pairs = result.requests.filter((r) => r.continuity);
  console.error(JSON.stringify({ requests: result.requests.length, stablePairs: `${pairs.filter((r) => r.continuity.stable).length}/${pairs.length}`, findings: counts }, null, 1));
  return side === 's5' && Object.keys(counts).length > 0 ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
