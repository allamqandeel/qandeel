/**
 * MAP-RECOVERY-01 M5 — synthetic Replay wires for the historical-fidelity proof (no customer content, no provider call).
 *
 * Each scene is the server's exact Replay wire (version, moments, and one analysis per moment and depth) in the shape the
 * S7-03 proof captured from the real API (`replay-composite/__fixtures__/replay-wire.json`), so the production client
 * decodes it and the production chain (`replayMomentScenes` → timeline → camera plan → frame plan → both renderers)
 * runs over it unchanged. The analyses are built with the map's wire-legal disclosure fixture, at each moment's
 * `analysisTc` (OWN: its own; HELD: the sealed one before it; ABSENT: NOT_ANALYZED), and every name is the name AS IT
 * STOOD at that TC (0208 / 0210 `resolve_thread_name_at_v1`): a later rename is never visible earlier.
 */
import type { DisclosedThreadRelation, ThreadRelationKind } from '@qandeel/runtime';
import { disclosureFixture, type AppearanceFixture, type ReadingFixture } from '../../map/__fixtures__/disclosure';
import { REPLAY_WIRE, type ReplayWireScene } from '../../replay-composite/__fixtures__/replay-wire';

const DEPTHS = ['WORLD', 'THREAD', 'SESSION', 'ANALYTICAL_OBJECT', 'SOURCE_PROVENANCE'] as const;

export interface SyntheticTopic {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly establishedSp: number;
  /** The topic's name from each SP on (ascending), with its 0210 source. */
  readonly names: readonly (readonly [number, string, 'USER_ALIAS' | 'QANDEEL_NAME' | 'GROUNDING_WORDING'])[];
  /** The topic's state at TC from each SP on (0070 / 0194: active; dormant after a sustained departure; reopened
   * when the conversation comes back); ACTIVE when absent. */
  readonly states?: readonly (readonly [number, 'ESTABLISHED_ACTIVE' | 'ESTABLISHED_DORMANT' | 'ESTABLISHED_REOPENED'])[];
}
export interface SyntheticBinding { readonly readingId: string; readonly bindingId: string; readonly threadId: string; readonly boundSp: number }
export interface SyntheticMoment {
  readonly ordinal: number;
  readonly state: 'OWN' | 'HELD' | 'ABSENT';
  /** HELD: the sealed SP it shows. */
  readonly heldTc?: number;
  readonly role: 'USER' | 'ASSISTANT';
  readonly text: string;
}
export interface SyntheticHistory {
  readonly name: string;
  readonly topics: readonly SyntheticTopic[];
  readonly bindings: readonly SyntheticBinding[];
  readonly moments: readonly SyntheticMoment[];
  /**
   * MAP-RECOVERY-01 FIX-2: the 0210 ledger's relation records, oldest first — `[sp, a, b, kind]`, stored a < b with the
   * kind read from a's side. At a TC the latest record per pair wins and NOT_RELATED withdraws it (0210
   * `server_read_thread_relations_v1`, through 0211).
   */
  readonly relations?: readonly (readonly [number, string, string, ThreadRelationKind | 'NOT_RELATED'])[];
}

/** The name a topic carried at `tc` (as the server resolves it then), or undefined before it existed. */
export function nameAt(topic: SyntheticTopic, tc: number): readonly [string, string] | undefined {
  if (topic.establishedSp > tc) return undefined;
  let found: readonly [string, string] | undefined;
  for (const [sp, text, source] of topic.names) if (sp <= tc) found = [text, source];
  return found;
}
/** The topics established by `tc` and their names then. */
export const knownAt = (history: SyntheticHistory, tc: number) =>
  history.topics.filter((t) => t.establishedSp <= tc).map((t) => ({ id: t.id, name: nameAt(t, tc)![0] }));
/** The topic's lifecycle at `tc`. */
export function stateAt(topic: SyntheticTopic, tc: number): 'ESTABLISHED_ACTIVE' | 'ESTABLISHED_DORMANT' | 'ESTABLISHED_REOPENED' {
  let found: 'ESTABLISHED_ACTIVE' | 'ESTABLISHED_DORMANT' | 'ESTABLISHED_REOPENED' = 'ESTABLISHED_ACTIVE';
  for (const [sp, state] of topic.states ?? []) if (sp <= tc) found = state;
  return found;
}
/** The established relations known at `tc` between topics established by then, as 0211 serves them (a < b, ordered). */
export function relationsAt(history: SyntheticHistory, tc: number): DisclosedThreadRelation[] {
  const established = new Set(history.topics.filter((t) => t.establishedSp <= tc).map((t) => t.id));
  const latest = new Map<string, readonly [string, string, ThreadRelationKind | 'NOT_RELATED']>();
  for (const [sp, a, b, kind] of history.relations ?? []) {
    if (!(a < b)) throw new Error(`a relation record is stored a < b: ${a} / ${b}`);
    if (sp <= tc) latest.set(`${a}|${b}`, [a, b, kind]);
  }
  return [...latest.values()]
    .filter(([a, b, kind]) => kind !== 'NOT_RELATED' && established.has(a) && established.has(b))
    .map(([a, b, kind]) => ({ a, b, kind: kind as ThreadRelationKind }))
    .sort((x, y) => (x.a === y.a ? (x.b < y.b ? -1 : 1) : x.a < y.a ? -1 : 1));
}
export const analysisTcOf = (m: SyntheticMoment): number | null => (m.state === 'OWN' ? m.ordinal : m.state === 'HELD' ? m.heldTc! : null);

const FAR = 1_000_000;
export function syntheticReplayWire(history: SyntheticHistory): ReplayWireScene {
  const main = REPLAY_WIRE.scenes.main;
  const lastTc = history.moments.length;
  const analysis: Record<string, Record<string, unknown>> = {};
  for (const m of history.moments) {
    const at = analysisTcOf(m);
    analysis[String(m.ordinal)] = Object.fromEntries(DEPTHS.map((depth) => {
      if (at === null) return [depth, { outcome: 'NOT_ANALYZED', ordinal: m.ordinal, tc: m.ordinal }];
      const threads = history.topics.filter((t) => t.establishedSp <= at).map((t) => {
        const [text, source] = nameAt(t, at)!;
        return { id: t.id, x: String(Math.round(t.x * FAR)), y: String(Math.round(t.y * FAR)), establishedSp: t.establishedSp, name: text, nameSource: source as 'USER_ALIAS', state: stateAt(t, at) };
      });
      const bound = history.bindings.filter((b) => b.boundSp <= at);
      const appearances: AppearanceFixture[] = bound.map((b) => ({ bindingId: b.bindingId, threadId: b.threadId, readingId: b.readingId, boundSp: b.boundSp }));
      const readings: ReadingFixture[] = [...new Set(bound.map((b) => b.readingId))].map((id) => ({ id }));
      const d = disclosureFixture({ depth, sessionId: 'replay', tc: at, liveHead: lastTc, threads, appearances, readings }) as unknown as Record<string, unknown>;
      const world = d.world as { threads: Record<string, unknown>[] };
      // The Replay wire carries no cross-Session origin (S7-03 capture): the field is not part of it.
      // FIX-2 (0211 `read_my_replay_moment_analysis_v3`): the relations known at the analysis TC, on the world rung.
      const replayWorld = { ...world, threads: world.threads.map(({ origin: _origin, ...thread }) => thread), relations: relationsAt(history, at) };
      // The deeper rungs in the Replay's own shapes (the S7-03 capture): the SESSION rung without its Moments (the version's
      // source layer, read apart), the Readings as the captured ones (statement and lineage synthetic), nothing else held.
      const rank = DEPTHS.indexOf(depth);
      const withheld = { status: 'DEPTH_WITHHELD' };
      const template = (REPLAY_WIRE.scenes.main.analysis['4'].SOURCE_PROVENANCE as { analyticalObject: { value: { readings: Record<string, unknown>[] } } }).analyticalObject.value.readings[0];
      const analytical = { readings: readings.map((r) => ({ ...template, id: r.id, statement: `synthetic reading ${r.id.slice(0, 2)}` })), readingRelations: [], materials: [], gaps: [], questions: [], confidences: [] };
      return [depth, {
        outcome: 'AVAILABLE', ordinal: m.ordinal, tc: at, depth, world: replayWorld,
        thread: rank >= 1 ? d.thread : withheld,
        session: rank >= 2 ? { status: 'DISCLOSED', value: { emergingFocuses: [], questionAppearances: [] } } : withheld,
        analyticalObject: rank >= 3 ? { status: 'DISCLOSED', value: analytical } : withheld,
        sourceProvenance: rank >= 4 ? { status: 'DISCLOSED', value: { evidenceParticipations: [] } } : withheld,
      }];
    }));
  }
  return {
    scene: `MAP-RECOVERY-01 synthetic: ${history.name}`,
    replayId: main.replayId,
    versionId: main.versionId,
    version: { ...main.version, momentCount: history.moments.length, firstTc: 1, lastTc, finalized: true },
    moments: {
      outcome: 'FOUND',
      moments: history.moments.map((m) => ({
        ordinal: m.ordinal, tc: m.ordinal, analysisState: m.state, analysisTc: analysisTcOf(m), sourceRole: m.role,
        originalMedium: 'ORIGINAL_TEXT', omittedBefore: 0, text: m.text, voiceUnavailable: false,
      })),
    },
    analysis,
  };
}

const A = 'a1000000-0000-4000-8000-00000000000a';
const B = 'b2000000-0000-4000-8000-00000000000b';
const C = 'c3000000-0000-4000-8000-00000000000c';
/**
 * The multi-topic history the Product Owner's report calls for, one event per position so each is proven on its own:
 *  1 no analysis yet (ABSENT) · 2 topic A established (QANDEEL's name) · 3 a held reply · 4 topic B established later ·
 *  5 held (A dormant: a sustained departure) · 6 the conversation RETURNS to A (A reopened; no new knowledge) · 7 A
 *  DEVELOPS (a Reading bound to A) · 8 held · 9 a CONNECTION becomes known on B (a Reading bound to B) · 10 the person
 *  RENAMES A (their alias wins from 10 on, never before) · 11 held · 12 topic C established · 13 held · 14 nothing new.
 */
export const MULTI_TOPIC: SyntheticHistory = {
  name: 'multi-topic',
  topics: [
    { id: A, x: -0.55, y: -0.35, establishedSp: 2, names: [[2, 'Work and my manager', 'QANDEEL_NAME'], [10, 'My job', 'USER_ALIAS']], states: [[5, 'ESTABLISHED_DORMANT'], [6, 'ESTABLISHED_REOPENED']] },
    { id: B, x: 0.6, y: 0.25, establishedSp: 4, names: [[4, 'عائلتي', 'GROUNDING_WORDING']], states: [[7, 'ESTABLISHED_DORMANT'], [9, 'ESTABLISHED_REOPENED']] },
    { id: C, x: -0.1, y: 0.75, establishedSp: 12, names: [[12, 'السفر 2026', 'QANDEEL_NAME']] },
  ],
  bindings: [
    { readingId: 'e1000000-0000-4000-8000-0000000000e1', bindingId: 'f1000000-0000-4000-8000-0000000000f1', threadId: A, boundSp: 7 },
    { readingId: 'e2000000-0000-4000-8000-0000000000e2', bindingId: 'f2000000-0000-4000-8000-0000000000f2', threadId: B, boundSp: 9 },
  ],
  moments: [
    { ordinal: 1, state: 'ABSENT', role: 'USER', text: 'Hello.' },
    { ordinal: 2, state: 'OWN', role: 'USER', text: 'My manager keeps changing my tasks.' },
    { ordinal: 3, state: 'HELD', heldTc: 2, role: 'ASSISTANT', text: 'What changed this week?' },
    { ordinal: 4, state: 'OWN', role: 'USER', text: 'بيتي كمان مش مستقر.' },
    { ordinal: 5, state: 'HELD', heldTc: 4, role: 'ASSISTANT', text: 'إيه اللي بيحصل في البيت؟' },
    { ordinal: 6, state: 'OWN', role: 'USER', text: 'Back to work for a second.' },
    { ordinal: 7, state: 'OWN', role: 'USER', text: 'He moved my deadline again, the third time.' },
    { ordinal: 8, state: 'HELD', heldTc: 7, role: 'ASSISTANT', text: 'That sounds like a lot at once.' },
    { ordinal: 9, state: 'OWN', role: 'USER', text: 'أمي قلقانة عليا بسبب الشغل.' },
    { ordinal: 10, state: 'OWN', role: 'USER', text: 'Call the work one my job, not my manager.' },
    { ordinal: 11, state: 'HELD', heldTc: 10, role: 'ASSISTANT', text: 'Got it.' },
    { ordinal: 12, state: 'OWN', role: 'USER', text: 'وعايز أسافر السنة دي.' },
    { ordinal: 13, state: 'HELD', heldTc: 12, role: 'ASSISTANT', text: 'Where would you go?' },
    { ordinal: 14, state: 'OWN', role: 'USER', text: 'Somewhere quiet.' },
  ],
};

/**
 * MAP-RECOVERY-01 FIX-2 / FIX-4: the same conversation with the topics' relations the ledger came to know —
 *  6 A–B understood RELATED (with the return to A) · 9 A–B CORRECTED to PART_OF (with B's connection) · 12 C established
 *  and, at the same step, B–C and A–C understood RELATED (close-together events) · 14 A–B WITHDRAWN (NOT_RELATED).
 * Without the relations (MULTI_TOPIC) it is the BEFORE of the visual proof; with them, the AFTER.
 */
export const RELATED_TOPICS: SyntheticHistory = {
  ...MULTI_TOPIC,
  name: 'multi-topic with relations',
  relations: [[6, A, B, 'RELATED'], [9, A, B, 'PART_OF'], [12, B, C, 'RELATED'], [12, A, C, 'RELATED'], [14, A, B, 'NOT_RELATED']],
};

/** The control: one topic for the whole conversation — one title on the stage is then the truth, not a defect. */
export const SINGLE_TOPIC: SyntheticHistory = {
  name: 'single-topic control',
  topics: [{ id: A, x: 0.1, y: -0.2, establishedSp: 1, names: [[1, 'Work and my manager', 'QANDEEL_NAME']] }],
  bindings: [],
  moments: Array.from({ length: 8 }, (_, i) => ({ ordinal: i + 1, state: i === 0 || i % 2 === 0 ? 'OWN' as const : 'HELD' as const, heldTc: i, role: i % 2 === 0 ? 'USER' as const : 'ASSISTANT' as const, text: `message ${i + 1}` })),
};

/**
 * The PO's case, synthetic: ~14 minutes (893.5 s) of conversation in which the analysis stalled after the first topic —
 * one OWN analysis early, then every later moment HELD at it (QRE-01 P1 / P9: the Live Head stalled at SP 11).
 */
export function stalledLongHistory(count: number, stalledAt: number): SyntheticHistory {
  return {
    name: 'long, analysis stalled after the first topic',
    topics: [{ id: A, x: 0.1, y: -0.2, establishedSp: 2, names: [[2, 'Work and my manager', 'QANDEEL_NAME']] }],
    bindings: [],
    moments: Array.from({ length: count }, (_, i) => {
      const ordinal = i + 1;
      const state = ordinal === 1 ? 'ABSENT' as const : ordinal <= stalledAt ? 'OWN' as const : 'HELD' as const;
      return { ordinal, state, heldTc: state === 'HELD' ? stalledAt : undefined, role: ordinal % 2 === 1 ? 'USER' as const : 'ASSISTANT' as const, text: `message ${ordinal}` };
    }),
  };
}
/** The same long conversation had the analysis kept up: topics keep being established (A, B, C at a third each). */
export function healthyLongHistory(count: number): SyntheticHistory {
  const third = Math.floor(count / 3);
  return {
    name: 'long, analysis kept up',
    topics: [
      { id: A, x: -0.55, y: -0.35, establishedSp: 2, names: [[2, 'Work and my manager', 'QANDEEL_NAME']] },
      { id: B, x: 0.6, y: 0.25, establishedSp: third, names: [[third, 'عائلتي', 'GROUNDING_WORDING']] },
      { id: C, x: -0.1, y: 0.75, establishedSp: 2 * third, names: [[2 * third, 'السفر 2026', 'QANDEEL_NAME']] },
    ],
    bindings: [],
    moments: Array.from({ length: count }, (_, i) => ({ ordinal: i + 1, state: i === 0 ? 'ABSENT' as const : 'OWN' as const, role: i % 2 === 0 ? 'USER' as const : 'ASSISTANT' as const, text: `message ${i + 1}` })),
  };
}
export const TOPIC_IDS = { A, B, C };
