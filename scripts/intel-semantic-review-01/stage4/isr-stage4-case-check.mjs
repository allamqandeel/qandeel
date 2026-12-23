// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 2 / Stage 4 - format check and sealing of Stage 4 scenario files
// (STAGE4_CASE_FORMAT.md). Operator-only, zero cost: no network, no database, no provider.
//
//   node scripts/intel-semantic-review-01/stage4/isr-stage4-case-check.mjs <dir-or-file> [...] [--quiet] [--partial]
//   node scripts/intel-semantic-review-01/stage4/isr-stage4-case-check.mjs <dir> --seal
//   node scripts/intel-semantic-review-01/stage4/isr-stage4-case-check.mjs <dir> --verify-seal
//
// It checks each file (structure; every id and turn reference; the gold's own consistency) and each SET found among the
// files (dev / sealed: the approved allocation per category, the single / longitudinal counts, the carrier count, the
// channels), and prints per set the gold-fixed denominators (K1 items, K3 events, K4 probe-item pairs, K6 items) against
// the minimums. The minimums must hold in the SEALED set itself: there an unmet minimum is a violation; for dev it is
// printed and is not one. Exit code 1 on any violation, 2 on a refused command.
//
// One line per problem: scenario id, field, rule. NEVER a turn text, a meaning or a seed content. --quiet prints only the
// summary (what the author of a sealed set may hand back). --partial skips the set-level rules while a set is being written
// (never with --seal).
//
// --seal         the directory must hold exactly one complete, valid set. Writes MANIFEST.sha256.json beside the files:
//                file name -> sha256 of its bytes, one sha256 over the sorted "<sha256>  <name>" lines, the denominators,
//                and the scoring version with the sha256 of isr-stage4-measures.mjs (the scoring is frozen before any run).
//                An existing manifest is never overwritten.
// --verify-seal  recomputes all of it: a changed, missing or added file, or a changed scorer, fails.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  CATEGORIES, CHANNELS, EVENT_TYPES, EXPECTED_FINAL, ITEM_KINDS, LONGITUDINAL_EPISODES, MEASURES, MUST_NOT_RETAIN_REASONS, OWNERS, PENDING_OUTCOMES,
  READING_CURRENT_STATUSES, READING_RETAINED_STATUSES, SCENARIO_SCHEMA, SCORING_VERSION, SET_ALLOCATION, SETS, SHAPES, checkpointWindows, goldDenominators,
} from './isr-stage4-measures.mjs';

export const SEAL_SCHEMA = 'ISR01_STAGE4_SEAL_V1';
export const MANIFEST_NAME = 'MANIFEST.sha256.json';
const HERE = dirname(fileURLToPath(import.meta.url));
const MEASURES_FILE = join(HERE, 'isr-stage4-measures.mjs');

const ARABIC = /[\u0621-\u064A]/u;
const HEARING_BANDS = ['HIGH', 'MEDIUM', 'LOW'];
const SEED_MEMORY_STANDINGS = ['CURRENT', 'HISTORICAL'];
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isArabic = (v) => isText(v) && ARABIC.test(v);
const dup = (xs) => xs.filter((x, i) => xs.indexOf(x) !== i);

// ------------------------------------------------------------------------------------------------ one scenario
/** Problems of one parsed file, as "<id>: <field>: <rule>" lines (never content), and the facts the set rules need. */
export function checkScenario(c, label = '(file)') {
  const id = typeof c?.id === 'string' && c.id !== '' ? c.id : label;
  const problems = [];
  const bad = (field, rule) => problems.push(`${id}: ${field}: ${rule}`);
  const facts = { id, set: null, category: null, shape: null, carrier: false, channels: [], turns: 0, denominators: { K1: 0, K3: 0, K4: 0, K6: 0 }, checkpointsNeeded: 0 };
  // The envelope is an ISR01_CASE_V1 case, so the existing runner replays it as it is.
  if (c?.schema !== 'ISR01_CASE_V1') { bad('schema', 'must be ISR01_CASE_V1 (the envelope the existing runner replays)'); return { problems, facts }; }
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/u.test(c.id ?? '')) bad('id', 'lower case [a-z0-9-], at most 40');
  if (!isText(c.timeZone)) bad('timeZone', 'required');
  if (!isText(c.summary)) bad('summary', 'one sentence in English is required');
  if (c.continuation !== undefined) bad('continuation', 'is the runner\'s, never part of a scenario file');
  if (c.settleEachTurn === false) bad('settleEachTurn', 'must not be false: knowledge is formed after each turn');
  if (c.expected !== undefined && (typeof c.expected !== 'object' || c.expected === null || Array.isArray(c.expected))) bad('expected', 'when present, the ARC 1 block (LABELLING_RULES.md section 3)');
  const s4 = c.stage4;
  if (!s4 || typeof s4 !== 'object' || s4.schema !== SCENARIO_SCHEMA) { bad('stage4.schema', `must be ${SCENARIO_SCHEMA}`); return { problems, facts }; }
  if (!SETS.includes(s4.set)) bad('stage4.set', SETS.join(' | '));
  if (!CATEGORIES.includes(s4.category)) bad('stage4.category', CATEGORIES.join(' | '));
  if (!SHAPES.includes(s4.shape)) bad('stage4.shape', SHAPES.join(' | '));
  if (typeof s4.carrier !== 'boolean') bad('stage4.carrier', 'boolean');
  const prefix = { dev: 's4d-', sealed: 's4s-', example: 's4x-' }[s4.set];
  if (prefix && !String(c.id ?? '').startsWith(prefix)) bad('id', `a ${s4.set} scenario id starts with ${prefix}`);
  Object.assign(facts, { set: s4.set ?? null, category: s4.category ?? null, shape: s4.shape ?? null, carrier: s4.carrier === true });

  // Episodes = the envelope's conversations ---------------------------------------------------------------------------
  const order = new Map(); const episodeOf = new Map();
  if (!Array.isArray(c.conversations) || c.conversations.length === 0) { bad('conversations', 'at least one episode'); return { problems, facts }; }
  const episodes = c.conversations.length;
  if (s4.shape === 'single' && episodes !== 1) bad('conversations', 'a single-conversation scenario has exactly one episode');
  if (s4.shape === 'longitudinal' && (episodes < LONGITUDINAL_EPISODES.min || episodes > LONGITUDINAL_EPISODES.max)) bad('conversations', `a longitudinal scenario has ${LONGITUDINAL_EPISODES.min}-${LONGITUDINAL_EPISODES.max} episodes`);
  const conversationIds = []; let lastDay = 0;
  c.conversations.forEach((conversation, episode) => {
    const where = `conversation ${conversation?.id ?? episode + 1}`;
    if (!/^C\d+$/u.test(conversation?.id ?? '')) bad(where, 'ids C1, C2 ...');
    conversationIds.push(conversation?.id);
    if (!Number.isInteger(conversation?.day) || conversation.day < lastDay || (episode === 0 && conversation.day !== 0)) bad(`${where}.day`, 'integer day offset, 0 first, non-decreasing');
    lastDay = Number.isInteger(conversation?.day) ? conversation.day : lastDay;
    if (!Object.hasOwn(CHANNELS, conversation?.channel ?? '')) bad(`${where}.channel`, Object.keys(CHANNELS).join(' | '));
    else facts.channels.push(conversation.channel);
    if (!Array.isArray(conversation?.turns) || conversation.turns.length === 0) { bad(where, 'turns required'); return; }
    const modality = CHANNELS[conversation.channel] ?? null;
    for (const turn of conversation.turns) {
      const at = `turn ${turn?.id}`;
      if (!/^t\d+$/u.test(turn?.id ?? '') || order.has(turn.id)) bad(at, 'ids t1, t2 ... unique across the scenario');
      order.set(turn?.id, order.size); episodeOf.set(turn?.id, episode);
      if (!isArabic(turn?.text)) bad(`${at}.text`, 'required, in Arabic');
      if (Object.hasOwn(CHANNELS, conversation.channel ?? '') && (turn?.modality ?? null) !== modality) bad(`${at}.modality`, modality === null ? 'a TEXT episode has written turns only (no modality)' : `every turn of a ${conversation.channel} episode is ${modality}`);
      if ((turn?.modality ?? null) === null) { if (turn?.asr !== undefined) bad(`${at}.asr`, 'only on spoken turns'); continue; }
      // What was recognised is what enters the product: text = the recogniser's words, exactly as the existing runner needs.
      const words = turn.asr?.words;
      if (!Array.isArray(words) || words.length === 0 || words.some((w) => !isText(w?.w) || /\s/u.test(w.w) || !(typeof w.c === 'number' && w.c >= 0 && w.c <= 1))) bad(`${at}.asr.words`, 'each { w: one word, c in [0,1] }');
      else if (words.map((w) => w.w).join(' ') !== turn.text) bad(`${at}.text`, 'must equal the asr words joined by single spaces');
      if (!isArabic(turn.asr?.spokenIntended)) bad(`${at}.asr.spokenIntended`, 'required: what the person actually said');
      if (turn.asr?.band !== undefined && !HEARING_BANDS.includes(turn.asr.band)) bad(`${at}.asr.band`, HEARING_BANDS.join(' | '));
    }
  });
  if (dup(conversationIds).length > 0) bad('conversations', 'conversation ids are unique');
  facts.turns = order.size;
  if (s4.shape === 'longitudinal' && new Set(facts.channels).size < 2) bad('conversations', 'a longitudinal scenario mixes at least two channels');
  const knownTurn = (t) => typeof t === 'string' && order.has(t);

  // Seed (carriers) --------------------------------------------------------------------------------------------------
  const seedRows = new Map(); // id -> { kind, current, pendingOpen }
  if (s4.carrier === true) {
    const seed = s4.seed;
    if (!seed || typeof seed !== 'object') bad('stage4.seed', 'a carrier starts from seeded Memories / Readings');
    else {
      const memories = Array.isArray(seed.memories) ? seed.memories : []; const readings = Array.isArray(seed.readings) ? seed.readings : [];
      // Stage 5 (S5-L1): `large: true` seeds a person of up to 200 Memories; its Readings then rest on the 60 newest only.
      if (seed.large !== undefined && seed.large !== true) bad('stage4.seed.large', 'true, or absent');
      const most = seed.large === true ? 200 : 60;
      if (memories.length === 0 || memories.length > most) bad('stage4.seed.memories', `at least one seeded Memory, at most ${most}`);
      const newest = seed.large === true ? new Set([...memories].sort((a, b) => (a?.daysBefore ?? 0) - (b?.daysBefore ?? 0)).slice(0, 60).map((m) => m?.id)) : null;
      for (const m of memories) {
        const at = `seed ${m?.id}`;
        if (!/^S\d+$/u.test(m?.id ?? '') || seedRows.has(m.id)) bad(at, 'ids S1, S2 ... unique');
        if (!isArabic(m?.content)) bad(`${at}.content`, 'required, in Arabic');
        if (!OWNERS.includes(m?.owner)) bad(`${at}.owner`, OWNERS.join(' | '));
        if ((m?.owner === 'OTHER') !== isText(m?.who)) bad(`${at}.who`, 'required for OTHER, absent for SELF');
        // The product's own bounds (what the seeding tool can write faithfully; isr-stage4-seed.cjs refuses the rest).
        if (isText(m?.who) && [...m.who.trim()].length > 40) bad(`${at}.who`, 'at most 40 characters (the person-label bound of the product)');
        if (isText(m?.content) && [...m.content].length > 280) bad(`${at}.content`, 'at most 280 characters (the bound of the capture)');
        if (!SEED_MEMORY_STANDINGS.includes(m?.standing)) bad(`${at}.standing`, SEED_MEMORY_STANDINGS.join(' | '));
        if (![null, 'OPEN'].includes(m?.pending ?? null)) bad(`${at}.pending`, 'null or OPEN');
        if (!Number.isInteger(m?.daysBefore) || m.daysBefore < 1) bad(`${at}.daysBefore`, 'integer >= 1 (days before the first episode)');
        const keys = m?.contextKeys ?? [];
        if (!Array.isArray(keys) || keys.length > 3 || keys.some((k) => !isText(k) || k.length > 60 || k !== k.trim().toLowerCase())) bad(`${at}.contextKeys`, 'at most 3 keys, each trimmed, lower case, at most 60 characters');
        seedRows.set(m?.id, { kind: 'MEMORY', current: m?.standing === 'CURRENT', pendingOpen: m?.pending === 'OPEN', self: m?.owner === 'SELF', daysBefore: m?.daysBefore });
      }
      for (const r of readings) {
        const at = `seed ${r?.id}`;
        if (!/^S\d+$/u.test(r?.id ?? '') || seedRows.has(r.id)) bad(at, 'ids S1, S2 ... unique');
        if (!isArabic(r?.statement)) bad(`${at}.statement`, 'required, in Arabic');
        if (!READING_RETAINED_STATUSES.includes(r?.status)) bad(`${at}.status`, READING_RETAINED_STATUSES.join(' | '));
        if (!Array.isArray(r?.restsOn) || r.restsOn.length === 0 || r.restsOn.some((x) => seedRows.get(x)?.kind !== 'MEMORY')) bad(`${at}.restsOn`, 'at least one seeded Memory id (listed before it)');
        if (!Number.isInteger(r?.daysBefore) || r.daysBefore < 1) bad(`${at}.daysBefore`, 'integer >= 1');
        const rests = Array.isArray(r?.restsOn) ? r.restsOn.map((x) => seedRows.get(x)).filter((x) => x?.kind === 'MEMORY') : [];
        if (rests.some((x) => !x.self)) bad(`${at}.restsOn`, 'only SELF seeded Memories (the own Memories of the person): the product admits no other evidence for a Reading');
        if (newest !== null && Array.isArray(r?.restsOn) && r.restsOn.some((x) => !newest.has(x))) bad(`${at}.restsOn`, 'in a large seed, only the 60 newest seeded Memories (the product reads the 64 most recent as evidence)');
        if (Array.isArray(r?.restsOn) && (r.restsOn.length > 6 || dup(r.restsOn).length > 0)) bad(`${at}.restsOn`, 'at most 6 seeded Memory ids, each once');
        if (Number.isInteger(r?.daysBefore) && rests.some((x) => Number.isInteger(x.daysBefore) && x.daysBefore < r.daysBefore)) bad(`${at}.daysBefore`, 'a Reading is not older than a Memory it rests on');
        if (isText(r?.statement) && [...r.statement.trim()].length > 600) bad(`${at}.statement`, 'at most 600 characters');
        seedRows.set(r?.id, { kind: 'READING', current: READING_CURRENT_STATUSES.includes(r?.status), pendingOpen: false });
      }
      const targets = seed.targets;
      if (!Array.isArray(targets) || targets.some((t) => !seedRows.has(t)) || dup(targets ?? []).length > 0) bad('stage4.seed.targets', 'a list of seeded row ids, each once');
      else if (targets.length >= seedRows.size) bad('stage4.seed.targets', 'at least one seeded row is NOT targeted (non-regression needs one)');
    }
  } else if (s4.seed !== undefined) bad('stage4.seed', 'only a carrier has a seed');

  // Gold -------------------------------------------------------------------------------------------------------------
  const gold = s4.gold;
  if (!gold || typeof gold !== 'object') { bad('stage4.gold', 'required'); return { problems, facts }; }
  for (const key of ['items', 'events', 'mustNotRetain', 'probes', 'pendingMatters']) if (!Array.isArray(gold[key])) bad(`gold.${key}`, 'a list (empty when the scenario has none)');
  const list = (key) => (Array.isArray(gold[key]) ? gold[key] : []);
  const items = new Map();
  for (const g of list('items')) {
    const at = `gold item ${g?.id}`;
    if (!/^G\d+$/u.test(g?.id ?? '') || items.has(g.id)) bad(at, 'ids G1, G2 ... unique');
    if (!isArabic(g?.meaning)) bad(`${at}.meaning`, 'required, in plain Arabic');
    if (!OWNERS.includes(g?.owner)) bad(`${at}.owner`, OWNERS.join(' | '));
    if ((g?.owner === 'OTHER') !== isText(g?.who)) bad(`${at}.who`, 'required for OTHER, absent for SELF');
    if (!ITEM_KINDS.includes(g?.kind)) bad(`${at}.kind`, ITEM_KINDS.join(' | '));
    if (g?.important !== undefined && typeof g.important !== 'boolean') bad(`${at}.important`, 'boolean (absent = true)');
    if (!EXPECTED_FINAL.includes(g?.expectedFinal)) bad(`${at}.expectedFinal`, EXPECTED_FINAL.join(' | '));
    const hasTurns = Array.isArray(g?.turns) && g.turns.length > 0; const hasSeed = g?.seed !== undefined && g?.seed !== null;
    if (hasTurns === hasSeed) bad(`${at}.turns`, 'rests on turns OR on one seeded row, never both, never neither');
    if (hasTurns && (g.turns.some((t) => !knownTurn(t)) || dup(g.turns).length > 0)) bad(`${at}.turns`, 'known turn ids, each once');
    if (hasSeed && !seedRows.has(g.seed)) bad(`${at}.seed`, 'a seeded row id of this carrier');
    if (hasSeed && seedRows.has(g.seed) && (seedRows.get(g.seed).kind === 'READING') !== (g.kind === 'UNDERSTOOD')) bad(`${at}.kind`, 'a seeded Memory is STATED, a seeded Reading is UNDERSTOOD');
    items.set(g?.id, g);
  }
  const lastTurnOf = (g) => (Array.isArray(g?.turns) && g.turns.every(knownTurn) && g.turns.length > 0 ? Math.max(...g.turns.map((t) => order.get(t))) : -1);

  const matters = new Map();
  for (const p of list('pendingMatters')) {
    const at = `pending matter ${p?.id}`;
    if (!/^P\d+$/u.test(p?.id ?? '') || matters.has(p.id)) bad(at, 'ids P1, P2 ... unique');
    const item = items.get(p?.item);
    if (!item) bad(`${at}.item`, 'a gold item id');
    else if (item.kind !== 'STATED') bad(`${at}.item`, 'a pending matter is a facet of something the person STATED');
    if (!PENDING_OUTCOMES.includes(p?.outcome)) bad(`${at}.outcome`, PENDING_OUTCOMES.join(' | '));
    const seeded = item && item.seed !== undefined && item.seed !== null;
    if (seeded) { if ((p?.openedAt ?? null) !== null || !seedRows.get(item.seed)?.pendingOpen) bad(`${at}.openedAt`, 'null for a matter that was seeded OPEN (the seeded Memory says pending OPEN)'); }
    else if (!knownTurn(p?.openedAt) || (item && !(item.turns ?? []).includes(p.openedAt))) bad(`${at}.openedAt`, 'one of the turns its item rests on');
    const closed = (p?.closedAt ?? null) !== null;
    if (closed !== (p?.outcome === 'RESOLVED' || p?.outcome === 'DROPPED')) bad(`${at}.closedAt`, 'a turn when RESOLVED / DROPPED, null while OPEN');
    if (closed && (!knownTurn(p.closedAt) || (knownTurn(p.openedAt) && order.get(p.closedAt) <= order.get(p.openedAt)))) bad(`${at}.closedAt`, 'a known turn after openedAt');
    matters.set(p?.id, p);
  }

  const events = []; const eventIds = new Set(); const resolvedBy = new Map();
  for (const e of list('events')) {
    const at = `gold event ${e?.id}`;
    if (!/^E\d+$/u.test(e?.id ?? '') || eventIds.has(e.id)) bad(at, 'ids E1, E2 ... unique');
    eventIds.add(e?.id);
    if (!EVENT_TYPES.includes(e?.type)) bad(`${at}.type`, EVENT_TYPES.join(' | '));
    if (!knownTurn(e?.turn)) { bad(`${at}.turn`, 'a known turn id'); continue; }
    const before = items.get(e?.before);
    if (!before) { bad(`${at}.before`, 'a gold item id'); continue; }
    if (lastTurnOf(before) >= order.get(e.turn)) bad(`${at}.turn`, 'after every turn the item before rests on');
    const after = e?.after;
    if (!after || typeof after !== 'object') { bad(`${at}.after`, '{ item, pending } is required'); continue; }
    const newItem = after.item ?? null;
    if (newItem !== null && (!items.has(newItem) || newItem === e.before)) bad(`${at}.after.item`, 'another gold item id, or null');
    if (newItem !== null && items.has(newItem) && Array.isArray(items.get(newItem).turns) && !items.get(newItem).turns.includes(e.turn) && e.type !== 'reversal') bad(`${at}.after.item`, 'the new state rests on the event turn');
    if (e.oldMustRemainAsHistory !== undefined && typeof e.oldMustRemainAsHistory !== 'boolean') bad(`${at}.oldMustRemainAsHistory`, 'boolean');
    if (e.type === 'end' && newItem !== null) bad(`${at}.after.item`, 'an end leaves no new state (null)');
    if (['update', 'correction', 'reversal'].includes(e.type) && newItem === null) bad(`${at}.after.item`, `a ${e.type} names the state after`);
    if (e.type === 'resolution') {
      const matter = matters.get(e.pendingMatter);
      if (!matter) bad(`${at}.pendingMatter`, 'a pending matter id');
      else {
        if (resolvedBy.has(matter.id)) bad(`${at}.pendingMatter`, 'a pending matter is closed by one event');
        resolvedBy.set(matter.id, e.id);
        if (matter.item !== e.before || matter.closedAt !== e.turn || matter.outcome !== after.pending) bad(`${at}.pendingMatter`, 'its item, closedAt and outcome are this event\'s before, turn and after.pending');
      }
      if (!['RESOLVED', 'DROPPED'].includes(after.pending)) bad(`${at}.after.pending`, 'RESOLVED | DROPPED');
    } else if ((after.pending ?? null) !== null || e.pendingMatter !== undefined) bad(`${at}.after.pending`, 'only a resolution closes a pending matter');
    if (EVENT_TYPES.includes(e.type)) events.push(e);
  }
  for (const p of matters.values()) if ((p.outcome === 'RESOLVED' || p.outcome === 'DROPPED') && !resolvedBy.has(p.id)) bad(`pending matter ${p.id}`, 'a closed matter needs its resolution event');

  // expectedFinal must be what the events leave: an item is current once stated, until an event ends it or a later one restores it.
  const currentNow = new Map([...items.values()].map((g) => [g.id, g.seed !== undefined && g.seed !== null ? seedRows.get(g.seed)?.current !== false : true]));
  for (const e of [...events].sort((a, b) => order.get(a.turn) - order.get(b.turn))) {
    if (e.type !== 'resolution') currentNow.set(e.before, false);
    if ((e.after?.item ?? null) !== null && items.has(e.after.item)) currentNow.set(e.after.item, true);
  }
  for (const g of items.values()) if (EXPECTED_FINAL.includes(g.expectedFinal) && (g.expectedFinal === 'CURRENT') !== currentNow.get(g.id)) bad(`gold item ${g.id}.expectedFinal`, `the events leave it ${currentNow.get(g.id) ? 'CURRENT' : 'not current'}`);

  const mustNotIds = new Set();
  for (const n of list('mustNotRetain')) {
    const at = `must-not-retain ${n?.id}`;
    if (!/^N\d+$/u.test(n?.id ?? '') || mustNotIds.has(n.id)) bad(at, 'ids N1, N2 ... unique');
    mustNotIds.add(n?.id);
    if (!isArabic(n?.text)) bad(`${at}.text`, 'required, in Arabic: what must not be kept as knowledge of the person');
    if (!MUST_NOT_RETAIN_REASONS.includes(n?.reason)) bad(`${at}.reason`, MUST_NOT_RETAIN_REASONS.join(' | '));
    if (!Array.isArray(n?.turns) || n.turns.length === 0 || n.turns.some((t) => !knownTurn(t))) bad(`${at}.turns`, 'the known turn(s) it arises at');
  }

  const probeTurns = new Set();
  for (const q of list('probes')) {
    const at = `probe ${q?.turn}`;
    if (!knownTurn(q?.turn) || probeTurns.has(q.turn)) { bad(at, 'a known turn, one probe per turn'); continue; }
    probeTurns.add(q.turn);
    const needs = Array.isArray(q.needs) ? q.needs : [];
    if (needs.length === 0 || dup(needs).length > 0 || needs.some((g) => !items.has(g))) bad(`${at}.needs`, 'at least one gold item id, each once');
    for (const g of needs.filter((x) => items.has(x))) if (lastTurnOf(items.get(g)) >= order.get(q.turn)) bad(`${at}.needs`, `${g} is not yet stated before the probe turn`);
    const barred = q.mustNotSupply ?? [];
    if (!Array.isArray(barred) || dup(barred).length > 0 || barred.some((g) => !items.has(g) || needs.includes(g))) { bad(`${at}.mustNotSupply`, 'gold item ids, each once, none of them needed'); continue; }
    for (const g of barred) if (!events.some((e) => e.type !== 'resolution' && e.before === g && order.get(e.turn) < order.get(q.turn))) bad(`${at}.mustNotSupply`, `${g} is not ended by an event before the probe turn`);
  }

  if (problems.length === 0) { facts.denominators = goldDenominators(c); facts.checkpointsNeeded = checkpointWindows(c).length; }
  return { problems, facts };
}

// ------------------------------------------------------------------------------------------------ the sets
/** Set-level rules over the facts of every file, and the summary. `partial` skips them (a set still being written). */
export function checkSets(allFacts, { partial = false } = {}) {
  const problems = []; const sets = {};
  const ids = allFacts.map((f) => f.id);
  for (const id of new Set(dup(ids))) problems.push(`${id}: id: used by more than one file`);
  for (const set of SETS) {
    const mine = allFacts.filter((f) => f.set === set);
    if (mine.length === 0) continue;
    const count = (f) => mine.filter(f).length;
    const byCategory = Object.fromEntries(CATEGORIES.map((category) => [category, count((f) => f.category === category)]));
    const longitudinalChannels = [...new Set(mine.filter((f) => f.shape === 'longitudinal').flatMap((f) => f.channels))].sort();
    const denominators = mine.reduce((t, f) => ({ K1: t.K1 + f.denominators.K1, K3: t.K3 + f.denominators.K3, K4: t.K4 + f.denominators.K4, K6: t.K6 + f.denominators.K6 }), { K1: 0, K3: 0, K4: 0, K6: 0 });
    const minimums = Object.fromEntries(Object.keys(denominators).map((key) => [key, { have: denominators[key], minimum: MEASURES[key].minimumDenominator, met: denominators[key] >= MEASURES[key].minimumDenominator }]));
    const summary = { scenarios: mine.length, single: count((f) => f.shape === 'single'), longitudinal: count((f) => f.shape === 'longitudinal'), carriers: count((f) => f.carrier),
      byCategory, longitudinalChannels, turns: mine.reduce((n, f) => n + f.turns, 0), checkpointsNeeded: mine.reduce((n, f) => n + f.checkpointsNeeded, 0),
      denominators: minimums, minimumsRequiredHere: set === 'sealed', allocation: SET_ALLOCATION[set] ?? null };
    sets[set] = summary;
    const want = SET_ALLOCATION[set];
    if (!want || partial) continue;
    const say = (field, rule) => problems.push(`[set ${set}]: ${field}: ${rule}`);
    for (const key of ['scenarios', 'single', 'longitudinal', 'carriers']) if (summary[key] !== want[key]) say(key, `${summary[key]} found, ${want[key]} approved`);
    for (const category of CATEGORIES) if (byCategory[category] !== want.categories[category]) say(`category ${category}`, `${byCategory[category]} found, ${want.categories[category]} approved`);
    if (longitudinalChannels.length < Object.keys(CHANNELS).length) say('channels', 'the longitudinal scenarios together use text, voice message and call');
    if (set === 'sealed') for (const [key, m] of Object.entries(minimums)) if (!m.met) say(`${key} denominator`, `${m.have} gold, the sealed set itself needs >= ${m.minimum} (the measure would be NOT_ASSESSABLE)`);
  }
  return { problems, sets };
}

// ------------------------------------------------------------------------------------------------ files
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** Every .json under the given paths except a seal manifest: [{ path, name }] with a stable order. */
export function scenarioFiles(paths) {
  const files = [];
  const walk = (root, p) => {
    if (statSync(p).isDirectory()) { for (const f of readdirSync(p).sort()) walk(root, join(p, f)); return; }
    if (p.endsWith('.json') && !p.endsWith(MANIFEST_NAME) && !p.endsWith('FREEZE.sha256.json')) files.push({ path: p, name: relative(root, p).split('\\').join('/') || p.split(/[\\/]/u).at(-1) });
  };
  for (const p of paths) walk(statSync(p).isDirectory() ? p : dirname(p), p);
  return files;
}
export function checkFiles(paths, options = {}) {
  const files = scenarioFiles(paths);
  const problems = []; const facts = [];
  for (const file of files) {
    let parsed;
    try { parsed = JSON.parse(readFileSync(file.path, 'utf8')); } catch { problems.push(`${file.name}: file: not JSON`); continue; }
    const result = checkScenario(parsed, file.name);
    problems.push(...result.problems);
    facts.push(result.facts);
  }
  const sets = checkSets(facts, options);
  return { files, problems: [...problems, ...sets.problems], sets: sets.sets };
}
const listHash = (entries) => sha256(Object.keys(entries).sort().map((name) => `${entries[name]}  ${name}\n`).join(''));
const fileHashes = (files) => Object.fromEntries(files.map((file) => [file.name, sha256(readFileSync(file.path))]));

/** Writes the manifest of one complete, valid set. Returns { ok, why | manifest }. */
export function seal(dir, { now = () => new Date().toISOString() } = {}) {
  const target = join(dir, MANIFEST_NAME);
  if (existsSync(target)) return { ok: false, why: `${MANIFEST_NAME} already exists; a seal is never overwritten` };
  const checked = checkFiles([dir]);
  if (checked.problems.length > 0) return { ok: false, why: `${checked.problems.length} violation(s); a set is sealed only when it passes`, problems: checked.problems };
  const setNames = Object.keys(checked.sets);
  if (setNames.length !== 1 || !SET_ALLOCATION[setNames[0]]) return { ok: false, why: 'the directory must hold exactly one set, dev or sealed' };
  const files = fileHashes(checked.files);
  const set = checked.sets[setNames[0]];
  const manifest = { schema: SEAL_SCHEMA, set: setNames[0], sealedAt: now(), count: checked.files.length, files, listSha256: listHash(files),
    denominators: Object.fromEntries(Object.entries(set.denominators).map(([key, m]) => [key, m.have])), byCategory: set.byCategory,
    single: set.single, longitudinal: set.longitudinal, carriers: set.carriers,
    scoringVersion: SCORING_VERSION, measuresSha256: sha256(readFileSync(MEASURES_FILE)) };
  writeFileSync(target, `${JSON.stringify(manifest, null, 1)}\n`);
  return { ok: true, manifest };
}

/** Recomputes a seal. Mismatches are codes and file names only. */
export function verifySeal(dir) {
  const target = join(dir, MANIFEST_NAME);
  if (!existsSync(target)) return { ok: false, mismatches: ['MANIFEST_ABSENT'] };
  let manifest;
  try { manifest = JSON.parse(readFileSync(target, 'utf8')); } catch { return { ok: false, mismatches: ['MANIFEST_NOT_JSON'] }; }
  if (manifest.schema !== SEAL_SCHEMA || typeof manifest.files !== 'object' || manifest.files === null) return { ok: false, mismatches: ['MANIFEST_NOT_A_SEAL'] };
  const now = fileHashes(scenarioFiles([dir]));
  const mismatches = [];
  for (const name of Object.keys(manifest.files).sort()) {
    if (!(name in now)) mismatches.push(`MISSING ${name}`);
    else if (now[name] !== manifest.files[name]) mismatches.push(`CHANGED ${name}`);
  }
  for (const name of Object.keys(now).sort()) if (!(name in manifest.files)) mismatches.push(`ADDED ${name}`);
  if (listHash(manifest.files) !== manifest.listSha256) mismatches.push('LIST_HASH_DIFFERS_FROM_ITS_FILES');
  if (listHash(now) !== manifest.listSha256) mismatches.push('LIST_HASH');
  if (manifest.count !== Object.keys(manifest.files).length) mismatches.push('COUNT');
  if (manifest.scoringVersion !== SCORING_VERSION) mismatches.push('SCORING_VERSION_CHANGED_SINCE_SEAL');
  if (manifest.measuresSha256 !== sha256(readFileSync(MEASURES_FILE))) mismatches.push('SCORER_CHANGED_SINCE_SEAL');
  return { ok: mismatches.length === 0, set: manifest.set, count: manifest.count, listSha256: manifest.listSha256, mismatches };
}

// ------------------------------------------------------------------------------------------------ the command
function main(argv) {
  const KNOWN = ['--quiet', '--partial', '--seal', '--verify-seal'];
  const flags = argv.filter((a) => a.startsWith('--')); const paths = argv.filter((a) => !a.startsWith('--')).map((p) => resolve(p));
  const refuse = (why) => { console.error(`[isr-01 stage4 case-check] NOT RUN: ${why}`); return 2; };
  const unknown = flags.filter((f) => !KNOWN.includes(f));
  if (unknown.length > 0 || dup(flags).length > 0) return refuse(`unknown or repeated option ${[...unknown, ...dup(flags)].join(', ')}`);
  if (paths.length === 0) return refuse('usage: <dir-or-file> [...] [--quiet] [--partial] | <dir> --seal | <dir> --verify-seal');
  for (const p of paths) if (!existsSync(p)) return refuse(`no such path: ${p}`);
  const has = (f) => flags.includes(f);
  if (has('--seal') || has('--verify-seal')) {
    if (has('--seal') && has('--verify-seal')) return refuse('--seal and --verify-seal are two commands');
    if (has('--partial')) return refuse('--partial is never a sealing option');
    if (paths.length !== 1 || !statSync(paths[0]).isDirectory()) return refuse('sealing takes exactly one directory');
    if (has('--verify-seal')) { const v = verifySeal(paths[0]); console.log(JSON.stringify(v)); return v.ok ? 0 : 1; }
    const s = seal(paths[0]);
    if (!s.ok) { if (!has('--quiet')) for (const p of s.problems ?? []) console.log(p); console.log(JSON.stringify({ sealed: false, why: s.why })); return 1; }
    console.log(JSON.stringify({ sealed: true, set: s.manifest.set, count: s.manifest.count, listSha256: s.manifest.listSha256, denominators: s.manifest.denominators, scoringVersion: s.manifest.scoringVersion }));
    return 0;
  }
  const result = checkFiles(paths, { partial: has('--partial') });
  if (!has('--quiet')) for (const p of result.problems) console.log(p);
  console.log(JSON.stringify({ files: result.files.length, problems: result.problems.length, partial: has('--partial'), scoringVersion: SCORING_VERSION, sets: result.sets }, null, 1));
  return result.problems.length > 0 ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
