/**
 * LIVE-KNOWLEDGE-MOTION-01 (WP-1) — the knowledge binding, deterministically.
 *
 * Every case is two (or more) open-head disclosures of ONE Session built from the wire-legal T-04 fixture; the observer
 * must name exactly the change the contract's acceptance matrix names (A01–A08), and nothing for every exclusion
 * (B01–B13): a load, a restart, a duplicate, an older revision, historical navigation, a depth's first read, a rename,
 * an authorization loss and a broken presence. `knowledgeMotionOf` is then checked for its one-treatment-per-mark rule.
 */
import type { DisclosedThreadRelation, HistoricalDisclosure, HistoricalSemanticDepth } from '@qandeel/runtime';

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

describe('LIVE-KNOWLEDGE-MOTION-01 — the acceptance cases (A01–A08)', () => {
  it('A01: a topic established in this Session at a later Live Head is a new topic', () => {
    const [first, next] = observe([at({ lh: 4 })], [at({ lh: 5, threads: [T1, T2] })]);
    expect(first).toEqual([]);
    expect(next).toEqual([{ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'THREAD:t2', treatment: 'RESOLVE' }]);
  });

  it('A02: a new appearance in an existing topic is knowledge added; its host indicates it only above the THREAD rung', () => {
    const one: AppearanceFixture = { bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 };
    const two: AppearanceFixture = { bindingId: 'b2', threadId: 't1', readingId: 'r2', boundSp: 5 };
    const [, next] = observe([at({ lh: 4, depth: 'THREAD', appearances: [one] })], [at({ lh: 5, depth: 'THREAD', appearances: [one, two] })]);
    expect(next).toEqual([{ kind: 'KNOWLEDGE_ADDED', threadId: 't1', readingId: 'r2', bindingId: 'b2' }]);
    expect(knowledgeMotionOf(next)).toEqual([
      { id: 'READING:r2@b2', treatment: 'RESOLVE' },
      { id: 'THREAD:t1', treatment: 'REVISE', below: 1 },
    ]);
  });

  it('A03: a Reading whose version changed is a semantic correction, stated by each of its appearances', () => {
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

  it('A03: an appearance that stops being current is a revision of that knowledge', () => {
    const one = (current: boolean): AppearanceFixture => ({ bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2, current });
    const [, next] = observe([at({ lh: 4, depth: 'THREAD', appearances: [one(true)] })], [at({ lh: 5, depth: 'THREAD', appearances: [one(false)] })]);
    expect(next).toEqual([{ kind: 'KNOWLEDGE_REVISED', threadId: 't1', readingId: 'r1', bindingId: 'b1' }]);
  });

  it('A04: a relation committed by a semantic event (the World Semantic Clock, same Live Head) is established', () => {
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, next] = observe([at({ lh: 4, threads })], [at({ lh: 4, wv: 2, threads, relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] })]);
    expect(next).toEqual([{ kind: 'RELATION_ESTABLISHED', a: 't1', b: 't2', relation: 'RELATED' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'TIE:THREAD:t1|THREAD:t2', treatment: 'RESOLVE' }]);
  });

  it('A05: the same pair with another kind (or direction) is a revised relation', () => {
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, next] = observe(
      [at({ lh: 4, threads, relations: [{ a: 't1', b: 't2', kind: 'PART_OF' }] })],
      [at({ lh: 5, threads, relations: [{ a: 't1', b: 't2', kind: 'CONTAINS' }] })],
    );
    expect(next).toEqual([{ kind: 'RELATION_REVISED', a: 't1', b: 't2', from: 'PART_OF', to: 'CONTAINS' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'TIE:THREAD:t1|THREAD:t2', treatment: 'REVISE' }]);
  });

  it('A06: a relation gone while both topics remain is withdrawn; its two topics state it, the strand is not animated', () => {
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, next] = observe([at({ lh: 4, threads, relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] })], [at({ lh: 4, wv: 3, threads })]);
    expect(next).toEqual([{ kind: 'RELATION_WITHDRAWN', a: 't1', b: 't2' }]);
    expect(knowledgeMotionOf(next)).toEqual([{ id: 'THREAD:t1', treatment: 'REVISE' }, { id: 'THREAD:t2', treatment: 'REVISE' }]);
  });

  it('A07: a topic established in an EARLIER Session that becomes visible is not a formation, and names no mark', () => {
    const [, next] = observe([at({ lh: 4 })], [at({ lh: 5, threads: [T1, T2_EARLIER] })]);
    expect(next).toEqual([{ kind: 'TOPIC_NEWLY_VISIBLE', threadId: 't2' }]);
    expect(knowledgeMotionOf(next)).toEqual([]);
  });

  it('A08: a later revision that changed nothing read here (a presentation-only update) is no change', () => {
    const [, next] = observe([at({ lh: 4 })], [at({ lh: 5, wv: 4 })]);
    expect(next).toEqual([]);
  });
});

describe('LIVE-KNOWLEDGE-MOTION-01 — the exclusions (B01–B13): none of these is knowledge formation', () => {
  it('B01 load / B02 restart: the first sight of every family is learned, not announced', () => {
    const [first] = observe([at({ lh: 9, threads: [T1, T2], relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] }), at({ lh: 9, depth: 'THREAD', threads: [T1, T2], appearances: [{ bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 }] })]);
    expect(first).toEqual([]);
  });

  it('B03 duplicate delivery: the same revision again (a new object) is not a change', () => {
    const [, again] = observe([at({ lh: 4 })], [at({ lh: 4, threads: [T1, T2] })]);
    expect(again).toEqual([]);
  });

  it('B04 reconnect / out of order: an OLDER revision arriving after a newer one changes nothing and replays nothing', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4 })]);
    expect(observer.observe('session-1', [at({ lh: 6, threads: [T1, T2] })])).toEqual([{ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }]);
    expect(observer.observe('session-1', [at({ lh: 5 })])).toEqual([]);
    expect(observer.observe('session-1', [at({ lh: 6, threads: [T1, T2] })])).toEqual([]);
  });

  it('B05 historical navigation: a sealed or reader-chosen position is never read', () => {
    const [, back] = observe([at({ lh: 4 })], [at({ lh: 6, tc: 3, threads: [T1, T2] })]);
    expect(back).toEqual([]);
  });

  it('B06 depth change: a deeper rung read for the first time is learned, even at a later revision', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4 })]);
    expect(observer.observe('session-1', [at({ lh: 5, depth: 'THREAD', appearances: [{ bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 }] })])).toEqual([]);
  });

  it('B07 rename: a topic whose served name changed is not a change of knowledge', () => {
    const [, next] = observe([at({ lh: 4 })], [at({ lh: 5, threads: [{ ...T1, name: 'my work' }] })]);
    expect(next).toEqual([]);
  });

  it('B08 authorization loss: a topic or an appearance that disappears is no change (it is simply gone from the drawing)', () => {
    const threads = [T1, { ...T2, establishedSp: 2 }];
    const [, lost] = observe([at({ lh: 4, threads, relations: [{ a: 't1', b: 't2', kind: 'RELATED' }] })], [at({ lh: 5, threads: [T1] })]);
    expect(lost).toEqual([]);
    const one: AppearanceFixture = { bindingId: 'b1', threadId: 't1', readingId: 'r1', boundSp: 2 };
    const [, gone] = observe([at({ lh: 4, depth: 'THREAD', appearances: [one] })], [at({ lh: 5, depth: 'THREAD', appearances: [] })]);
    expect(gone).toEqual([]);
  });

  it('B09 another Session: everything known is forgotten, and its first read is a baseline', () => {
    const observer = createKnowledgeObserver();
    observer.observe('session-1', [at({ lh: 4 })]);
    expect(observer.observe('session-2', [at({ lh: 5, session: 'session-2', threads: [T1, T2] })])).toEqual([]);
    expect(observer.observe('session-2', [at({ lh: 5, session: 'session-1', threads: [T1, T2] })])).toEqual([]);
  });

  it('B10 a broken presence (background, failed delivery, left the Live Head): no backlog is ever played', () => {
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

  it('B11 several depths of one revision, in any order, announce each change once', () => {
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

  it('B12 an appearance that is new is not also revised by its Reading changing in the same revision', () => {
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

  it('B13 a withdrawal whose topic also left the read is not a withdrawal', () => {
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
