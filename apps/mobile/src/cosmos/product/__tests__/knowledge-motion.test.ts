/**
 * LIVE-KNOWLEDGE-MOTION-01 (WP-1) — the knowledge binding, deterministically.
 *
 * Every case is two (or more) open-head disclosures of ONE Session built from the wire-legal T-04 fixture; the observer
 * must name exactly the change its K-2 case names, and nothing for every K-3 exclusion (E-01–E-13: a load, a restart,
 * a duplicate, an older revision, historical navigation, a depth's first read, a rename, an authorization loss and a
 * broken presence). `knowledgeMotionOf` is then checked for its one-treatment-per-mark rule. These labels are this
 * file's own; the contract's acceptance matrix is mapped in the record (§5).
 */
import type { DisclosedThreadRelation, HistoricalDisclosure, HistoricalSemanticDepth } from '@andeel/runtime';

import { disclosureFixture, type AppearanceFixture, type ReadingFixture, type ThreadFixture } from '../../../map/__fixtures__/disclosure';
import { createKnowledgeObserver, knowledgeMotionOf } from '../knowledge-motion';

const T1: ThreadFixture = { id: 't1', x: '0', y: '0', establishedSp: 1, name: 'work' };
const T2: ThreadFixture = { id: 't2', x: '65536', y: '0', establishedSp: 5, name: 'sleep' };
const T2_EARLIER: ThreadFixture = { id: 't2', x: '65536', y: '0', establishedSp: null, name: 'sleep', origin: { sessionId: 'session-0', sp: 3 } };

interface At {
  readonly lh: number;
  readonly wv?: number;
  readonly depth?: HistoricalSemanticDepth;
  readonly tc?: number;
  readonly session?: string;
  readonly threads?: readonly ThreadFixture[];
  readonly appearances?: readonly AppearanceFixture[];
  readonly readings?: readonly ReadingFixture[];
  readonly relations?: readonly DisclosedThreadRelation[];
}

/** One open-head disclosure (unless `tc` says otherwise) at Live Head `lh` and World Semantic Clock `wv`. */
function at(spec: At): HistoricalDisclosure {
  const base = disclosureFixture({
    depth: spec.depth ?? 'WORLD', sessionId: spec.session ?? 'session-1', tc: spec.tc ?? spec.lh, liveHead: spec.lh,
    threads: spec.threads ?? [T1], appearances: spec.appearances ?? [], readings: spec.readings ?? [],
  });
  return { ...base, revision: { ...base.revision, worldVersion: spec.wv ?? 1 }, world: { ...base.world, relations: spec.relations ?? [] } };
}

const observe = (...held: HistoricalDisclosure[][]) => {
  const observer = createKnowledgeObserver();
  return held.map((list) => observer.observe('session-1', list));
};

describe('LIVE-KNOWLEDGE-MOTION-01 — the eight K-2 cases', () => {
  it('K-2 case 1: a topic established in this Session at a later Live Head is a new topic', () => {
    const [first, next] = observe([at({ lh: 4 })], [at({ lh: 5, threads: [T1, T2] })]);
    expect(first).toEqual([]);
    expect(next).toEqual([{ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'THREAD:t2', treatment: 'RESOLVE' }]);
  });

  it('K-2 case 2: a new appearance in an existing topic is knowledge added; its host indicates it only above the THREAD rung', () => {
    const one: AppearanceFixture = { bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 };
    const two: AppearanceFixture = { bindingId: 'b2', threadId: 't1', readingId: 'r2', boundSp: 5 };
    const [, next] = observe([at({ lh: 4, depth: 'THREAD', appearances: [one] })], [at({ lh: 5, depth: 'THREAD', appearances: [one, two] })]);
    expect(next).toEqual([{ kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' }]);
    expect(knowledgeMotionOf(next)).toEqual([
      { id: 'READING:r2@b2', treatment: 'RESOLVE' },
      { id: 'THREAD:t1', treatment: 'GROW', below: 1 },
    ]);
  });

  it('K-2 case 3: a Reading whose version changed is a semantic correction, stated by each of its appearances', () => {
    const appearances: AppearanceFixture[] = [
      { bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 },
      { bindingId: 'b2', threadId: 't2', readingId: 'r1', boundSp: 3 },
    ];
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, next] = observe(
      [at({ lh: 4, depth: 'ANALYTICAL_OBJECT', threads, appearances, readings: [{ id: 'r1', versionAtTc: 1 }] })],
      [at({ lh: 5, depth: 'ANALYTICAL_OBJECT', threads, appearances, readings: [{ id: 'r1', versionAtTc: 2 }] })],
    );
    expect(next).toEqual([
      { kind: 'KNOWLEDGE_REVISED', threadId: 't1', readingId: 'r1', bindingId: 'b1' },
      { kind: 'KNOWLEDGE_REVISED', threadId: 't2', readingId: 'r1', bindingId: 'b2' },
    ]);
    expect(knowledgeMotionOf(next).map((item) => item.treatment)).toEqual(['REVISE', 'REVISE', 'REVISE', 'REVISE']);
  });

  it('K-2 case 3: an appearance that stops being current is a revision of that knowledge', () => {
    const one = (current: boolean): AppearanceFixture => ({ bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2, current });
    const [, next] = observe([at({ lh: 4, depth: 'THREAD', appearances: [one(true)] })], [at({ lh: 5, depth: 'THREAD', appearances: [one(false)] })]);
    expect(next).toEqual([{ kind: 'KNOWLEDGE_REVISED', threadId: 't1', readingId: 'r1', bindingId: 'b1' }]);
  });

  it('K-2 case 4: a relation committed by a semantic event (the World Semantic Clock, same Live Head) is established', () => {
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, next] = observe([at({ lh: 4, threads })], [at({ lh: 4, wv: 2, threads, relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] })]);
    expect(next).toEqual([{ kind: 'RELATION_ESTABLISHED', a: 't1', b: 't2', relation: 'RELATED' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'TIE:THREAD:t1|THREAD:t2', treatment: 'RESOLVE' }]);
  });

  it('K-2 case 5: the same pair with another kind (or direction) is a revised relation', () => {
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, next] = observe(
      [at({ lh: 4, threads, relations: [{ a: 't1', b: 't2', kind: 'PART_OF' }] })],
      [at({ lh: 5, threads, relations: [{ a: 't1', b: 't2', kind: 'CONTAINS' }] })],
    );
    expect(next).toEqual([{ kind: 'RELATION_REVISED', a: 't1', b: 't2', from: 'PART_OF', to: 'CONTAINS' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'TIE:THREAD:t1|THREAD:t2', treatment: 'REVISE' }]);
  });

  it('K-2 case 6: a relation gone while both topics remain is withdrawn; its two topics state it, the strand is not animated', () => {
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, next] = observe([at({ lh: 4, threads, relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] })], [at({ lh: 4, wv: 3, threads })]);
    expect(next).toEqual([{ kind: 'RELATION_WITHDRAWN', a: 't1', b: 't2' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'THREAD:t1', treatment: 'REVISE' }, { id: 'THREAD:t2', treatment: 'REVISE' }]);
  });

  it('K-2 case 7: a topic established in an EARLIER Session that becomes visible is not a formation, and names no mark', () => {
    const [, next] = observe([at({ lh: 4 })], [at({ lh: 5, threads: [T1, T2_EARLIER] })]);
    expect(next).toEqual([{ kind: 'TOPIC_NEWLY_VISIBLE', threadId: 't2' }]);
    expect(knowledgeMotionOf(next)).toEqual([]);
  });

  it('K-2 case 8: a later revision that changed nothing read here (a presentation-only update) is no change', () => {
    const [, next] = observe([at({ lh: 4 })], [at({ lh: 5, wv: 4 })]);
    expect(next).toEqual([]);
  });
});

describe('LIVE-KNOWLEDGE-MOTION-01 — the K-3 exclusions (E-01–E-13): none of these is knowledge formation', () => {
  it('E-01 load / restart: the first sight of every family is learned, not announced', () => {
    const [first] = observe([at({ lh: 9, threads: [T1, T2], relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] }), at({ lh: 9, depth: 'THREAD', threads: [T1, T2], appearances: [{ bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 }] })]);
    expect(first).toEqual([]);
  });

  it('E-03 duplicate delivery: the same revision again (a new object) is not a change', () => {
    const [, again] = observe([at({ lh: 4 })], [at({ lh: 4, threads: [T1, T2] })]);
    expect(again).toEqual([]);
  });

  it('E-04 reconnect / out of order: an OLDER revision arriving after a newer one changes nothing and replays nothing', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4 })]);
    expect(observer.observe('session-1', [at({ lh: 6, threads: [T1, T2] })])).toEqual([{ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }]);
    expect(observer.observe('session-1', [at({ lh: 5 })])).toEqual([]);
    expect(observer.observe('session-1', [at({ lh: 6, threads: [T1, T2] })])).toEqual([]);
  });

  it('E-05 historical navigation: a sealed or reader-chosen position is never read', () => {
    const [, back] = observe([at({ lh: 4 })], [at({ lh: 6, tc: 3, threads: [T1, T2] })]);
    expect(back).toEqual([]);
  });

  it('E-06 depth change: a deeper rung read for the first time is learned, even at a later revision', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4 })]);
    expect(observer.observe('session-1', [at({ lh: 5, depth: 'THREAD', appearances: [{ bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 }] })])).toEqual([]);
  });

  it('E-07 rename: a topic whose served name changed is not a change of knowledge', () => {
    const [, next] = observe([at({ lh: 4 })], [at({ lh: 5, threads: [{ ...T1, name: 'my work' }] })]);
    expect(next).toEqual([]);
  });

  it('E-08 authorization loss: a topic or an appearance that disappears is no change (it is simply gone from the drawing)', () => {
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, lost] = observe([at({ lh: 4, threads, relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] })], [at({ lh: 5, threads: [T1] })]);
    expect(lost).toEqual([]);
    const one: AppearanceFixture = { bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 };
    const [, gone] = observe([at({ lh: 4, depth: 'THREAD', appearances: [one] })], [at({ lh: 5, depth: 'THREAD', appearances: [] })]);
    expect(gone).toEqual([]);
  });

  it('E-09 another Session: everything known is forgotten, and its first read is a baseline', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4 })]);
    expect(observer.observe('session-2', [at({ lh: 5, session: 'session-2', threads: [T1, T2] })])).toEqual([]);
    expect(observer.observe('session-2', [at({ lh: 5, session: 'session-1', threads: [T1, T2] })])).toEqual([]);
  });

  it('E-10 a broken presence (background, failed delivery, left the Live Head): no backlog is ever played', () => {
    const observer = createKnowledgeObserver();
    const before = at({ lh: 4 });
    observer.observe('session-1', [before]);
    observer.interrupt([before]);
    // What was held before the break can never become the baseline, even if it is all that is held.
    expect(observer.observe('session-1', [before])).toEqual([]);
    // The first read after it is learned: what happened meanwhile is not announced.
    expect(observer.observe('session-1', [before, at({ lh: 7, threads: [T1, T2] })])).toEqual([]);
    // From there on, presence is unbroken again.
    expect(observer.observe('session-1', [at({ lh: 8, threads: [T1, T2, { id: 't3', x: '0', y: '65536', establishedSp: 8 }] })]))
      .toEqual([{ kind: 'TOPIC_ESTABLISHED', threadId: 't3' }]);
  });

  it('E-11 several depths of one revision, in any order, announce each change once', () => {
    const one: AppearanceFixture = { bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 };
    const two: AppearanceFixture = { bindingId: 'b2', threadId: 't2', readingId: 'r2', boundSp: 5 };
    const threads2 = [T1, T2];
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4 }), at({ lh: 4, depth: 'THREAD', appearances: [one] })]);
    const next = [at({ lh: 5, depth: 'THREAD', threads: threads2, appearances: [one, two] }), at({ lh: 5, threads: threads2 })];
    expect(observer.observe('session-1', next)).toEqual([
      { kind: 'TOPIC_ESTABLISHED', threadId: 't2' },
      { kind: 'KNOWLEDGE_ADDED', threadId: 't2', readingId: 'r2', bindingId: 'b2' },
    ]);
    expect(observer.observe('session-1', [...next].reverse())).toEqual([]);
  });

  it('E-12 an appearance that is new is not also revised by its Reading changing in the same revision', () => {
    const one: AppearanceFixture = { bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 };
    const two: AppearanceFixture = { bindingId: 'b2', threadId: 't1', readingId: 'r1', boundSp: 5 };
    const [, next] = observe(
      [at({ lh: 4, depth: 'ANALYTICAL_OBJECT', appearances: [one], readings: [{ id: 'r1', versionAtTc: 1 }] })],
      [at({ lh: 5, depth: 'ANALYTICAL_OBJECT', appearances: [one, two], readings: [{ id: 'r1', versionAtTc: 2 }] })],
    );
    // The Reading's revision is stated by the appearance known before (b1); b2 is simply new.
    expect(next).toEqual([
      { kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r1', bindingId: 'b2' },
      { kind: 'KNOWLEDGE_REVISED', threadId: 't1', readingId: 'r1', bindingId: 'b1' },
    ]);
  });

  it('E-13 a withdrawal whose topic also left the read is not a withdrawal', () => {
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, next] = observe([at({ lh: 4, threads, relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] })], [at({ lh: 4, wv: 2, threads: [T1] })]);
    expect(next).toEqual([]);
  });
});

describe('LIVE-KNOWLEDGE-MOTION-01 — one treatment per mark', () => {
  it('a forming topic that also gained knowledge forms; it is not also given the host indication', () => {
    expect(knowledgeMotionOf([
      { kind: 'TOPIC_ESTABLISHED', threadId: 't2' },
      { kind: 'KNOWLEDGE_ADDED', threadId: 't2', readingId: 'r2', bindingId: 'b2' },
    ])).toEqual([{ id: 'THREAD:t2', treatment: 'RESOLVE' }, { id: 'READING:r2@b2', treatment: 'RESOLVE' }]);
  });

  it('a topic revised everywhere (a withdrawal) is not narrowed to a host indication by growth in the same set', () => {
    expect(knowledgeMotionOf([
      { kind: 'RELATION_WITHDRAWN', a: 't1', b: 't2' },
      { kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' },
    ])).toEqual([{ id: 'THREAD:t1', treatment: 'REVISE' }, { id: 'THREAD:t2', treatment: 'REVISE' }, { id: 'READING:r2@b2', treatment: 'RESOLVE' }]);
    // In either order: the full revision wins over the host-only indication.
    expect(knowledgeMotionOf([
      { kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' },
      { kind: 'RELATION_WITHDRAWN', a: 't1', b: 't2' },
    ])).toEqual([{ id: 'READING:r2@b2', treatment: 'RESOLVE' }, { id: 'THREAD:t1', treatment: 'REVISE' }, { id: 'THREAD:t2', treatment: 'REVISE' }]);
  });
});

/**
 * K-1.2 — the Product Owner's focused proofs (2026-12-03): the narrowed premise (a difference between two open-head
 * disclosures under unbroken FOLLOW_LIVE is committed knowledge) must never yield a false formation cue or disclose
 * anything the read did not. Each case names the hazard it proves against.
 */
describe('LIVE-KNOWLEDGE-MOTION-01 — K-1.2: no false formation, nothing undisclosed', () => {
  const one: AppearanceFixture = { bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 };
  const two: AppearanceFixture = { bindingId: 'b2', threadId: 't1', readingId: 'r2', boundSp: 5 };
  const T2_HERE: ThreadFixture = { ...T2, establishedSp: 2 };
  const R1 = (v: number): ReadingFixture => ({ id: 'r1', versionAtTc: v });
  const kinds = (changes: readonly object[]) => changes.map((c) => JSON.stringify(c)).sort();

  it('the WORLD (topics + relations), THREAD and ANALYTICAL reads of one revision landing at different times, in either order, announce the same changes once', () => {
    const base = [
      at({ lh: 4, threads: [T1, T2_HERE] }),
      at({ lh: 4, depth: 'THREAD', threads: [T1, T2_HERE], appearances: [one] }),
      at({ lh: 4, depth: 'ANALYTICAL_OBJECT', threads: [T1, T2_HERE], appearances: [one], readings: [R1(1)] }),
    ];
    const world5 = at({ lh: 5, threads: [T1, T2_HERE], relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] });
    const rel = [{ a: 't1', b: 't2', kind: 'RELATED' as const }];
    // Every depth of one revision carries the WORLD rung and its relations (the API reads them for each depth).
    const thread5 = at({ lh: 5, depth: 'THREAD', threads: [T1, T2_HERE], appearances: [one, two], relations: rel });
    const analytical5 = at({ lh: 5, depth: 'ANALYTICAL_OBJECT', threads: [T1, T2_HERE], appearances: [one, two], readings: [R1(2), { id: 'r2', versionAtTc: 1 }], relations: rel });
    const run = (order: HistoricalDisclosure[]) => {
      const observer = createKnowledgeObserver();
      expect(observer.observe('session-1', base)).toEqual([]);
      // Each read lands alone, the other depths still held at the older revision (the cache drops them; keeping them is
      // the harder case): each family answers only from its own last observation.
      const out = order.flatMap((d) => observer.observe('session-1', [d, ...base]));
      // A second delivery of everything, in reverse, is silent.
      expect(observer.observe('session-1', [...order].reverse())).toEqual([]);
      return out;
    };
    const forward = run([world5, thread5, analytical5]);
    const backward = run([analytical5, thread5, world5]);
    expect(kinds(forward)).toEqual(kinds(backward));
    expect(kinds(forward)).toEqual(kinds([
      { kind: 'RELATION_ESTABLISHED', a: 't1', b: 't2', relation: 'RELATED' },
      { kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' },
      { kind: 'KNOWLEDGE_REVISED', threadId: 't1', readingId: 'r1', bindingId: 'b1' },
    ]));
  });

  it('delayed and out-of-order delivery: a late read of an intermediate revision is not read again after a newer one stated it', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4, depth: 'THREAD', appearances: [one] })]);
    const three: AppearanceFixture = { bindingId: 'b3', threadId: 't1', readingId: 'r3', boundSp: 6 };
    // Revision 6 arrives first; revision 5 (already contained in 6) arrives late: it is older, so it is not read.
    expect(observer.observe('session-1', [at({ lh: 6, depth: 'THREAD', appearances: [one, two, three] })]).map((c) => c.kind)).toEqual(['KNOWLEDGE_ADDED', 'KNOWLEDGE_ADDED']);
    expect(observer.observe('session-1', [at({ lh: 5, depth: 'THREAD', appearances: [one, two] })])).toEqual([]);
    expect(observer.observe('session-1', [at({ lh: 6, depth: 'THREAD', appearances: [one, two, three] })])).toEqual([]);
  });

  it('existing knowledge first appearing at a later revision (a topic of an earlier Session newly disclosed) is no formation, and neither are the relations it brings', () => {
    const [, next] = observe(
      [at({ lh: 4, threads: [T1] })],
      [at({ lh: 5, threads: [T1, T2_EARLIER], relations: [{ a: 't1', b: 't2', kind: 'PART_OF' }] })],
    );
    expect(next).toEqual([{ kind: 'TOPIC_NEWLY_VISIBLE', threadId: 't2' }]);
    expect(knowledgeMotionOf(next)).toEqual([]);
  });

  it('…while a relation of a topic established NOW to a topic newly disclosed is formed now (it is written at that establishment)', () => {
    const T3_NOW: ThreadFixture = { id: 't3', x: '0', y: '65536', establishedSp: 5 };
    const [, next] = observe(
      [at({ lh: 4, threads: [T1] })],
      [at({ lh: 5, threads: [T1, T2_EARLIER, T3_NOW], relations: [{ a: 't2', b: 't3', kind: 'RELATED' }] })],
    );
    expect(kinds(next)).toEqual(kinds([
      { kind: 'TOPIC_NEWLY_VISIBLE', threadId: 't2' },
      { kind: 'TOPIC_ESTABLISHED', threadId: 't3' },
      { kind: 'RELATION_ESTABLISHED', a: 't2', b: 't3', relation: 'RELATED' },
    ]));
  });

  it('same-Session knowledge established BEFORE a break and disclosed after it is the baseline, never a formation', () => {
    const observer = createKnowledgeObserver();
    const before = at({ lh: 4, threads: [T1] });
    observer.observe('session-1', [before]);
    observer.interrupt([before]);
    // t2 was established at SP 5 while the presence was broken; the first read after it holds it: learned, not announced.
    expect(observer.observe('session-1', [at({ lh: 6, threads: [T1, { ...T2, establishedSp: 5 }] })])).toEqual([]);
  });

  it('a revision that advanced with no change read here (a filler turn, a semantic event elsewhere) is no change, at every depth', () => {
    const observer = createKnowledgeObserver();
    const held = (lh: number, wv: number) => [
      at({ lh, wv, threads: [T1, T2_HERE], relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] }),
      at({ lh, wv, depth: 'THREAD', threads: [T1, T2_HERE], appearances: [one] }),
      at({ lh, wv, depth: 'ANALYTICAL_OBJECT', threads: [T1, T2_HERE], appearances: [one], readings: [R1(1)] }),
    ];
    observer.observe('session-1', held(4, 1));
    for (const [lh, wv] of [[5, 1], [5, 2], [6, 2], [9, 7]] as const) expect(observer.observe('session-1', held(lh, wv))).toEqual([]);
  });

  it('several genuine commitments between two observations are each announced, once, in one set (they begin on one frame)', () => {
    const T3_NOW: ThreadFixture = { id: 't3', x: '0', y: '65536', establishedSp: 7 };
    const three: AppearanceFixture = { bindingId: 'b3', threadId: 't3', readingId: 'r3', boundSp: 7 };
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4, threads: [T1, T2_HERE] }), at({ lh: 4, depth: 'THREAD', threads: [T1, T2_HERE], appearances: [one] })]);
    const next = observer.observe('session-1', [
      at({ lh: 8, wv: 3, threads: [T1, T2_HERE, T3_NOW], relations: [{ a: 't2', b: 't3', kind: 'CONTAINS' }] }),
      at({ lh: 8, wv: 3, depth: 'THREAD', threads: [T1, T2_HERE, T3_NOW], appearances: [one, two, three] }),
    ]);
    expect(kinds(next)).toEqual(kinds([
      { kind: 'TOPIC_ESTABLISHED', threadId: 't3' },
      { kind: 'RELATION_ESTABLISHED', a: 't2', b: 't3', relation: 'CONTAINS' },
      { kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' },
      { kind: 'KNOWLEDGE_ADDED', threadId: 't3', readingId: 'r3', bindingId: 'b3' },
    ]));
    // One treatment per mark: t3 forms (it is not also host-indicated); t1 is host-indicated above the THREAD rung.
    const items = knowledgeMotionOf(next);
    expect(kinds(items)).toEqual(kinds([
      { id: 'THREAD:t3', treatment: 'RESOLVE' }, { id: 'TIE:THREAD:t2|THREAD:t3', treatment: 'RESOLVE' },
      { id: 'READING:r2@b2', treatment: 'RESOLVE' }, { id: 'THREAD:t1', treatment: 'GROW', below: 1 }, { id: 'READING:r3@b3', treatment: 'RESOLVE' },
    ]));
  });

  it('a reconnection: the catch-up is learned, and the genuine commits after it are announced normally', () => {
    const observer = createKnowledgeObserver();
    const before = at({ lh: 4 });
    observer.observe('session-1', [before]);
    observer.interrupt([before]);
    // The catch-up after the failed delivery: four positions and a new topic happened meanwhile; none is played.
    expect(observer.observe('session-1', [at({ lh: 8, threads: [T1, { ...T2, establishedSp: 6 }] })])).toEqual([]);
    expect(observer.observe('session-1', [at({ lh: 9, threads: [T1, { ...T2, establishedSp: 6 }, { id: 't3', x: '0', y: '65536', establishedSp: 9 }] })]))
      .toEqual([{ kind: 'TOPIC_ESTABLISHED', threadId: 't3' }]);
  });

  it('authorization lost during a transition: what disappears is no change, and a relation of a topic that left is never a withdrawal', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4, threads: [T1] }), at({ lh: 4, depth: 'THREAD', appearances: [one] })]);
    // t2 forms (its motion is now playing)…
    expect(observer.observe('session-1', [at({ lh: 5, threads: [T1, T2_HERE], relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] })]))
      .toEqual([{ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }, { kind: 'RELATION_ESTABLISHED', a: 't1', b: 't2', relation: 'RELATED' }]);
    // …and the next revision no longer discloses it, its relation or the appearance: nothing is announced for any.
    expect(observer.observe('session-1', [at({ lh: 6, threads: [T1] }), at({ lh: 6, depth: 'THREAD', appearances: [] })])).toEqual([]);
  });
});

/**
 * D-MOTION-01 (the Product Owner, 2026-12-03): growth and correction are distinct treatments. A topic that gained
 * knowledge it holds deeper GROWS (a brief brightening of its own light); a topic whose knowledge was corrected keeps
 * the REVISE pass. Nothing here counts or weighs what was added.
 */
describe('LIVE-KNOWLEDGE-MOTION-01 — D-MOTION-01: growth is not correction', () => {
  it('knowledge added grows its host; knowledge corrected revises it; neither carries how much changed', () => {
    expect(knowledgeMotionOf([{ kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' }]))
      .toEqual([{ id: 'READING:r2@b2', treatment: 'RESOLVE' }, { id: 'THREAD:t1', treatment: 'GROW', below: 1 }]);
    expect(knowledgeMotionOf([{ kind: 'KNOWLEDGE_REVISED', threadId: 't1', readingId: 'r1', bindingId: 'b1' }]))
      .toEqual([{ id: 'READING:r1@b1', treatment: 'REVISE' }, { id: 'THREAD:t1', treatment: 'REVISE', below: 1 }]);
    // Three Readings added to one topic: still ONE growth of the same kind as for one.
    expect(knowledgeMotionOf([
      { kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' },
      { kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r3', bindingId: 'b3' },
      { kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r4', bindingId: 'b4' },
    ]).filter((item) => item.id === 'THREAD:t1')).toEqual([{ id: 'THREAD:t1', treatment: 'GROW', below: 1 }]);
  });

  it('a host that both gained and had corrected knowledge in one delivery states the correction, in either order', () => {
    const added = { kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' } as const;
    const revised = { kind: 'KNOWLEDGE_REVISED', threadId: 't1', readingId: 'r1', bindingId: 'b1' } as const;
    for (const changes of [[added, revised], [revised, added]]) {
      expect(knowledgeMotionOf(changes).find((item) => item.id === 'THREAD:t1')).toEqual({ id: 'THREAD:t1', treatment: 'REVISE', below: 1 });
    }
  });
});

/**
 * K-1.2 relations — the PRODUCTION read and revision semantics (inspected 2026-12-03, not assumed). The 0210 writer
 * (`server_record_thread_semantic_knowledge_v1`) records a relation AFTER the canonical commit, at the committed position
 * of its unit, and advances neither the Live Head nor the World Semantic Clock; the 0211 read
 * (`get_my_thread_relations_v1`) is a second read beside the projection's, at the same position. So the SAME revision
 * can be read with and without a relation. The fixtures below keep `lh` / `wv` unchanged for such a write, exactly as the
 * database does; a genuine relation at a LATER revision is the relation the next commit's read carries first.
 */
describe('LIVE-KNOWLEDGE-MOTION-01 — K-1.2 relations: the 0211 read carries no revision of its own', () => {
  const T2_HERE: ThreadFixture = { ...T2, establishedSp: 2 };
  const both = [T1, T2_HERE];
  const RELATED: DisclosedThreadRelation = { a: 't1', b: 't2', kind: 'RELATED' };
  const PART_OF: DisclosedThreadRelation = { a: 't1', b: 't2', kind: 'PART_OF' };

  it('a delayed relation read: recorded after a read of revision R, it reaches a later read of R (another depth) and is learned there, never formed at the next revision', () => {
    const observer = createKnowledgeObserver();
    expect(observer.observe('session-1', [at({ lh: 4, wv: 2, threads: both })])).toEqual([]);
    // The THREAD rung's read of the same revision lands after the writer recorded the relation: the stage draws it.
    expect(observer.observe('session-1', [at({ lh: 4, wv: 2, threads: both }), at({ lh: 4, wv: 2, depth: 'THREAD', threads: both, relations: [RELATED] })])).toEqual([]);
    // The next commit's read still carries it: it was not established at that revision, and nothing forms.
    expect(observer.observe('session-1', [at({ lh: 5, wv: 2, threads: both, relations: [RELATED] })])).toEqual([]);
  });

  it('out-of-order relation reads of one revision, in either order: no formation and no withdrawal, then or at the next revision', () => {
    const orders: readonly (readonly DisclosedThreadRelation[])[][] = [[[RELATED], []], [[], [RELATED]]];
    for (const [first, second] of orders) {
      const observer = createKnowledgeObserver();
      expect(observer.observe('session-1', [at({ lh: 4, wv: 2, threads: both, relations: first })])).toEqual([]);
      expect(observer.observe('session-1', [at({ lh: 4, wv: 2, depth: 'THREAD', threads: both, relations: second })])).toEqual([]);
      expect(observer.observe('session-1', [at({ lh: 5, wv: 2, threads: both, relations: [RELATED] })])).toEqual([]);
    }
  });

  it('existing endpoints with a relation the read returns from history (known when observation began): it never forms, at any later revision', () => {
    const observer = createKnowledgeObserver();
    expect(observer.observe('session-1', [at({ lh: 4, wv: 2, threads: both, relations: [RELATED] })])).toEqual([]);
    expect(observer.observe('session-1', [at({ lh: 5, wv: 3, threads: both, relations: [RELATED] })])).toEqual([]);
    expect(observer.observe('session-1', [at({ lh: 9, wv: 7, threads: both, relations: [RELATED] })])).toEqual([]);
  });

  it('a genuine new relationship first carried by a later revision forms once; its correction and its withdrawal at later revisions are each announced once', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4, wv: 2, threads: both })]);
    expect(observer.observe('session-1', [at({ lh: 5, wv: 2, threads: both, relations: [RELATED] })]))
      .toEqual([{ kind: 'RELATION_ESTABLISHED', a: 't1', b: 't2', relation: 'RELATED' }]);
    expect(observer.observe('session-1', [at({ lh: 5, wv: 2, threads: both, relations: [RELATED] })])).toEqual([]);
    expect(observer.observe('session-1', [at({ lh: 6, wv: 2, threads: both, relations: [PART_OF] })]))
      .toEqual([{ kind: 'RELATION_REVISED', a: 't1', b: 't2', from: 'RELATED', to: 'PART_OF' }]);
    expect(observer.observe('session-1', [at({ lh: 7, wv: 2, threads: both, relations: [] })])).toEqual([{ kind: 'RELATION_WITHDRAWN', a: 't1', b: 't2' }]);
  });

  it('a correction carried only by a later read of the same revision is learned there: the strand is not revised again at the next revision', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4, wv: 2, threads: both, relations: [RELATED] })]);
    expect(observer.observe('session-1', [at({ lh: 4, wv: 2, depth: 'THREAD', threads: both, relations: [PART_OF] })])).toEqual([]);
    expect(observer.observe('session-1', [at({ lh: 5, wv: 2, threads: both, relations: [PART_OF] })])).toEqual([]);
  });

  it('a withdrawal carried only by a later read of the same revision is stated by the next revision that still lacks it: both topics revise, no strand forms or is revised', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4, wv: 2, threads: both, relations: [RELATED] })]);
    // Two reads of one revision cannot be ordered: a pair missing from one of them is not taken as a withdrawal…
    expect(observer.observe('session-1', [at({ lh: 4, wv: 2, depth: 'THREAD', threads: both, relations: [] })])).toEqual([]);
    // …the next revision that still lacks it states it (the strand is already gone from the drawing).
    const next = observer.observe('session-1', [at({ lh: 5, wv: 2, threads: both, relations: [] })]);
    expect(next).toEqual([{ kind: 'RELATION_WITHDRAWN', a: 't1', b: 't2' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'THREAD:t1', treatment: 'REVISE' }, { id: 'THREAD:t2', treatment: 'REVISE' }]);
  });

  it('a semantic revision that advances without any relationship change moves no strand', () => {
    const one: AppearanceFixture = { bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 };
    const two: AppearanceFixture = { bindingId: 'b2', threadId: 't1', readingId: 'r2', boundSp: 4 };
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4, wv: 2, threads: both, relations: [RELATED] }), at({ lh: 4, wv: 2, depth: 'THREAD', threads: both, relations: [RELATED], appearances: [one] })]);
    const next = observer.observe('session-1', [at({ lh: 4, wv: 3, threads: both, relations: [RELATED] }), at({ lh: 4, wv: 3, depth: 'THREAD', threads: both, relations: [RELATED], appearances: [one, two] })]);
    expect(next).toEqual([{ kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' }]);
    expect(knowledgeMotionOf(next).some((item) => item.id.startsWith('TIE:'))).toBe(false);
  });
});

describe('R3 WP2 (AM-04) — a conclusion\'s evidence', () => {
  const APPEARS: AppearanceFixture[] = [{ bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 }];
  const withEvidence = (lh: number, ids: readonly string[], versionAtTc = 1): HistoricalDisclosure => {
    const base = at({ lh, depth: 'SOURCE_PROVENANCE', appearances: APPEARS, readings: [{ id: 'r1', versionAtTc }] });
    const evidenceParticipations = ids.map((id) => ({ readingId: 'r1', materialId: `m-${id}`, evidenceId: id, role: 'SUPPORTING' as const }));
    return { ...base, sourceProvenance: { status: 'DISCLOSED', value: { evidenceParticipations } } };
  };

  it('new evidence for a standing conclusion is its own change: the Reading and its topic grow, and nothing is restated', () => {
    const [first, next] = observe([withEvidence(4, ['e1'])], [withEvidence(5, ['e1', 'e2'])]);
    expect(first).toEqual([]);
    expect(next).toEqual([{ kind: 'EVIDENCE_CHANGED', threadId: 't1', readingId: 'r1', bindingId: 'b1' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'READING:r1@b1', treatment: 'GROW', below: 4 }, { id: 'THREAD:t1', treatment: 'GROW', below: 1 }]);
  });
  it('evidence that left (forgotten or deleted) is never announced; a revised conclusion states the revision alone', () => {
    expect(observe([withEvidence(4, ['e1', 'e2'])], [withEvidence(5, ['e1'])])[1]).toEqual([]);
    expect(observe([withEvidence(4, ['e1'])], [withEvidence(5, ['e1', 'e2'], 2)])[1].map((change) => change.kind)).toEqual(['KNOWLEDGE_REVISED']);
  });
});
