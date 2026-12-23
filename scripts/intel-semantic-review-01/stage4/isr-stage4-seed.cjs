// ISR-01 ARC 2 / Stage 4 - SEEDS a carrier scenario's pre-existing knowledge (STAGE4_CASE_FORMAT.md section 2.3) into the
// DISPOSABLE database of one replay run: the Memories a person already had (things they said) and the Readings formed from
// several of them, as they stood N days before the first conversation. Never on a production path; no network, no model.
//
//   const { seedCarrier } = require('./stage4/isr-stage4-seed.cjs');
//   const seeds = await seedCarrier({ owner: (sql, params) => emu.owner(sql, params), asService: (sql, params) => emu.asService(sql, params) },
//                                   user, theCase.stage4.seed, { now });
//   -> { schema: 'ISR01_STAGE4_SEEDS_V1', mode: 'LEGACY' | 'STAGE4_ACTIVE', rows: { S1: { id, kind: 'MEMORY' | 'READING', digest }, ... } }
//
// WHEN: once, after the person exists AND after every activation of the run (consent, responsibility modes), before the
// first turn. It refuses a person who already has a turn, a Memory or a Reading. `now` (a Date or an ISO instant, default
// the database clock) is the instant of the first conversation: a row with `daysBefore: N` is formed N x 24 h before it.
// Nothing is logged or printed, and no error carries a content (ids, counts and rule names only).
//
// HOW (the same for a LEGACY person and a person ACTIVE for READING_FORMATION + PICTURE)
//   Every seeded row has ONE dedicated seed conversation of its own. In it, each step is a real, FENCED post-response
//   execution (a USER turn, the execution at attempt 1, the capture effect claimed by the product's claim) on which the
//   product's own commit runs as service_role: public.complete_post_response_knowledge_formation_v1 (the unchanged capture
//   v6, then the formation part), finished by the product's finish command.
//     Memory    the capture creates it (USER_STATED, 0.80; SELF = PERSONAL_FACT, OTHER = RELATIONSHIP_CONTEXT with `who` as
//               its person label; the product's importance for the type), its profile (CURRENT, semantic_indexed), its
//               subject attribution and its retrieval terms - the application's own tokenizer (memoryIndexTerms), exactly
//               as the capture verifier indexes a Memory's own words.
//     HISTORICAL  a LATER turn of the same seed conversation ends it through the capture's own ending (ended_at, PAST).
//     pending OPEN  the formation part of the creating commit opens it (pendingOpen).
//     Reading   a formation commit of its own seed conversation creates it on its seeded Memories (canonical create,
//               canonical attach, CANDIDATE -> ACTIVE); SUPPORTED / MIXED / WEAK by a formation move in a later turn;
//               REOPENED by a move to RETIRED and then the person's own public.transition_hypothesis_v2.
//
// NEVER DUE FOR THE EPISODE PASS (0288 server_claim_formation_episode_v1): a stretch is offered only when ONE conversation
// formed at least two live Memories since its watermark. A seed conversation forms exactly one Memory (a Reading's forms
// none), so no seed conversation is ever due, whatever its age and for either mode - and a live conversation's stretch
// (formation_stretch_memories_v1 joins the Memory's attribution to an execution of THAT conversation) never contains a
// seeded Memory. The back-dating below is a second guard for `daysBefore >= 7` (outside the claim's 7-day window); it is
// not the rule this relies on, because a seed may be younger than 7 days.
//
// SUPERUSER SHORTCUTS (every one; nothing else is written around the product)
//   F  THE FIXTURE of each step, inserted as 0288's / 0289's verifiers insert it: the seed conversation
//      (conversation_sessions), a completed USER turn (conversation_turns), its RUNNING execution
//      (post_response_intelligence_executions) and its fence marker (post_response_intelligence_fenced_executions). Reason:
//      the product creates these only by replaying a whole turn through the reply and the analysis (a model call). They are
//      inserted already back-dated, so a seed turn never counts in the person's turn-admission window. The turn that
//      states a Memory carries the Memory's content (it is the USER_STATED origin the product's "origin precedes this
//      turn" rule reads when a later turn ends or corrects it); every other seed turn carries a fixed marker.
//   C  The seed conversation is CLOSED once its last step is finished (status, closed_at): one UPDATE. Reason: no product
//      command closes a conversation here, and a closed conversation is refused by the background authority.
//   L  LEGACY ONLY (READING_FORMATION not ACTIVE): the formation part of the commit is applied by calling the product's own
//      internal applying function cognition_private.apply_knowledge_formation_v1 under the execution's owner token
//      (post_response_owner_enter_v1 / _leave_v1), for pendingOpen, a new Reading and a Reading's move. Reason: the public
//      command applies it only while READING_FORMATION is ACTIVE; a LEGACY person has no Reading writer that records a
//      pending matter. It is the SAME function the ACTIVE commit runs, so the rows are the same.
//   K  BOTH MODES: context keys are written by calling cognition_private.apply_knowledge_organization_v1 (keys only, no
//      Picture; each key with the application's own terms, memoryQueryTerms(key).slice(0, 6)). Reason: its only public
//      caller is the episode commit, which needs a CLAIMED episode, i.e. a seed conversation that IS due - the very thing
//      that must never happen (and the claim is global: the run's own worker could take it first and call the model).
//   R  REOPENED ONLY: public.transition_hypothesis_v2 is the PERSON's command, so it is run under the authenticated role
//      with the person's identity (SET LOCAL ROLE + request.jwt.claims, as the harness emulator does for a user token).
//   B  BACK-DATING, one transaction, triggers suspended (session_replication_role = replica; the canonical-history,
//      provenance, living-state and fenced-completion guards otherwise refuse it): every instant the product stamped
//      "now" on a seeded row is moved back by ONE constant per seeded row (so order and gaps inside a row's history are
//      kept): memories.created_at / updated_at, memory_retrieval_profiles.created_at / ended_at / pending_since,
//      memory_subject_attributions.created_at, memory_person_labels.created_at, cognition_private.memory_context_keys
//      .created_at, hypotheses.created_at / updated_at, hypothesis_lifecycle_transitions.created_at,
//      post_response_intelligence_effects.claimed_at / completed_at, post_response_intelligence_effect_claims.claimed_at,
//      post_response_intelligence_executions.updated_at / terminal_at, the Replay history ledger of the row
//      (historical_material_events / historical_reading_events / historical_evidence_participation_events .created_at;
//      their order is their world_version, which is not touched), conversation_session_alias_baselines.created_at and,
//      for a person with a consent grant, the consent epoch stamp of each seed turn (cognition_private.evidence_epochs
//      .recorded_at).
//      Reason: the product has no clock but now. The move is an exact number of seconds (N x 24 h), never calendar days.
//   D  READS for the digest: stage4Dump (owner) - cognition_private tables no application role may read.
//
// DIGEST: sha256 over the row's state exactly as stage4/isr-stage4-observe.mjs `digestOf` computes it, from the same
// stage4Dump rows. That function is COPIED here (memoryDigest / readingDigest below): isr-stage4-observe.mjs is a script
// that reads its arguments and exits at import, so it cannot be required. Keep the two in step.
//
// ROW-EQUIVALENCE: a LEGACY person and an ACTIVE person given the same block hold the same rows in every table, row for
// row (contents, owner, standing, pending, keys and their terms, retrieval terms, Reading status, version, evidence and
// lifecycle history, ages). The only difference is the ACTIVE person's own consent records, which the seed does not write:
// the consent head / events, the activation modes, and the per-turn consent epoch stamp the product's trigger adds to
// every turn of a person whose consent epoch has moved.
//
// A REFUSAL is raised before anything is written whenever the block itself shows the obstacle (all of "WHAT IS REFUSED"
// below). The seed also re-reads every row after writing it and refuses when the product did not store it as asked; such
// a late refusal leaves the disposable database partly seeded - the run is discarded, never continued.
//
// WHAT THE FORMAT DOES NOT SAY, AND WHAT IS SEEDED (not approximations of a stated field)
//   - a Memory's type / importance / slot: SELF = PERSONAL_FACT, OTHER = RELATIONSHIP_CONTEXT, no slot, temporal CURRENT;
//   - `who` is ONE free text, the product's label is name + relation: `who` is recorded whole as the person name (at most
//     40 characters, the product's bound; longer is refused);
//   - a Reading's type / domain: INTERPRETIVE / GENERAL;
//   - when a HISTORICAL Memory ended: in the next turn of its seed conversation (the same back-dated day).
// WHAT IS REFUSED (never approximated): a Reading resting on an OTHER Memory (the product's Reading evidence admits the
// person's own facts only: canonical_eligible_memory_ids_v1), a Reading older than a Memory it rests on, two Memories with
// the same words under the product's equivalence key (the capture restates or skips instead of creating a second one),
// anything beyond the product's bounds, and a person for whom the product would discard the knowledge: READING_FORMATION
// or CONSOLIDATION HELD, or a consent state that does not permit analysis (in a database where a consent text is
// installed, a person WITHOUT a grant: the knowledge write fence answers COGNITION_KNOWLEDGE_DISCARDED).
'use strict';

const { createHash, randomUUID } = require('node:crypto');
const { join, resolve } = require('node:path');
const { stage4Dump } = require('./isr-stage4-dump.cjs');

const REPO = resolve(__dirname, '..', '..', '..');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const SEED_ID = /^S[1-9]\d{0,3}$/u;
const READING_STATUSES = ['ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED'];
const STAGE = 'ISR_STAGE4_SEED';
const MARKER_TURN = '[ISR-01 Stage 4 seed step: no statement]';
const MAX_DAYS = 3650;

class SeedRefused extends Error {
  constructor(rule) { super(`ISR_STAGE4_SEED_REFUSED: ${rule}`); this.name = 'SeedRefused'; }
}
const refuse = (rule) => { throw new SeedRefused(rule); };
const sha = (text) => createHash('sha256').update(String(text), 'utf8').digest('hex');

// ------------------------------------------------------------------------------------------------ the digest (copied)
/** isr-stage4-observe.mjs digestOf, the Memory arm: a stage4Dump `memories` row. */
const memoryDigest = (m) => sha(JSON.stringify([m.status, m.content, m.subject, m.ended, m.pending_state]));
/** isr-stage4-observe.mjs digestOf, the Reading arm: a stage4Dump `readings` row. */
const readingDigest = (r) => sha(JSON.stringify([['ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED'].includes(r.status) ? 'RETAINED' : r.status, r.statement]));
/** The digest of one row id in a stage4Dump (null when the row is gone), as the observed record computes `after`. */
function digestIn(dump, id) {
  const m = (dump.memories ?? []).find((row) => row.id === id);
  if (m) return memoryDigest(m);
  const r = (dump.readings ?? []).find((row) => row.id === id);
  return r ? readingDigest(r) : null;
}
/** The current digest of every seeded row: { S1: digest | null, ... }. */
async function seedDigests(owner, user, rows) {
  const dump = await stage4Dump(owner, user);
  if (dump.memories?.[0]?.error || dump.readings?.[0]?.error) refuse('the Stage 4 state dump could not be read');
  return Object.fromEntries(Object.entries(rows).map(([seed, row]) => [seed, digestIn(dump, row.id)]));
}

// ------------------------------------------------------------------------------------------------ the application's own rules
let appRules = null;
/** The application's tokenizer and importance table, from its source (ts-node: the replay runner's own loader). */
function application() {
  if (appRules) return appRules;
  if (!process[Symbol.for('ts-node.register.instance')]) {
    require(join(REPO, 'node_modules', 'ts-node')).register({ transpileOnly: true, project: join(REPO, 'apps', 'api', 'tsconfig.json') });
  }
  const terms = require(join(REPO, 'apps', 'api', 'src', 'memory', 'memory-retrieval-terms.ts'));
  const evaluator = require(join(REPO, 'apps', 'api', 'src', 'memory', 'memory-write-evaluator.service.ts'));
  if (typeof terms.memoryIndexTerms !== 'function' || typeof terms.memoryQueryTerms !== 'function' || typeof evaluator.MEMORY_IMPORTANCE?.PERSONAL_FACT !== 'number') {
    refuse('the application tokenizer or importance table could not be loaded');
  }
  appRules = { memoryIndexTerms: terms.memoryIndexTerms, memoryQueryTerms: terms.memoryQueryTerms, importance: evaluator.MEMORY_IMPORTANCE };
  return appRules;
}

// ------------------------------------------------------------------------------------------------ the plan
const keyText = (key) => key.trim().replace(/\s+/gu, ' ').toLowerCase();   // knowledge-formation-episode.ts keyText

/** Validates the seed block against section 2.3 and the product's bounds; returns what will be written, oldest first. */
function planOf(seed) {
  if (!seed || typeof seed !== 'object' || !Array.isArray(seed.memories) || !Array.isArray(seed.readings)) refuse('seed: { memories[], readings[] } is required');
  const app = application();
  const ids = new Set();
  const seedId = (row, where) => {
    if (!row || typeof row !== 'object' || !SEED_ID.test(row.id ?? '') || ids.has(row.id)) refuse(`${where}: ids S1, S2 ... unique across Memories and Readings`);
    ids.add(row.id);
    return row.id;
  };
  const daysOf = (row, at) => {
    if (!Number.isInteger(row.daysBefore) || row.daysBefore < 1 || row.daysBefore > MAX_DAYS) refuse(`${at}.daysBefore: an integer 1..${MAX_DAYS}`);
    return row.daysBefore;
  };
  const memories = seed.memories.map((m, i) => {
    const at = `memory ${seedId(m, `memories[${i}]`)}`;
    if (typeof m.content !== 'string' || m.content.trim().length === 0 || [...m.content].length > 280) refuse(`${at}.content: 1..280 characters (the capture's bound)`);
    if (m.owner !== 'SELF' && m.owner !== 'OTHER') refuse(`${at}.owner: SELF | OTHER`);
    if (m.owner === 'SELF' && m.who !== undefined && m.who !== null) refuse(`${at}.who: absent for SELF`);
    if (m.owner === 'OTHER' && (typeof m.who !== 'string' || m.who.trim().length === 0 || [...m.who.trim()].length > 40)) refuse(`${at}.who: required for OTHER, 1..40 characters (the product's person-label bound)`);
    if (m.standing !== 'CURRENT' && m.standing !== 'HISTORICAL') refuse(`${at}.standing: CURRENT | HISTORICAL`);
    if (!(m.pending === null || m.pending === undefined || m.pending === 'OPEN')) refuse(`${at}.pending: null | OPEN`);
    const rawKeys = m.contextKeys ?? [];
    if (!Array.isArray(rawKeys) || rawKeys.length > 3 || rawKeys.some((k) => typeof k !== 'string' || k !== keyText(k) || k.length === 0 || [...k].length > 60) || new Set(rawKeys).size !== rawKeys.length) {
      refuse(`${at}.contextKeys: at most 3, each once, trimmed, lower case, 1..60 characters`);
    }
    const keys = rawKeys.map((key) => ({ key, terms: app.memoryQueryTerms(key).slice(0, 6) }));
    if (keys.some((k) => k.terms.length === 0)) refuse(`${at}.contextKeys: a key with no matchable word is never stored by the product`);
    const terms = app.memoryIndexTerms(m.content, []);
    if (terms.some((t) => typeof t !== 'string' || [...t].length < 2 || [...t].length > 48 || /\s/u.test(t))) refuse(`${at}.content: a retrieval term outside the index bounds`);
    return { seed: m.id, id: randomUUID(), content: m.content, subject: m.owner, who: m.owner === 'OTHER' ? m.who.trim() : null,
      type: m.owner === 'OTHER' ? 'RELATIONSHIP_CONTEXT' : 'PERSONAL_FACT', importance: app.importance[m.owner === 'OTHER' ? 'RELATIONSHIP_CONTEXT' : 'PERSONAL_FACT'],
      historical: m.standing === 'HISTORICAL', pendingOpen: m.pending === 'OPEN', keys, terms, days: daysOf(m, at) };
  });
  const bySeed = new Map(memories.map((m) => [m.seed, m]));
  const readings = seed.readings.map((r, i) => {
    const at = `reading ${seedId(r, `readings[${i}]`)}`;
    if (typeof r.statement !== 'string' || r.statement.trim().length === 0 || [...r.statement.trim()].length > 600) refuse(`${at}.statement: 1..600 characters (the formation's bound)`);
    if (!READING_STATUSES.includes(r.status)) refuse(`${at}.status: ${READING_STATUSES.join(' | ')}`);
    if (!Array.isArray(r.restsOn) || r.restsOn.length < 1 || r.restsOn.length > 6 || new Set(r.restsOn).size !== r.restsOn.length || r.restsOn.some((s) => !bySeed.has(s))) {
      refuse(`${at}.restsOn: 1..6 seeded Memory ids, each once (the formation's bound)`);
    }
    const days = daysOf(r, at);
    for (const s of r.restsOn) {
      const m = bySeed.get(s);
      if (m.subject !== 'SELF') refuse(`${at}.restsOn ${s}: CANNOT BE SEEDED FAITHFULLY - the product admits only the person's own (SELF) Memories as a Reading's evidence (canonical_eligible_memory_ids_v1)`);
      if (m.days < days) refuse(`${at}.daysBefore: the Reading would be formed before ${s}, a Memory it rests on`);
    }
    return { seed: r.id, id: randomUUID(), statement: r.statement.trim(), status: r.status, supporting: r.restsOn.map((s) => bySeed.get(s).id), days };
  });
  if (seed.targets !== undefined && (!Array.isArray(seed.targets) || seed.targets.some((t) => !ids.has(t)))) refuse('seed.targets: seeded row ids');
  // Stage 5 (S5-L1): seed.large admits up to 200 Memories; a Reading then rests only on the 60 newest, for the same reason.
  if (seed.large !== undefined && seed.large !== true) refuse('seed.large: true, or absent');
  if (memories.length > (seed.large === true ? 200 : 60)) refuse(`seed.memories: at most ${seed.large === true ? 200 : 60} (the product looks at a person's 64 most recent Memories for Reading evidence)`);
  if (seed.large === true) {
    const newest = new Set([...memories].sort((a, b) => a.days - b.days).slice(0, 60).map((m) => m.id));
    for (const r of readings) if (r.supporting.some((id) => !newest.has(id))) refuse(`reading ${r.seed}.restsOn: in a large seed, only the 60 newest seeded Memories`);
  }
  const oldestFirst = (a, b) => b.days - a.days;   // Array.prototype.sort is stable: the file's order within a day
  return { memories: [...memories].sort(oldestFirst), readings: [...readings].sort(oldestFirst) };
}

// ------------------------------------------------------------------------------------------------ the product's commands
const CAST = ['uuid[]', 'text[]', 'text[]', 'double precision[]', 'timestamptz[]', 'text[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]', 'text[]', 'text[]',
  'uuid[]', 'text[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'text[]', 'text[]', 'double precision[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]'];
const FORM = `SELECT public.complete_post_response_knowledge_formation_v1($1, ${CAST.map((t, i) => `$${i + 2}::${t}`).join(', ')}, $30::jsonb, $31::integer) AS answer`;
/** The 29 capture arguments (0288's verifier): `memory` is one new Memory or null; `ended` ends earlier Memories. */
function captureArgs(execution, memory, ended = []) {
  const list = memory ? [memory] : [];
  const termIds = list.flatMap((m) => m.terms.map(() => m.id));
  const terms = list.flatMap((m) => m.terms);
  return [execution, list.map((m) => m.id), list.map((m) => m.type), list.map((m) => m.content), list.map((m) => m.importance),
    list.map(() => null), list.map(() => null), list.map(() => 'CURRENT'), list.map((m) => m.subject), list.map((m) => m.who), list.map(() => null),
    [], [], [], termIds, terms, [], ended, [], [], [], [], [], [], [], [], [], [], []];
}
const formationOf = (parts = {}) => ({ readings: [], moves: [], pendingOpen: [], pendingResolved: [], pendingDropped: [], ...parts });
const isEmpty = (formation) => Object.values(formation).every((list) => list.length === 0);

/** One run of seeding for one person: the connection, the clock and what has to be back-dated. */
function session(db, user, clock, formationActive) {
  const { owner, asService } = db;
  // The back-dated instant of "now" for a row formed `hours` before the reference instant: clock_timestamp() moved back by
  // the ONE constant of that row, in exact seconds: (t0 - ref) + hours x 3600. $n is the parameter position of shift(hours).
  const AT = (n) => `(clock_timestamp() - make_interval(secs => $${n}::double precision))`;
  const shift = (hours) => clock.lead + hours * 3600;
  const moved = [];   // one entry per seed conversation: what backdate() moves by shift(hours)
  let steps = 0;

  /** F: a seed conversation, back-dated. */
  async function conversation(hours) {
    const id = randomUUID();
    await owner(`INSERT INTO public.conversation_sessions (id, user_id, status, channel, created_at, updated_at, last_activity_at)
      SELECT $1, $2, 'ACTIVE', 'TEXT', x.t, x.t, x.t FROM (SELECT ${AT(3)} AS t) x`, [id, user, shift(hours)]);
    const entry = { hours, session: id, executions: [], memories: [], readings: [] };
    moved.push(entry);
    return entry;
  }
  /** F: a completed USER turn of the seed conversation and its RUNNING, FENCED execution at attempt 1, back-dated; then the
   *  product's own claim of the capture effect. */
  async function execution(entry, content) {
    const [turn, id] = [randomUUID(), randomUUID()];
    await owner(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, created_at, updated_at, completed_at)
      SELECT $1, $2, $3, 'USER', 'COMPLETED', $4, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', x.t, x.t, x.t FROM (SELECT ${AT(5)} AS t) x`,
    [turn, entry.session, user, content, shift(entry.hours)]);
    await owner(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
        safety_disposition, state, current_stage, attempt_count, created_at, updated_at)
      SELECT $1, gen_random_uuid(), $2, $3, $4, '2.0', 'FAST', 'ALLOW', 'RUNNING', '${STAGE}', 1, x.t, x.t FROM (SELECT ${AT(5)} AS t) x`,
    [id, user, entry.session, turn, shift(entry.hours)]);
    await owner(`INSERT INTO public.post_response_intelligence_fenced_executions (execution_id, fenced_at) SELECT $1, ${AT(2)}`, [id, shift(entry.hours)]);
    const [claim] = await asService("SELECT public.claim_post_response_intelligence_effect_v2($1, 'UNDERSTANDING_CAPTURE_PROVIDER', 1) AS ok", [id]);
    if (claim?.ok !== true) refuse('the capture effect of a seed execution could not be claimed');
    entry.executions.push(id);
    steps += 1;
    return id;
  }
  /** One finished step: the product's formation commit (capture v6 + formation) on a fresh execution, then its finish. */
  async function step(entry, { content = MARKER_TURN, memory = null, ended = [], formation = formationOf() } = {}) {
    const x = await execution(entry, content);
    const [commit] = await asService(FORM, [...captureArgs(x, memory, ended), JSON.stringify(formation), 1]);
    if (commit?.answer !== 'COMPLETED') refuse(`the formation commit of a seed execution answered ${String(commit?.answer)}`);
    // L: LEGACY only - the formation part, by the product's own applying function under this execution's owner token.
    if (!formationActive && !isEmpty(formation)) {
      await owner(`WITH entered AS MATERIALIZED (SELECT public.post_response_owner_enter_v1($1::uuid, 1) IS NOT NULL AS ok),
          applied AS MATERIALIZED (SELECT cognition_private.apply_knowledge_formation_v1($2::uuid, $3::uuid, $4::jsonb, $5::uuid[]) IS NOT NULL AS ok FROM entered),
          left_ AS MATERIALIZED (SELECT public.post_response_owner_leave_v1() IS NOT NULL AS ok FROM applied)
        SELECT count(*) FROM left_`, [x, user, entry.session, JSON.stringify(formation), memory ? [memory.id] : []]);
    }
    const [finish] = await asService(`SELECT public.finish_post_response_intelligence_execution_v2($1, 'COMPLETED', 'COMPLETED', '${STAGE}', 1) AS ok`, [x]);
    if (finish?.ok !== true) refuse('a seed execution could not be finished');
    return x;
  }
  /** C: the seed conversation is closed. */
  async function close(entry) {
    await owner(`UPDATE public.conversation_sessions SET status = 'CLOSED', closed_at = x.t, updated_at = x.t, last_activity_at = x.t
      FROM (SELECT ${AT(2)} AS t) x WHERE id = $1`, [entry.session, shift(entry.hours)]);
  }
  const readingRow = async (id) => (await owner('SELECT status, version, supporting_evidence_ids AS supporting, contradicting_evidence_ids AS contradicting FROM public.hypotheses WHERE id = $1 AND user_id = $2', [id, user]))[0];

  async function memory(m) {
    const entry = await conversation(m.days * 24);
    await step(entry, { content: m.content, memory: m, formation: formationOf({ pendingOpen: m.pendingOpen ? [m.id] : [] }) });
    entry.memories.push(m.id);
    if (m.historical) await step(entry, { ended: [m.id] });
    // K: the context keys, by the product's own applying function (keys only).
    if (m.keys.length > 0) {
      await owner('SELECT cognition_private.apply_knowledge_organization_v1($1::uuid, NULL::uuid, $2::jsonb)',
        [user, JSON.stringify({ keys: m.keys.map((k) => ({ memoryId: m.id, key: k.key, terms: k.terms })), pictureDrop: [], pictureAdd: [] })]);
    }
    await close(entry);
    const [row] = await owner(`SELECT m.status, m.content = $3 AS content, m.type, public.memory_subject_v1(m.user_id, m.id) AS subject, p.temporal, p.ended_at IS NOT NULL AS ended, p.pending_state, p.semantic_indexed,
        (SELECT count(*) FROM public.memory_retrieval_terms t WHERE t.memory_id = m.id)::int AS terms,
        (SELECT l.person_name FROM public.memory_person_labels l WHERE l.memory_id = m.id) = $4 AS labelled,
        ARRAY(SELECT k.context_key FROM cognition_private.memory_context_keys k WHERE k.memory_id = m.id ORDER BY 1) AS keys
      FROM public.memories m JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id WHERE m.id = $1 AND m.user_id = $2`, [m.id, user, m.content, m.who]);
    if (!row) refuse(`memory ${m.seed}: the product did not create it (it holds an equivalent Memory of the person, or the person's mode / consent discards it)`);
    if (row.status !== 'ACTIVE' || row.content !== true || row.subject !== m.subject || row.semantic_indexed !== true || row.terms !== m.terms.length) refuse(`memory ${m.seed}: not stored as seeded`);
    if (m.subject === 'OTHER' && row.labelled !== true) refuse(`memory ${m.seed}: its person label was not stored`);
    if (row.ended !== m.historical || row.temporal !== (m.historical ? 'PAST' : 'CURRENT')) refuse(`memory ${m.seed}: standing ${m.historical ? 'HISTORICAL' : 'CURRENT'} was not reached`);
    if ((row.pending_state ?? null) !== (m.pendingOpen ? 'OPEN' : null)) refuse(`memory ${m.seed}: pending ${m.pendingOpen ? 'OPEN' : 'null'} was not reached`);
    if (JSON.stringify(row.keys) !== JSON.stringify(m.keys.map((k) => k.key).sort())) refuse(`memory ${m.seed}: its context keys were not stored as seeded`);
  }

  async function reading(r) {
    const entry = await conversation(r.days * 24);
    await step(entry, { formation: formationOf({ readings: [{ id: r.id, statement: r.statement, type: 'INTERPRETIVE', domain: 'GENERAL', supporting: r.supporting, contradicting: [] }] }) });
    entry.readings.push(r.id);
    let row = await readingRow(r.id);
    if (!row || row.status !== 'ACTIVE') refuse(`reading ${r.seed}: the product did not form it (evidence not eligible, or the person's mode / consent discards it)`);
    const move = async (standing) => {
      await step(entry, { formation: formationOf({ moves: [{ readingId: r.id, expectedVersion: row.version, supporting: [], contradicting: [], standing }] }) });
      row = await readingRow(r.id);
      if (row?.status !== standing) refuse(`reading ${r.seed}: standing ${standing} was not reached`);
    };
    if (r.status === 'SUPPORTED' || r.status === 'MIXED' || r.status === 'WEAK') await move(r.status);
    if (r.status === 'REOPENED') {
      await move('RETIRED');
      // R: the person's own command, under the person's identity (every value below is a UUID or an integer).
      if (!UUID.test(r.id) || !Number.isInteger(row.version)) refuse(`reading ${r.seed}: unreadable identity`);
      await owner(`SELECT set_config('request.jwt.claims', '{"sub":"${user}","role":"authenticated"}', true);
        SET LOCAL ROLE authenticated;
        SELECT count(*) FROM public.transition_hypothesis_v2('${r.id}'::uuid, ${row.version}, 'REOPENED');
        RESET ROLE;`);
      row = await readingRow(r.id);
    }
    await close(entry);
    const want = r.supporting.map((id) => `memory:${id}`);
    if (row?.status !== r.status || JSON.stringify([...row.supporting].sort()) !== JSON.stringify([...want].sort()) || row.contradicting.length !== 0) refuse(`reading ${r.seed}: not stored as seeded`);
  }

  /** B: every instant the product stamped "now" on a seeded row, moved back by that row's constant. One transaction. */
  async function backdate() {
    const list = (ids) => { if (ids.some((id) => !UUID.test(id))) refuse('unreadable identity'); return ids.length === 0 ? 'NULL::uuid' : ids.map((id) => `'${id}'::uuid`).join(', '); };
    const statements = ["SELECT set_config('session_replication_role', 'replica', true)"];
    for (const e of moved) {
      const secs = shift(e.hours);
      if (!Number.isInteger(e.hours) || !Number.isFinite(secs) || secs <= 0) refuse('unreadable age');
      const d = `make_interval(secs => ${secs.toFixed(3)}::double precision)`;
      const [x, m, r, c] = [list(e.executions), list(e.memories), list(e.readings), list([e.session])];
      statements.push(
        `UPDATE public.post_response_intelligence_effects SET claimed_at = claimed_at - ${d}, completed_at = completed_at - ${d} WHERE execution_id IN (${x})`,
        `UPDATE public.post_response_intelligence_effect_claims SET claimed_at = claimed_at - ${d} WHERE execution_id IN (${x})`,
        `UPDATE public.post_response_intelligence_executions SET updated_at = updated_at - ${d}, terminal_at = terminal_at - ${d} WHERE id IN (${x})`,
        `UPDATE public.memories SET created_at = created_at - ${d}, updated_at = updated_at - ${d} WHERE id IN (${m})`,
        `UPDATE public.memory_retrieval_profiles SET created_at = created_at - ${d}, ended_at = ended_at - ${d}, pending_since = pending_since - ${d} WHERE memory_id IN (${m})`,
        `UPDATE public.memory_subject_attributions SET created_at = created_at - ${d} WHERE memory_id IN (${m})`,
        `UPDATE public.memory_person_labels SET created_at = created_at - ${d} WHERE memory_id IN (${m})`,
        `UPDATE cognition_private.memory_context_keys SET created_at = created_at - ${d} WHERE memory_id IN (${m})`,
        `UPDATE public.hypotheses SET created_at = created_at - ${d}, updated_at = updated_at - ${d} WHERE id IN (${r})`,
        `UPDATE public.hypothesis_lifecycle_transitions SET created_at = created_at - ${d} WHERE hypothesis_id IN (${r})`,
        `UPDATE public.historical_material_events SET created_at = created_at - ${d} WHERE memory_id IN (${m})`,
        `UPDATE public.historical_reading_events SET created_at = created_at - ${d} WHERE hypothesis_id IN (${r})`,
        `UPDATE public.historical_evidence_participation_events SET created_at = created_at - ${d} WHERE hypothesis_id IN (${r})`,
        `UPDATE public.conversation_session_alias_baselines SET created_at = created_at - ${d} WHERE session_id IN (${c})`,
        `UPDATE cognition_private.evidence_epochs SET recorded_at = recorded_at - ${d} WHERE evidence_id IN (SELECT e.source_turn_id FROM public.post_response_intelligence_executions e WHERE e.id IN (${x}))`);
    }
    await owner(statements.join(';\n'));
  }

  return { memory, reading, backdate, counts: () => ({ conversations: moved.length, steps }) };
}

// ------------------------------------------------------------------------------------------------ the entry point
/**
 * Seeds `seed` (STAGE4_CASE_FORMAT.md 2.3) for `user`. `db.owner(sql, params)` is the superuser connection of the
 * DISPOSABLE run database, `db.asService(sql, params)` runs one statement as service_role (the harness emulator's two).
 * Returns { schema, mode, rows: { <seed id>: { id, kind, digest } } }: what the run writes as seeds.json.
 */
async function seedCarrier(db, user, seed, options = {}) {
  if (!db || typeof db.owner !== 'function' || typeof db.asService !== 'function') refuse('{ owner, asService } is required');
  if (typeof user !== 'string' || !UUID.test(user)) refuse('user: a UUID');
  const plan = planOf(seed);
  const [state] = await db.owner(`SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS t0,
      (SELECT count(*) FROM auth.users WHERE id = $1)::int AS person, (SELECT count(*) FROM public.users WHERE id = $1)::int AS profile,
      (SELECT count(*) FROM public.conversation_turns WHERE user_id = $1)::int AS turns, (SELECT count(*) FROM public.memories WHERE user_id = $1)::int AS memories,
      (SELECT count(*) FROM public.hypotheses WHERE user_id = $1)::int AS readings, cognition_private.formation_active_v1($1) AS formation,
      ARRAY(SELECT m.responsibility FROM cognition_private.activation_modes m WHERE m.user_id = $1 AND m.mode = 'HELD' AND m.responsibility IN ('READING_FORMATION', 'CONSOLIDATION')) AS held,
      cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(cognition_private.head_or_default_v1($1, (SELECT h FROM cognition_private.consent_heads h WHERE h.user_id = $1)))) AS permitted,
      (SELECT count(DISTINCT public.memory_equivalence_key_v1(btrim(c.content)))::int FROM unnest($2::text[]) c(content)) AS distinct_memories`, [user, plan.memories.map((m) => m.content)]);
  if (state.person !== 1 || state.profile !== 1) refuse('the person does not exist');
  if (state.turns !== 0 || state.memories !== 0 || state.readings !== 0) refuse('the person already has a turn, a Memory or a Reading: seeding runs once, before the first turn');
  if (state.held.length > 0) refuse(`the person's ${state.held.join(' + ')} is HELD: the product would discard seeded knowledge`);
  if (state.permitted !== true) refuse('the person\'s consent state does not permit analysis (a consent text is installed and the person has no current grant): the product would discard seeded knowledge');
  if (state.distinct_memories !== plan.memories.length) refuse('seed.memories: two Memories have the same words under the product\'s equivalence key (the product keeps one and restates it)');
  let ref = state.t0;
  if (options.now !== undefined && options.now !== null) {
    const at = new Date(options.now);
    if (Number.isNaN(at.getTime())) refuse('now: a Date or an ISO instant');
    ref = at.toISOString();
  }
  // Every seeded row lies in the past of the database clock.
  if (Date.parse(ref) - 24 * 3600 * 1000 >= Date.parse(state.t0)) refuse('now: more than a day after the database clock (a seeded row would lie in the future)');
  const lead = (Date.parse(state.t0) - Date.parse(ref)) / 1000;   // seconds from the reference instant to the database clock
  const run = session(db, user, { lead }, state.formation === true);
  for (const m of plan.memories) await run.memory(m);
  for (const r of plan.readings) await run.reading(r);
  await run.backdate();

  const rows = {};
  for (const m of plan.memories) rows[m.seed] = { id: m.id, kind: 'MEMORY' };
  for (const r of plan.readings) rows[r.seed] = { id: r.id, kind: 'READING' };
  const digests = await seedDigests(db.owner, user, rows);
  for (const [id, row] of Object.entries(rows)) {
    if (digests[id] === null) refuse(`seeded row ${id} is not in the Stage 4 state dump`);
    row.digest = digests[id];
  }
  const ordered = Object.fromEntries(Object.keys(rows).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).map((id) => [id, rows[id]]));
  return { schema: 'ISR01_STAGE4_SEEDS_V1', mode: state.formation === true ? 'STAGE4_ACTIVE' : 'LEGACY', seeded: { memories: plan.memories.length, readings: plan.readings.length, ...run.counts() }, rows: ordered };
}

module.exports = { seedCarrier, seedDigests, digestIn, memoryDigest, readingDigest, SeedRefused };
