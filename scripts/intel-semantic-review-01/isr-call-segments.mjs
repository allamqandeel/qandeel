// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1 Stage 3 (WP3.5) - THE CALL SEGMENTS CONVERTER (operator-only; never a CI step; never
// imported by production code). It reads ONE ISR01_CASE_V1 case and writes the ISR01_CALL_SEGMENTS_V1 file that
// `isr-call-harness.ts --stage3=live --composition=real` (and `isr-call-live.mjs`) drives through the live call path.
//
//   node scripts/intel-semantic-review-01/isr-call-segments.mjs --case=<abs case.json> --out=<abs segments.json>
//        [--conversation=<id>] [--gap-ms=1500] [--holdout]
//
// WHAT IT WRITES. One segment per SPOKEN_CALL turn of the call conversation, in order:
//   {id, text, startMs, endMs, ref, labels?, words?}
//   - text     the turn's text (what the recogniser's FINAL says);
//   - words    the turn's own recogniser words with THEIR confidences (`asr.words`: w, c), exactly as the replay reads them
//              (isr-replay.ts P-6, README "Call turns and word confidence"): a confidence is never invented, defaulted or
//              corrected. The word clock is the replay's (a case has no audio): startMs / endMs as given, else
//              startMs = the clock, endMs = startMs + 120 + 70 x characters, the clock moving to endMs + 80. A turn whose
//              words are absent, unreadable, without a confidence, or are not the turn's text carries NO words (the
//              recogniser then reports none) and is counted by reason;
//   - startMs / endMs   the segment on the call clock: its duration is its word clock (1000 ms with no words), each segment
//              starting --gap-ms after the previous one ended (a case records no pause between turns);
//   - ref      the reference topic of the turn from the case's expected labels (`expected.units`): its topic ref, lower-cased
//              as a segment key (R1 -> r1), or null when the label says the turn belongs to no topic;
//   - labels   only for a turn labelled with SEVERAL segments: [{quote, ref}], so the harness gives each unit the label of the
//              segment it carries (exact quote first, then word overlap - the scorer's own rule, isr-stage3-measures.mjs
//              mapCase); `ref` is then the first non-null one.
// The topics are the case's topic refs only ({key: r1, label: R1}): no name, gist or other text of the case is copied.
// NO controlled reading is written (no durable, live or answer): the real composition produces them.
//
// PRIVACY. The case text goes only into --out, which must lie OUTSIDE the repository. Nothing of the text is printed.
// A case under validation\holdout is REFUSED (before it is opened) unless --holdout is given; with --holdout, --out must
// lie under validation\holdout too (the sealed text stays sealed) and the console says COUNTS ONLY - no id, no path, no text.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import profileLib from './isr-profile.cjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const refuse = (w) => { console.error(`[isr-01 call-segments] NOT RUN: ${w}`); process.exit(2); };

const FLAGS = ['holdout'];
const VALUED = ['case', 'out', 'conversation', 'gap-ms'];
const read = profileLib.readOptions(process.argv.slice(2), [...FLAGS, ...VALUED]);
if (read.error) refuse(read.error);
const args = read.args;
for (const [k, v] of Object.entries(args)) if (FLAGS.includes(k) ? v !== true : (v === true || v === '')) refuse(`--${k}: ${FLAGS.includes(k) ? 'takes no value' : 'needs a value'}`);
for (const k of ['case', 'out']) if (!args[k] || !isAbsolute(args[k])) refuse(`--${k}=<absolute path> is required`);
const sealed = profileLib.isHoldoutPath(args.case);
// The holdout is never opened by accident: refused BEFORE any read unless asked explicitly.
if (sealed && args.holdout !== true) refuse('the case is under validation\\holdout; it is not opened without --holdout (and then only counts are printed)');
if (!sealed && args.holdout === true) refuse('--holdout is only for a case under validation\\holdout');
if (sealed && !profileLib.isHoldoutPath(args.out)) refuse('a sealed case is written only under validation\\holdout (--out)');
const outPath = resolve(args.out);
if (outPath.toLowerCase().startsWith(`${REPO.toLowerCase()}\\`) || outPath.toLowerCase().startsWith(`${REPO.toLowerCase()}/`)) refuse('--out must lie outside the repository (the segments hold the case text)');
const gapMs = args['gap-ms'] === undefined ? 1500 : Number(args['gap-ms']);
if (!Number.isInteger(gapMs) || gapMs < 0 || gapMs > 60_000) refuse('--gap-ms is an integer in 0..60000');
if (!existsSync(args.case)) refuse('--case does not exist');

const raw = readFileSync(args.case);
let c;
try { c = JSON.parse(raw.toString('utf8')); } catch { refuse('the case is not JSON'); }
if (c?.schema !== 'ISR01_CASE_V1' || !Array.isArray(c.conversations)) refuse('not an ISR01_CASE_V1 case');

// ------------------------------------------------------------------------------------------------ the call conversation
const calls = c.conversations.filter((cv) => (cv.turns ?? []).some((t) => t.modality === 'SPOKEN_CALL'));
let conversation;
if (args.conversation !== undefined) conversation = calls.find((cv) => cv.id === args.conversation) ?? refuse('--conversation names no conversation holding call turns');
else if (calls.length === 1) conversation = calls[0];
else refuse(calls.length === 0 ? 'the case holds no SPOKEN_CALL turn' : `${calls.length} conversations hold call turns; name one with --conversation`);

// ------------------------------------------------------------------------------------------------ topics and labels
const keyOf = (ref) => (ref === null || ref === undefined ? null : String(ref).toLowerCase());
const topics = (c.expected?.topics ?? []).map((t) => ({ key: keyOf(t.ref), label: String(t.ref) }));
if (topics.length === 0 || topics.some((t) => !/^[a-z0-9][a-z0-9_-]{0,63}$/u.test(t.key)) || new Set(topics.map((t) => t.key)).size !== topics.length) refuse('the case\'s expected topics are not usable segment keys');
const keys = new Set(topics.map((t) => t.key));
const labelsOf = new Map((c.expected?.units ?? []).map((u) => [u.turn, Array.isArray(u.segments) ? u.segments : []]));

// ------------------------------------------------------------------------------------------------ the recogniser words
/** The turn's own words with their confidences, on the replay's word clock; or why the turn carries none. */
function wordsOf(turn) {
  const given = turn.asr?.words;
  if (!Array.isArray(given) || given.length === 0) return { reason: 'NO_RECOGNISER_WORDS' };
  if (given.some((x) => typeof x?.w !== 'string' || x.w.trim() === '')) return { reason: 'RECOGNISER_WORDS_UNREADABLE' };
  if (given.some((x) => typeof x.c !== 'number' || !(x.c >= 0 && x.c <= 1))) return { reason: 'WORD_WITHOUT_CONFIDENCE' };
  if (given.map((x) => x.w).join(' ') !== turn.text) return { reason: 'WORDS_ARE_NOT_THE_TURN_TEXT' };
  let clock = 0;
  const words = given.map((x) => {
    const startMs = x.startMs ?? clock; const endMs = x.endMs ?? startMs + 120 + 70 * [...x.w].length; clock = endMs + 80;
    return { w: x.w, c: x.c, startMs, endMs };
  });
  return { words, durationMs: clock };
}

const segments = [];
const counts = { turns: 0, skippedNotCall: 0, withWordConfidences: 0, withoutWords: {}, unlabelled: 0, multiLabel: 0, noTopic: 0 };
let at = 0;
for (const turn of conversation.turns) {
  if (turn.modality !== 'SPOKEN_CALL') { counts.skippedNotCall += 1; continue; }
  counts.turns += 1;
  if (typeof turn.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u.test(turn.id) || typeof turn.text !== 'string' || turn.text.trim() === '') refuse('a call turn has no usable id or text');
  const heard = wordsOf(turn);
  if (heard.words) counts.withWordConfidences += 1; else counts.withoutWords[heard.reason] = (counts.withoutWords[heard.reason] ?? 0) + 1;
  const durationMs = heard.durationMs ?? 1000;
  const labelled = labelsOf.get(turn.id) ?? [];
  if (labelled.some((s) => s.topic !== null && s.topic !== undefined && !keys.has(keyOf(s.topic)))) refuse('a label names a topic the case does not define');
  let ref = null; let labels;
  if (labelled.length === 0) counts.unlabelled += 1;
  else if (labelled.length === 1) ref = keyOf(labelled[0].topic);
  else {
    counts.multiLabel += 1;
    labels = labelled.map((s) => ({ quote: String(s.quote ?? ''), ref: keyOf(s.topic) }));
    ref = labels.find((l) => l.ref !== null)?.ref ?? null;
  }
  if (ref === null) counts.noTopic += 1;
  segments.push({ id: turn.id, text: turn.text, startMs: at, endMs: at + durationMs, ref, ...(labels ? { labels } : {}), ...(heard.words ? { words: heard.words } : {}) });
  at += durationMs + gapMs;
}
if (segments.length < 2) refuse('fewer than two call turns');
if (new Set(segments.map((s) => s.text)).size !== segments.length) refuse('two call turns have the same text (a segment is found by its text)');

const id = String(c.id ?? '').toLowerCase().replace(/[^a-z0-9-]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 41);
if (!/^[a-z0-9][a-z0-9-]{0,40}$/u.test(id)) refuse('the case id cannot name a segments file');
const file = { schema: 'ISR01_CALL_SEGMENTS_V1', id, readings: 'NONE',
  source: { caseId: c.id, conversation: conversation.id, caseSha256: createHash('sha256').update(raw).digest('hex'), converter: 'isr-call-segments.mjs/1', gapMs,
    wordClock: 'the case\'s own word times, else the replay\'s (isr-replay.ts recognisedWords)' },
  topics, segments };
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(file, null, 1)}\n`, 'utf8');
const without = Object.entries(counts.withoutWords).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
if (sealed) console.log(`[isr-01 call-segments] converted a sealed case (counts only): ${segments.length} segments, ${topics.length} topics, ${counts.withWordConfidences} with word confidences, without words: ${without}, ${counts.unlabelled} unlabelled, ${counts.multiLabel} with several labels, ${counts.noTopic} of no topic`);
else console.log(`[isr-01 call-segments] ${c.id}/${conversation.id}: ${segments.length} segments, ${topics.length} topics, ${counts.withWordConfidences} with word confidences, without words: ${without}, ${counts.unlabelled} unlabelled, ${counts.multiLabel} with several labels, ${counts.noTopic} of no topic, ${counts.skippedNotCall} non-call turns skipped -> ${join(outPath)}`);
