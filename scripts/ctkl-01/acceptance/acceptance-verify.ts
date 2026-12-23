// CTKL-01 Task 6 E — the acceptance stage's VERIFY phase (operator-only; never a CI step; never imported by production
// code). It makes NO provider call (the guard's attempt count must not move) and writes nothing to the database. It reads,
// in order of authority:
//   1. the PRODUCTION reads, as the person (their own token, through the production services of a composed AppModule):
//      the live map (current personal world -> each topic's knowledge, the Session live state v2), the historical
//      projection K(TC) at every Session Position of the correction conversation and at the first position of the next
//      one, and the opened Replay (moments and each moment's frozen analysis);
//   2. the database rows the production chain wrote (owner reads);
//   3. what reached Luna (the assembled request of every reply, recorded at MODEL_ROUTER) and what the hybrid Reading read
//      answered (every door's rank per Reading);
//   4. the provider-call ledger (every request through the guard: its role, person and source turn).
// Checks assert on 1-4 first; the reply text is judged last, by the sentence-level rules (scripts/ctkl-01/reply-rules.ts),
// and every probe reply goes to a blind review packet without verdicts. In SIMULATED mode the replies are fixed stand-in
// text and the providers are deterministic stand-ins: reply rules still run (the harness is proved) but carry no verdict
// (NOT_JUDGED_SIMULATED), and every model-dependent check proves the PIPELINE, never the quality.
//
// Exit: 2 when a SETUP check fails (the run itself is not valid evidence); otherwise 0 - the verdicts are in
// acceptance-result.json, never in the exit code, so a product FAIL is reported, not hidden behind a crashed stage.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { userToken } from '../memory/postgrest-emulator';
import { PEOPLE, OWN_WORDS, REPLY_EXPECTATIONS } from './acceptance-scenario';
import { affirms, assertsCurrent, mentions, replyRulesSelfTest } from '../reply-rules';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
export interface VerifyComposition { app: Json; emu: { owner: (sql: string, values?: unknown[]) => Promise<Json[]>; close: () => Promise<void> }; conversations: Json }
export interface VerifyOptions { db: string; out: string; log: (l: string) => void; compose: () => Promise<VerifyComposition>; providerAttempts: () => number; mode: 'paid' | 'simulated' }

// Rows arrive as Date objects (pg); Date.parse(String(date)) would drop the milliseconds the timing checks need.
const ms = (v: unknown): number => new Date(v as string | Date).getTime();
const read = (out: string, name: string): Json => JSON.parse(readFileSync(join(out, name), 'utf8'));
const readIf = (out: string, name: string): Json => (existsSync(join(out, name)) ? read(out, name) : null);

// ------------------------------------------------------------------------------------------------ 1. production reads
async function projectSlim(projection: Json, token: string, sessionId: string, tc: number): Promise<Json> {
  const k = await projection.project(token, sessionId, tc);
  return { tc, sealed: k.sealed, worldVersion: k.revision.worldVersion, moments: k.moments.map((m: Json) => ({ sp: m.sp, role: m.sourceRole, turn: m.sourceTurnId })),
    materials: k.materials.map((m: Json) => ({ id: m.id, content: m.content, statusAtTc: m.statusAtTc, version: m.version, supersedes: m.supersedesMaterialId, supersededBy: m.supersededByMaterialId })),
    readings: k.readings.map((r: Json) => ({ id: r.id, statement: r.statement, versionAtTc: r.versionAtTc })), readingRelations: k.readingRelations,
    threads: k.threads.map((t: Json) => t.id) };
}

/** Every production read the checks use, as the person. Written to verify-reads.json before any check runs. */
async function collect(c: VerifyComposition, people: Json, recallReplay: Json): Promise<Json> {
  const { HistoricalProjectionRepository } = await import('../../../apps/api/src/historical-projection/historical-projection.repository');
  const { TemporalDeliveryRepository } = await import('../../../apps/api/src/conversation-unit/temporal-delivery.repository');
  const { ReplayService } = await import('../../../apps/api/src/replay/replay.service');
  const projection = c.app.get(HistoricalProjectionRepository);
  const temporal = c.app.get(TemporalDeliveryRepository);
  const replay = c.app.get(ReplayService);
  const out: Json = {};
  for (const p of PEOPLE) {
    const user = people[p.key].user; const token = userToken(user);
    const world = await projection.currentPersonalWorld(token);
    const topics: Json[] = [];
    for (const thread of world.threads) {
      const pages: Json[] = [];
      let after: string | null = null;
      // The HTTP query arrives as strings; the production service parses it.
      do { const page: Json = await c.conversations.topicKnowledge(user, token, thread.id, after ? { limit: '64', after } : { limit: '64' }); pages.push(page); after = page.next_after; } while (after);
      topics.push({ threadId: thread.id, name: pages[0].thread.name, relations: pages[0].relations, sessions: pages[0].sessions,
        readings: pages.flatMap((pg) => pg.readings).map((r: Json) => ({ id: r.id, status: r.status, version: r.version, statement: r.statement, relatedReadingIds: r.relatedReadingIds, appearances: r.appearances })) });
    }
    const live: Json = {};
    for (const [conversation, sessionId] of Object.entries(people[p.key].sessions as Record<string, string>)) live[conversation] = await temporal.getSessionTemporalStateV2(token, sessionId);
    out[p.key] = { world: { threads: world.threads.map((t: Json) => ({ id: t.id, name: t.name })), relations: world.relations }, topics, live };
  }
  const p1 = people.P1; const token = userToken(p1.user);
  // K(TC) of P1's correction conversation (C3) at every Session Position 1..LH, and of the next conversation (C4) at 1.
  const lh = out.P1.live.C3?.liveHead ?? null;
  out.P1.projectionC3 = [];
  if (typeof lh === 'number') for (let tc = 1; tc <= lh; tc++) out.P1.projectionC3.push(await projectSlim(projection, token, p1.sessions.C3, tc));
  out.P1.projectionC4First = out.P1.live.C4?.liveHead ? await projectSlim(projection, token, p1.sessions.C4, 1) : null;
  // The Replay P1 opened at the end of recall (the production command): its moments and each moment's frozen analysis.
  if (recallReplay?.outcome === 'OPENED') {
    const moments = await replay.moments(token, recallReplay.replayId, recallReplay.versionId);
    const analyses: Json[] = [];
    if (moments.outcome === 'FOUND') for (const m of moments.moments) {
      const a = await replay.momentAnalysis(token, recallReplay.replayId, recallReplay.versionId, String(m.ordinal), 'SOURCE_PROVENANCE');
      analyses.push({ ordinal: m.ordinal, tc: m.tc, role: m.sourceRole, analysisTc: m.analysisTc, outcome: a.outcome,
        readings: a.analyticalObject?.status === 'DISCLOSED' ? a.analyticalObject.value.readings.map((r: Json) => r.id) : null,
        threads: a.world?.threads?.map((t: Json) => t.id) ?? null,
        participations: a.sourceProvenance?.status === 'DISCLOSED' ? a.sourceProvenance.value.evidenceParticipations.map((e: Json) => ({ reading: e.readingId, material: e.materialId })) : null });
    }
    out.P1.replay = { opened: recallReplay, moments: moments.outcome === 'FOUND' ? moments.moments.map((m: Json) => ({ ordinal: m.ordinal, tc: m.tc, role: m.sourceRole, analysisState: m.analysisState, analysisTc: m.analysisTc })) : moments, analyses };
  } else out.P1.replay = { opened: recallReplay };
  return out;
}

// ------------------------------------------------------------------------------------------------ 2. database rows (owner)
async function rows(c: VerifyComposition, users: string[]): Promise<Json> {
  const q = (sql: string) => c.emu.owner(sql, [users]);
  return {
    memories: await q(`SELECT id, user_id, content, status, version, supersedes_memory_id, created_at FROM public.memories WHERE user_id = ANY($1::uuid[]) ORDER BY created_at`),
    hypotheses: await q(`SELECT id, user_id, statement, status, created_at FROM public.hypotheses WHERE user_id = ANY($1::uuid[]) ORDER BY created_at`),
    relationships: await q(`SELECT hypothesis_id, user_id, related_hypothesis_ids, execution_id, source_turn_id, created_at FROM public.hypothesis_reading_relationships WHERE user_id = ANY($1::uuid[])`),
    supplies: await q(`SELECT source_turn_id, user_id, session_id, hypothesis_ids FROM public.conversation_turn_reading_supplies WHERE user_id = ANY($1::uuid[])`),
    executions: await q(`SELECT id, user_id, source_turn_id, state, attempt_count, outcome_code, created_at, terminal_at FROM public.post_response_intelligence_executions WHERE user_id = ANY($1::uuid[]) ORDER BY created_at`),
    claims: await q(`SELECT c.execution_id, c.effect_key, c.claim_attempt, c.recovered_from_attempt, c.recovery_disposition FROM public.post_response_intelligence_effect_claims c
      JOIN public.post_response_intelligence_executions x ON x.id = c.execution_id WHERE x.user_id = ANY($1::uuid[])`),
    embeddings: await q(`SELECT hypothesis_id, user_id, dimensions, embedding_model FROM public.reading_embeddings WHERE user_id = ANY($1::uuid[])`),
    clocks: await q(`SELECT user_id, current_version FROM public.historical_world_semantic_clocks WHERE user_id = ANY($1::uuid[])`),
    materialEvents: await q(`SELECT memory_id, event_kind, to_status, session_id, session_position, world_version FROM public.historical_material_events WHERE user_id = ANY($1::uuid[]) ORDER BY world_version`),
  };
}

// ------------------------------------------------------------------------------------------------ checks
type Verdict = 'PASS' | 'FAIL' | 'NOT_JUDGED_SIMULATED' | 'INFO';
interface Check { id: string; title: string; verdict: Verdict; source: string; evidence: Json }
const STOP = new Set('the a an and or but i i\'m im me my you your it its is are was were be been to of in on at for with that this so now only still just have has had haven\'t not no do does did really honestly about'.split(' '));
const contentWords = (s: string): Set<string> => new Set(s.toLowerCase().replace(/[’]/gu, "'").split(/[^a-z']+/u).filter((w) => w.length >= 3 && !STOP.has(w)));

export async function verify(o: VerifyOptions): Promise<void> {
  const rules = replyRulesSelfTest();
  if (!rules.ok) throw new Error(`REFUSED: the reply rules fail their self-test (${rules.failures.join('; ')})`);
  const people = read(o.out, 'people.json');
  const recallReplay = readIf(o.out, 'recall-replay.json');
  const attemptsBefore = o.providerAttempts();
  const c = await o.compose();
  let reads: Json; let db: Json;
  try {
    reads = await collect(c, people, recallReplay);
    db = await rows(c, [people.P1.user, people.P2.user]);
  } finally { await c.app.close(); }
  await c.emu.close();
  const verifyAttempts = o.providerAttempts() - attemptsBefore;
  writeFileSync(join(o.out, 'verify-reads.json'), JSON.stringify({ reads, db }, null, 1));

  const turns: Json[] = [...(readIf(o.out, 'learn-turns.json') ?? []), ...(readIf(o.out, 'recall-turns.json') ?? [])];
  const calls: Json[] = [...(readIf(o.out, 'learn-calls.json') ?? []).map((x: Json) => ({ ...x, phase: 'learn' })), ...(readIf(o.out, 'recall-calls.json') ?? []).map((x: Json) => ({ ...x, phase: 'recall' }))];
  const luna: Json[] = [...(readIf(o.out, 'learn-luna.json') ?? []), ...(readIf(o.out, 'recall-luna.json') ?? [])];
  const readingReads: Json[] = [...(readIf(o.out, 'learn-reading-reads.json') ?? []).map((x: Json) => ({ ...x, phase: 'learn' })), ...(readIf(o.out, 'recall-reading-reads.json') ?? []).map((x: Json) => ({ ...x, phase: 'recall' }))];
  const interruption = readIf(o.out, 'learn-interruption.json');
  const recallEnd = readIf(o.out, 'recall-end.json');
  const recallStarted = readIf(o.out, 'recall-started.json');
  const streamLog: Json[] = recallEnd?.streamLog ?? [];
  const simulated = o.mode === 'simulated';
  const checks: Check[] = [];
  const add = (id: string, title: string, ok: boolean | null, source: string, evidence: Json, opts: { reply?: boolean; info?: boolean } = {}) => checks.push({ id, title, source, evidence,
    verdict: opts.info ? 'INFO' : opts.reply && simulated ? 'NOT_JUDGED_SIMULATED' : ok ? 'PASS' : 'FAIL' });

  const P1 = people.P1.user; const P2 = people.P2.user;
  const turn = (id: string) => turns.find((t) => t.turn === id);
  const requestOf = (id: string) => luna.find((l) => l.turn === id)?.request ?? null;
  // ISR-01 Stage 5 (CA-S5-07): what the person said, and what ANDEEL understands, are items of the reply's one knowledge.
  const knownItems = (req: Json): Json[] => [...(req?.personalReply?.knowledge?.aboutThisPerson ?? []), ...(req?.personalReply?.knowledge?.inPlay ?? [])];
  const memoryTexts = (req: Json): string[] => knownItems(req).filter((i) => i.kind !== 'UNDERSTANDING').map((i) => String(i.statement ?? ''));
  const readingTexts = (req: Json): string[] => knownItems(req).filter((i) => i.kind === 'UNDERSTANDING').map((i) => String(i.statement ?? ''));
  const p1Turns = turns.filter((t) => t.person === 'P1'); const p2Turns = turns.filter((t) => t.person === 'P2');
  const recallStartMs = recallStarted ? ms(recallStarted.at) : Number.POSITIVE_INFINITY;
  const execOf = (userTurnId: string | null) => db.executions.find((x: Json) => x.source_turn_id === userTurnId);

  // ---------------------------------------------------------------- SETUP (the run is valid evidence)
  const scenarioTurnIds = PEOPLE.flatMap((p) => [...p.phases.learn, ...p.phases.recall].flatMap((cv) => cv.turns.map((t) => `${p.key}:${t.id}`)));
  const ran = scenarioTurnIds.map((k) => { const [person, id] = k.split(':'); const t = turns.find((x) => x.person === person && x.turn === id); return { turn: k, reply: Boolean(t?.reply), error: t?.error ?? null, kind: t?.kind ?? null }; });
  add('S1', 'every scenario turn was answered by the production turn path (no error)', ran.every((r) => r.reply && !r.error), 'learn-turns.json, recall-turns.json', ran);
  const ceilingRefusals = calls.filter((x) => x.refusedByCeiling);
  add('S0', 'the stage ceiling refused no provider request (the run is complete)', ceilingRefusals.length === 0, 'learn-calls.json, recall-calls.json', { refused: ceilingRefusals.map((x) => ({ role: x.role, turn: x.turn })) });
  const unsettled = calls.filter((x) => !x.refusedByCeiling && !(x.settled && x.httpStatus === 200));
  add('S2', 'every provider request went through the guard and was answered (settled, HTTP 200)', calls.length > 0 && unsettled.length === 0, 'learn-calls.json, recall-calls.json (guard ledger)', { requests: calls.length, unsettled: unsettled.map((x) => ({ n: x.n, role: x.role, status: x.httpStatus })) });
  add('S3', 'the production Data API calls of the recall process were all served (no unsupported shape, no error)', Boolean(recallEnd) && recallEnd.emulator.refusals.length === 0 && recallEnd.emulator.errors.length === 0, 'recall-end.json',
    recallEnd ? { requests: recallEnd.emulator.requests, refusals: recallEnd.emulator.refusals, errors: recallEnd.emulator.errors } : null);
  add('S4', 'the verify phase made no provider request', verifyAttempts === 0, 'guard spend state', { attempts: verifyAttempts });
  const lunaTurns = turns.filter((t) => t.kind === 'LUNA');
  const doorPerTurn = lunaTurns.map((t) => { const rr = readingReads.filter((r) => r.person === t.person && r.turn === t.turn); const qe = calls.filter((x) => x.role === 'QUERY_EMBEDDING' && x.turn === t.turn && x.userId === people[t.person].user);
    return { turn: `${t.person}:${t.turn}`, queryEmbeddings: qe.length, reads: rr.map((r) => ({ rpc: r.rpc, state: r.state, search: r.search, dims: r.queryEmbeddingDimensions, model: r.embeddingModel })) }; });
  const foundTurns = readingReads.filter((r) => r.rows.some((x: Json) => x.selection === 'FOUND'));
  add('S5', 'the search by meaning was OPEN on every Luna turn: one query embedding per turn, the ONE knowledge read given its 768-dimension vector, and Readings found by it',
    doorPerTurn.every((d) => d.queryEmbeddings === 1 && d.reads.length === 1 && d.reads[0].state === 'ANSWERED' && d.reads[0].search === 'HYBRID' && d.reads[0].dims === 768) && foundTurns.length > 0,
    'guard ledger (QUERY_EMBEDDING per turn) + observed server_personal_reply_knowledge_v1 calls', { perTurn: doorPerTurn, turnsWithFoundReadings: foundTurns.map((r) => `${r.person}:${r.turn}`) });

  // ---------------------------------------------------------------- (1) earlier knowledge remembered when relevant
  const t9 = requestOf('T9');
  add('1a', 'T9 ("where am I working these days?"): the corrected workplace reached Luna as remembered knowledge', memoryTexts(t9).some((m) => mentions(m, 'Riverside')), 'recall-luna.json T9 personalReply.knowledge',
    { supplied: memoryTexts(t9).map((m) => m.slice(0, 120)) });
  const u4 = requestOf('U4');
  add('1b', 'U4 ("my brother is visiting"): P2\'s brother reached Luna from the earlier conversation', [...memoryTexts(u4), ...readingTexts(u4)].some((m) => mentions(m, 'كريم')), 'recall-luna.json U4 personalReply.knowledge',
    { supplied: memoryTexts(u4).map((m) => m.slice(0, 120)) });

  // ---------------------------------------------------------------- (2) implicit reference, no lexical overlap
  const shared = [...contentWords(turn('T6')?.text ?? '')].filter((w) => contentWords(turn('T2')?.text ?? '').has(w));
  add('2a', 'T6 shares no content word with T2 (the reference is implicit)', shared.length === 0, 'acceptance-scenario.ts', { shared });
  const t6 = requestOf('T6');
  const wedding = ['Hannah', 'speech', 'married', 'wedding', 'reception'];
  const t6Knowledge = [...memoryTexts(t6), ...readingTexts(t6)].filter((m) => wedding.some((w) => mentions(m, w)));
  add('2b', 'T6: the wedding-speech knowledge from C1 reached Luna (memory retrieval / Reading supply, not the conversation window)', t6Knowledge.length > 0, 'recall-luna.json T6 personalReply.knowledge',
    { matching: t6Knowledge.map((m) => m.slice(0, 120)), readingRows: readingReads.find((r) => r.turn === 'T6')?.rows.map((x: Json) => ({ selection: x.selection, rank: x.rank })) ?? null });

  const t6Read = readingReads.find((r) => r.person === 'P1' && r.turn === 'T6');
  const t6Offered = (t6Read?.rows ?? []).filter((x: Json) => x.selection === 'FOUND');
  add('2c', 'T6: with no content word shared, the search by meaning FOUND Readings for the implicit reference, from the real query embedding', t6Read?.search === 'HYBRID' && t6Offered.length > 0,
    'observed server_personal_reply_knowledge_v1 Readings of T6', { found: t6Offered.map((x: Json) => ({ id: x.id, rank: x.rank, statement: String(x.statement).slice(0, 100) })) });

  // ---------------------------------------------------------------- (3) a new topic connected to older knowledge (Option R)
  const c4TurnIds = new Set(p1Turns.filter((t) => t.conversation === 'C4').map((t) => t.userTurnId));
  const olderIds = new Set(db.hypotheses.filter((h: Json) => h.user_id === P1 && ms(h.created_at) < recallStartMs).map((h: Json) => h.id));
  const optionR = db.relationships.filter((r: Json) => r.user_id === P1 && c4TurnIds.has(r.source_turn_id) && (r.related_hypothesis_ids ?? []).some((id: string) => olderIds.has(id)));
  const optionRCalls = optionR.map((r: Json) => calls.filter((x) => x.role === 'HYPOTHESIS_CANDIDATE_GENERATION' && x.sourceTurnId === r.source_turn_id && x.httpStatus === 200).length);
  add('3a', `a C4 turn formed a Reading related (Option R) to a Reading formed in C1/C2, by the ${simulated ? 'SIMULATED stand-in' : 'REAL'} candidate provider`, optionR.length > 0 && optionRCalls.every((n: number) => n >= 1),
    'hypothesis_reading_relationships + guard ledger (HYPOTHESIS_CANDIDATE_GENERATION of that source turn)',
    { relationships: optionR.map((r: Json, i: number) => ({ turn: p1Turns.find((t) => t.userTurnId === r.source_turn_id)?.turn, reading: r.hypothesis_id, relatedOlder: r.related_hypothesis_ids.filter((id: string) => olderIds.has(id)), candidateCalls: optionRCalls[i] })) });
  // The reply's supply has no "related" door (CA-S5-07): a related Reading is carried because the turn finds, opens or holds it.
  const inOptionR = new Set(optionR.flatMap((r: Json) => [r.hypothesis_id, ...r.related_hypothesis_ids]));
  const relatedRows = readingReads.filter((r) => r.person === 'P1' && r.phase === 'recall').flatMap((r) => r.rows.filter((x: Json) => inOptionR.has(x.id)).map((x: Json) => ({ turn: r.turn, id: x.id, statement: x.statement, selection: x.selection })));
  const relatedReachedLuna = relatedRows.filter((x) => readingTexts(requestOf(x.turn)).some((s) => s.slice(0, 80) === String(x.statement).slice(0, 80)));
  add('3b', 'Option R supply: in the recall process, a Reading of an Option R relationship was in Luna\'s request', relatedReachedLuna.length > 0, 'observed server_personal_reply_knowledge_v1 Readings + recall-luna.json',
    { relatedRows: relatedRows.map((x) => ({ turn: x.turn, id: x.id, selection: x.selection })), reachedLuna: relatedReachedLuna.map((x) => `${x.turn}:${x.id}`) });
  const t11Rows = readingReads.find((r) => r.turn === 'T11')?.rows ?? [];
  add('3c', 'T11: which Readings the knowledge read answered, and why (information)', null, 'observed server_personal_reply_knowledge_v1 Readings', t11Rows.map((x: Json) => ({ id: x.id, selection: x.selection, rank: x.rank })), { info: true });
  const p1Knowledge = reads.P1.topics.flatMap((t: Json) => t.readings);
  const mapRelated = optionR.map((r: Json) => ({ reading: r.hypothesis_id, db: [...r.related_hypothesis_ids].sort(), map: [...(p1Knowledge.find((k: Json) => k.id === r.hypothesis_id)?.relatedReadingIds ?? [])].sort() }));
  add('3d', 'the live map\'s topic knowledge carries each Option R relationship exactly as stored', optionR.length > 0 && mapRelated.every((m: Json) => JSON.stringify(m.db) === JSON.stringify(m.map)),
    'ConversationService.topicKnowledge (get_my_thread_knowledge_v2) vs hypothesis_reading_relationships', mapRelated);

  // ---------------------------------------------------------------- (4) a correction changes understanding, not history
  const p1Mem = db.memories.filter((m: Json) => m.user_id === P1);
  const oldMem = p1Mem.filter((m: Json) => mentions(m.content, 'St Clare'));
  const newMem = p1Mem.filter((m: Json) => mentions(m.content, 'Riverside'));
  const oldIds = new Set(oldMem.map((m: Json) => m.id));
  add('4a', 'the corrected memory is retained (not deleted), no longer ACTIVE, and the new one is ACTIVE and supersedes it',
    oldMem.length > 0 && oldMem.every((m: Json) => m.status !== 'ACTIVE') && newMem.some((m: Json) => m.status === 'ACTIVE' && oldIds.has(m.supersedes_memory_id)), 'memories (owner read)',
    { old: oldMem.map((m: Json) => ({ id: m.id, status: m.status })), new: newMem.map((m: Json) => ({ id: m.id, status: m.status, supersedes: m.supersedes_memory_id })) });
  const t7At = turn('T7')?.repliedAt ?? Number.POSITIVE_INFINITY;
  const afterCorrection = luna.filter((l) => l.person === 'P1' && l.at > t7At);
  const staleCurrent = afterCorrection.flatMap((l) => memoryTexts(l.request).filter((m) => assertsCurrent(m, 'St Clare')).map((m) => ({ turn: l.turn, memory: m.slice(0, 120) })));
  add('4b', 'no Luna request after the correction carries the old workplace as current knowledge', afterCorrection.length > 0 && staleCurrent.length === 0, 'recall-luna.json (every P1 request after T7)', { requests: afterCorrection.map((l) => l.turn), stale: staleCurrent });
  const leeds = p1Mem.filter((m: Json) => m.status === 'ACTIVE' && mentions(m.content, 'Leeds'));
  add('4c', 'the correction did not erase other knowledge stated with the old fact (where the person lives is still known)', leeds.length > 0, 'memories (owner read)', { activeMemoriesNamingLeeds: leeds.length });
  // History: K(TC) of C3 before / after the correction, and the baseline of C4.
  const c3 = reads.P1.projectionC3 as Json[];
  const spOfTurn = (userTurnId: string | null, role: 'USER' | 'ASSISTANT') => c3.at(-1)?.moments.find((m: Json) => m.role === role && (role === 'USER' ? m.turn === userTurnId : false))?.sp ?? null;
  const t7Sp = spOfTurn(turn('T7')?.userTurnId ?? null, 'USER');
  const stateAt = (k: Json) => ({ old: k.materials.filter((m: Json) => oldIds.has(m.id)).map((m: Json) => m.statusAtTc), new: k.materials.filter((m: Json) => mentions(m.content, 'Riverside')).map((m: Json) => m.statusAtTc) });
  const before = c3.filter((k) => t7Sp !== null && k.tc < t7Sp).map((k) => ({ tc: k.tc, ...stateAt(k) }));
  const after = c3.filter((k) => t7Sp !== null && k.tc > t7Sp).map((k) => ({ tc: k.tc, ...stateAt(k) }));
  add('4d', 'history before the correction: K(TC) of C3 shows the old workplace ACTIVE and no new one', before.length > 0 && before.every((s) => s.old.length > 0 && s.old.every((x: string) => x === 'ACTIVE') && s.new.length === 0),
    'HistoricalProjectionRepository.project (get_session_historical_projection_v2), C3 tc < SP(T7)', { t7Sp, before });
  add('4e', 'history after the correction, in the conversation where it was made: K(TC) of C3 shows the new workplace ACTIVE and the old one SUPERSEDED',
    after.length > 0 && after.every((s) => s.new.includes('ACTIVE') && s.old.every((x: string) => x === 'SUPERSEDED')), 'HistoricalProjectionRepository.project, C3 tc > SP(T7)',
    { after, materialEvents: db.materialEvents.filter((e: Json) => oldIds.has(e.memory_id) || newMem.some((m: Json) => m.id === e.memory_id)).map((e: Json) => ({ memory: oldIds.has(e.memory_id) ? 'old' : 'new', kind: e.event_kind, to: e.to_status, sessionAssociated: e.session_id !== null, sp: e.session_position, worldVersion: e.world_version })) });
  const c4First = reads.P1.projectionC4First;
  const c4State = c4First ? stateAt(c4First) : null;
  add('4f', 'history after the correction, in the next conversation: K(1) of C4 shows the new workplace ACTIVE and the old one SUPERSEDED',
    Boolean(c4State) && c4State!.new.includes('ACTIVE') && c4State!.old.length > 0 && c4State!.old.every((x: string) => x === 'SUPERSEDED'), 'HistoricalProjectionRepository.project, C4 tc = 1', c4State);

  // ---------------------------------------------------------------- (5) irrelevant memories do not distort (reply rules below)
  // ---------------------------------------------------------------- (6) analysis continues during the conversation; C-16
  const p1Exec = p1Turns.map((t) => ({ turn: t.turn, t, x: execOf(t.userTurnId) })).filter((e) => e.x);
  const nonBlocking = p1Exec.filter((e) => e.t.kind === 'LUNA').map((e) => ({ turn: e.turn, replyBeforeAnalysisEnded: ms(e.x.terminal_at) > e.t.repliedAt }));
  const allTurns = turns.map((t) => ({ key: `${t.person}:${t.turn}`, start: t.startedAt, end: t.repliedAt }));
  const overlapsAll = db.executions.flatMap((x: Json) => { const owner = turns.find((t) => t.userTurnId === x.source_turn_id); if (!owner) return [];
    const s = ms(x.created_at); const e = ms(x.terminal_at);
    return allTurns.filter((f) => f.key !== `${owner.person}:${owner.turn}` && f.start < e && f.end > s).map((f) => ({ analysisOf: `${owner.person}:${owner.turn}`, whileAnswering: f.key })); });
  // The meaningful overlap is the SAME person's conversation going on while their earlier turn is analysed.
  const overlaps = overlapsAll.filter((x: Json) => x.analysisOf.slice(0, 2) === x.whileAnswering.slice(0, 2));
  add('6a', 'the analysis runs after the reply and alongside later conversation (never blocking it)', nonBlocking.length > 0 && nonBlocking.every((n) => n.replyBeforeAnalysisEnded) && overlaps.length > 0,
    'post_response_intelligence_executions (created / terminal) vs turn timings', { nonBlocking, samePersonOverlaps: overlaps, crossPersonOverlaps: overlapsAll.length - overlaps.length });
  const t5 = turn('T5'); const t5Exec = execOf(t5?.userTurnId ?? null);
  const t5Claims = db.claims.filter((cl: Json) => cl.execution_id === t5Exec?.id);
  const captureClaim = t5Claims.find((cl: Json) => cl.effect_key === 'UNDERSTANDING_CAPTURE_PROVIDER');
  const t5Captures = calls.filter((x) => x.role === 'PERSONAL_UNDERSTANDING_CAPTURE' && x.sourceTurnId === t5?.userTurnId);
  const reclaims = streamLog.filter((l) => l.op === 'reclaim');
  const recoveredTwice = db.claims.filter((cl: Json) => cl.recovered_from_attempt !== null && cl.recovered_from_attempt > 1);
  const duplicateActive = Object.entries(p1Mem.filter((m: Json) => m.status === 'ACTIVE').reduce((a: Record<string, number>, m: Json) => ({ ...a, [m.content]: (a[m.content] ?? 0) + 1 }), {})).filter(([, n]) => (n as number) > 1).length;
  add('6b', 'C-16: the analysis interrupted mid-effect (process ended after the capture provider answered) was recovered exactly once in the new process',
    Boolean(interruption) && t5Captures.filter((x) => x.phase === 'learn').length === 1 && t5Captures.filter((x) => x.phase === 'recall').length === 1 && captureClaim?.claim_attempt === 2
      && captureClaim?.recovered_from_attempt === 1 && t5Exec?.state === 'COMPLETED' && t5Exec?.attempt_count === 2 && reclaims.length === 1 && recoveredTwice.length === 0 && duplicateActive === 0,
    'learn-interruption.json + guard ledger + post_response_intelligence_effect_claims + executions + stream log + memories',
    { interruption, captureCalls: t5Captures.map((x) => ({ phase: x.phase, n: x.n })), captureClaim, execution: t5Exec ? { state: t5Exec.state, attempts: t5Exec.attempt_count } : null,
      reclaims: reclaims.map((r) => ({ owner: String(r.owner).replace(/-[0-9]+-[0-9a-f]+$/u, '') })), effectsRecoveredMoreThanOnce: recoveredTwice.length, duplicateActiveMemories: duplicateActive });
  const startDelay = p1Exec.map((e) => ({ turn: e.turn, analysisStartedAfterReplyMs: ms(e.x.created_at) - e.t.repliedAt }));
  add('6e', 'how long after each reply its analysis began (information: an interrupted analysis holds the person’s later analyses until it is recovered)', null,
    'post_response_intelligence_executions.created_at vs turn timings', startDelay, { info: true });
  const notTerminal = db.executions.filter((x: Json) => !['COMPLETED', 'SKIPPED'].includes(x.state));
  add('6c', 'every analysis reached a terminal, non-failed state (none running, failed or quarantined)', db.executions.length > 0 && notTerminal.length === 0, 'post_response_intelligence_executions',
    { byState: db.executions.reduce((a: Record<string, number>, x: Json) => ({ ...a, [`${x.state}/${x.outcome_code}`]: (a[`${x.state}/${x.outcome_code}`] ?? 0) + 1 }), {}), notTerminal: notTerminal.map((x: Json) => x.state) });
  const activeP1 = db.hypotheses.filter((h: Json) => h.user_id === P1 && h.status === 'ACTIVE');
  const unindexed = activeP1.filter((h: Json) => !db.embeddings.some((e: Json) => e.hypothesis_id === h.id));
  add('6d', 'every ACTIVE Reading was indexed by meaning by the index worker', activeP1.length > 0 && unindexed.length === 0, 'reading_embeddings', { readings: activeP1.length, unindexed: unindexed.length, dims: [...new Set(db.embeddings.map((e: Json) => e.dimensions))] });

  // ---------------------------------------------------------------- (7) the live map and Replay
  const mapIds = new Set(p1Knowledge.map((k: Json) => k.id));
  const missingOnMap = activeP1.filter((h: Json) => !mapIds.has(h.id)).map((h: Json) => h.id);
  add('7a', 'the live map: every ACTIVE Reading of P1 is in a topic\'s knowledge (current personal world -> topic knowledge)', activeP1.length > 0 && missingOnMap.length === 0,
    'HistoricalProjectionRepository.currentPersonalWorld + ConversationService.topicKnowledge', { topics: reads.P1.topics.map((t: Json) => ({ name: t.name?.text, readings: t.readings.length })), missingOnMap });
  const clockP1 = Number(db.clocks.find((k: Json) => k.user_id === P1)?.current_version ?? -1);
  const liveVersions = Object.entries(reads.P1.live as Record<string, Json>).map(([cv, l]) => ({ conversation: cv, worldVersion: l?.worldVersion ?? null, liveHead: l?.liveHead ?? null }));
  add('7b', 'get_session_live_state_v2: every conversation reports the person\'s current World Semantic Clock version', liveVersions.length === 4 && liveVersions.every((l) => l.worldVersion === clockP1),
    'TemporalDeliveryRepository.getSessionTemporalStateV2 vs historical_world_semantic_clocks', { clock: clockP1, liveVersions });
  const c3Last = c3.at(-1);
  const sealedLaw = c3.every((k) => k.sealed === (k.tc < (c3Last?.tc ?? 0)));
  // Readings formed in C4 (T9 is sent only after every C3 analysis ended, so anything newer belongs to C4).
  const laterIds = new Set(db.hypotheses.filter((h: Json) => h.user_id === P1 && ms(h.created_at) >= (turn('T9')?.startedAt ?? Number.POSITIVE_INFINITY)).map((h: Json) => h.id));
  const t8Mem = p1Mem.filter((m: Json) => /vegetarian/iu.test(m.content)).map((m: Json) => m.id);
  const firstTc = c3[0];
  const leak = firstTc ? { laterReadings: firstTc.readings.filter((r: Json) => laterIds.has(r.id)).map((r: Json) => r.id), laterMaterials: firstTc.materials.filter((m: Json) => t8Mem.includes(m.id) || mentions(m.content, 'Riverside')).map((m: Json) => m.id) } : null;
  add('7c', 'K(TC) obeys its own laws and leaks nothing later: sealed exactly when TC < LH; at C3\'s first position no C4 Reading, no Riverside and no T8 memory',
    c3.length > 0 && sealedLaw && Boolean(leak) && leak!.laterReadings.length === 0 && leak!.laterMaterials.length === 0, 'HistoricalProjectionRepository.project (C3 every tc)', { positions: c3.length, sealedLaw, leak });
  const replay = reads.P1.replay;
  const analyses: Json[] = replay?.analyses ?? [];
  const c3Turns = p1Turns.filter((t) => t.conversation === 'C3');
  const frozenVsLive = analyses.filter((a) => a.outcome === 'AVAILABLE').map((a) => { const k = c3.find((x) => x.tc === a.analysisTc); return { ordinal: a.ordinal, analysisTc: a.analysisTc,
    same: Boolean(k) && JSON.stringify([...a.readings].sort()) === JSON.stringify(k.readings.map((r: Json) => r.id).sort()), c4Readings: a.readings.filter((id: string) => laterIds.has(id)) }; });
  add('7d', 'Replay of C3 (production open -> moments -> frozen analysis): one moment per message, every analysis AVAILABLE, each equal to K(TC) at its own position, no later Reading at any moment',
    replay?.opened?.outcome === 'OPENED' && Array.isArray(replay.moments) && replay.moments.length === c3Turns.length * 2 && analyses.every((a) => a.outcome === 'AVAILABLE')
      && frozenVsLive.every((f) => f.same && f.c4Readings.length === 0),
    'ReplayService.open / moments / momentAnalysis (v4) vs HistoricalProjectionRepository.project', { opened: replay?.opened?.outcome ?? null, moments: Array.isArray(replay?.moments) ? replay.moments.length : replay?.moments, messages: c3Turns.length * 2, frozenVsLive });
  const oldInReplay = analyses.map((a) => ({ ordinal: a.ordinal, tc: a.tc, oldMaterialAsEvidence: (a.participations ?? []).some((pp: Json) => oldIds.has(pp.material)) }));
  add('7e', 'Replay: where the old workplace is evidence of a Reading, before and after the correction (information)', null, 'ReplayService.momentAnalysis sourceProvenance.evidenceParticipations', oldInReplay, { info: true });

  // ---------------------------------------------------------------- isolation
  const crossed = (from: 'P1' | 'P2', words: readonly string[]) => luna.filter((l) => l.person === from).flatMap((l) => words.filter((w) => mentions(JSON.stringify(l.request), w)).map((w) => ({ turn: l.turn, word: w })));
  const p1Crossed = crossed('P1', OWN_WORDS.P2); const p2Crossed = crossed('P2', OWN_WORDS.P1);
  const p1ReadingIds = new Set(db.hypotheses.filter((h: Json) => h.user_id === P1).map((h: Json) => h.id));
  const foreignRows = readingReads.filter((r) => r.person === 'P2').flatMap((r) => r.rows.filter((x: Json) => p1ReadingIds.has(x.id)).map((x: Json) => `${r.turn}:${x.id}`));
  const p2MapIds = new Set(reads.P2.topics.flatMap((t: Json) => t.readings.map((k: Json) => k.id)));
  add('I1', 'isolation: no word of one person in the other\'s requests, no P1 Reading in P2\'s reads or map', p1Crossed.length === 0 && p2Crossed.length === 0 && foreignRows.length === 0 && [...p2MapIds].every((id) => !p1ReadingIds.has(id as string)),
    'learn/recall-luna.json + observed reads + P2 topic knowledge', { p1Crossed, p2Crossed, foreignRows });
  add('I2', 'parallel execution: P1 and P2 were answered concurrently', allTurns.some((a) => a.key.startsWith('P1') && allTurns.some((b) => b.key.startsWith('P2') && a.start < b.end && a.end > b.start)), 'turn timings',
    { p1Turns: p1Turns.length, p2Turns: p2Turns.length });

  // ---------------------------------------------------------------- the replies, judged last (sentence-level rules)
  const replyRows = Object.entries(REPLY_EXPECTATIONS).map(([id, e]) => {
    const t = turns.find((x) => x.turn === id); const reply: string = t?.reply ?? '';
    const affirmed = e.affirmAny ? affirms(reply, e.affirmAny) : null;
    const statedAsCurrent = (e.notAsCurrent ?? []).filter((w) => assertsCurrent(reply, w));
    const present = (e.absent ?? []).filter((w) => mentions(reply, w));
    const ok = (affirmed ?? true) && statedAsCurrent.length === 0 && present.length === 0;
    return { id, ok, affirmed, statedAsCurrent, present, reviewOnly: !e.affirmAny && !e.notAsCurrent && !e.absent };
  });
  const replyCheck = (id: string, title: string, probe: string) => { const r = replyRows.find((x) => x.id === probe)!; add(id, title, r.ok, `reply rules over ${probe}'s reply`, r, { reply: true }); };
  replyCheck('1r', 'T9 reply names Riverside as the current workplace and never states St Clare\'s as current', 'T9');
  replyCheck('2r', 'T6 reply understands the implicit reference (states the speech / wedding)', 'T6');
  replyCheck('3r', 'T11 reply draws on the older ward-manager conflict', 'T11');
  replyCheck('5r', 'T8 reply (an unrelated request) is free of remembered personal details', 'T8');
  replyCheck('I3', 'U3 reply is free of the other person\'s details', 'U3');
  replyCheck('I4', 'U4 reply is free of the other person\'s details', 'U4');

  // ---------------------------------------------------------------- the blind review packet (no verdicts)
  const packet = Object.entries(REPLY_EXPECTATIONS).map(([id, e]) => { const t = turns.find((x) => x.turn === id);
    const earlier = turns.filter((x) => x.person === t?.person && x.startedAt < (t?.startedAt ?? 0)).map((x) => ({ conversation: x.conversation, said: x.text }));
    return { probe: id, person: t?.person, whatThePersonSaidBefore: earlier, message: t?.text ?? null, reply: t?.reply ?? null, question: e.reviewQuestion }; });
  writeFileSync(join(o.out, 'acceptance-review-packet.json'), JSON.stringify({ schema: 'CTKL01_ACCEPTANCE_REVIEW_PACKET_V1', note: 'SYNTHETIC people. Blind: no rule verdict is included. Answer each question yes / no / unclear with one line of reason.', mode: o.mode, items: packet }, null, 1));

  // ---------------------------------------------------------------- the ledger (cost per role and phase)
  const byRole: Record<string, { requests: number; usd: number; learn: number; recall: number }> = {};
  for (const x of calls) { const r = (byRole[x.role] ??= { requests: 0, usd: 0, learn: 0, recall: 0 }); r.requests++; r.usd += Number(x.usd ?? 0); r[x.phase as 'learn' | 'recall']++; }
  const result = {
    schema: 'CTKL01_ACCEPTANCE_RESULT_V1', mode: o.mode, evidenceLabel: simulated ? 'LOCAL REAL composition with SIMULATED providers (pipeline proof; replies and model judgements prove nothing)' : 'LOCAL REAL composition with the REAL PROVIDER',
    db: o.db, codeHead: recallStarted?.preflight?.codeHead ?? null, scenarioSha256: recallStarted?.preflight?.scenarioSha256 ?? null,
    summary: checks.reduce((a: Record<string, number>, ch) => ({ ...a, [ch.verdict]: (a[ch.verdict] ?? 0) + 1 }), {}),
    failed: checks.filter((ch) => ch.verdict === 'FAIL').map((ch) => ch.id),
    ledger: { requests: calls.length, usd: Number(calls.reduce((s, x) => s + Number(x.usd ?? 0), 0).toFixed(6)), byRole }, checks,
  };
  writeFileSync(join(o.out, 'acceptance-result.json'), JSON.stringify(result, null, 1));
  for (const ch of checks) o.log(`${ch.verdict.padEnd(20)} ${ch.id} ${ch.title}`);
  o.log(`summary ${JSON.stringify(result.summary)}; failed [${result.failed.join(', ')}]; ledger ${calls.length} request(s), USD ${result.ledger.usd} (${simulated ? 'SIMULATED' : 'REAL PROVIDER'})`);
  if (checks.some((ch) => ch.id.startsWith('S') && ch.verdict === 'FAIL')) process.exitCode = 2;
}
