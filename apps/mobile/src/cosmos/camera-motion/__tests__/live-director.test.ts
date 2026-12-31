// COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7, Work Package B) — the live director: which guided move the
// knowledge ANDEEL has just committed deserves, and whether the person lets it play. Pure: the clock is injected, the
// stage is the real compiled stage, the items are written exactly as `knowledgeMotionOf` writes them.

import type { NasijCamera, NasijView } from '../../core/camera';
import { compileStage, rungScale, type Entity, type Stage } from '../../core/stage';
import { knowledgeMotionOf, type KnowledgeChange, type KnowledgeMotionItem } from '../../product/knowledge-motion';
import { FOLLOW_HOLD_MS, KNOWLEDGE_DEPTH, shotsForCue } from '../choreography';
import {
  LIVE_CALM_GAP_MS, createLiveCameraDirector, cueOfDelivery, liveSituation, tiePairOf, type LiveDirectorContext,
} from '../live-director';

const W = 390; const H = 844;
const VIEW: NasijView = { width: W, height: H, focusX: W / 2, focusY: H / 2 };
const BAND = { top: 120, bottom: 700 };
const WORLD_CAMERA: NasijCamera = { cx: 0, cy: 0, scale: 1 };

const topic = (id: string, x: number, y: number): Entity => ({ id: `THREAD:${id}`, kind: 'THREAD', x, y, dye: 2, label: id, fromRung: 0 });
const reading = (id: string, host: string, x: number, y: number): Entity => ({ id: `READING:${id}@b-${id}`, kind: 'READING', x, y, dye: 2, label: null, hostId: `THREAD:${host}`, ordinal: 0, solid: true, fromRung: 1 });
/** t1 at the centre, t2 near it (both comfortably in view at WORLD), t3 far to the right (off the glass at WORLD), t4 below. */
const stageOf = (ids: readonly string[] = ['t1', 't2', 't3', 't4']): Stage => {
  const at: Record<string, [number, number]> = { t1: [0, 0], t2: [60, 40], t3: [900, 0], t4: [-40, 70] };
  return compileStage({
    world: 'PERSONAL', rungs: 5, focusId: null, rtl: false,
    entities: [...ids.map((id) => topic(id, at[id][0], at[id][1])), reading('r2', 't2', 60, 40), reading('r3', 't3', 900, 0)],
  });
};

/** Items exactly as the owner numbers them: `knowledgeMotionOf` of the changes, then a process-wide sequence. */
let seq = 100;
const items = (...changes: KnowledgeChange[]): KnowledgeMotionItem[] => knowledgeMotionOf(changes).map((item) => ({ ...item, seq: (seq += 1) }));

const context = (over: Partial<LiveDirectorContext> = {}): LiveDirectorContext => ({
  stage: stageOf(), rung: 0, camera: WORLD_CAMERA, view: VIEW, band: BAND, reading: false, reducedMotion: false, ...over,
});

let clock = 0;
const director = () => createLiveCameraDirector({ now: () => clock });
beforeEach(() => { clock = 10_000; });

describe('the cue of one delivery — read from the ids knowledgeMotionOf writes', () => {
  it('parses a relation strand id into its two topics, and nothing else', () => {
    expect(tiePairOf('TIE:THREAD:a|THREAD:b')).toEqual({ a: 'THREAD:a', b: 'THREAD:b' });
    expect(tiePairOf('THREAD:a')).toBeNull();
    expect(tiePairOf('TIE:THREAD:|THREAD:b')).toBeNull();
  });

  it('maps every change family to its cue; one delivery yields ONE cue, the most significant', () => {
    const stage = stageOf();
    expect(cueOfDelivery(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }), stage)).toEqual({ kind: 'TOPIC_ESTABLISHED', topic: 'THREAD:t2', topicCount: 4 });
    expect(cueOfDelivery(items({ kind: 'KNOWLEDGE_ADDED', threadId: 't3', readingId: 'r3', bindingId: 'b-r3' }), stage))
      .toEqual({ kind: 'KNOWLEDGE_ADDED', topic: 'THREAD:t3', mark: 'READING:r3@b-r3' });
    expect(cueOfDelivery(items({ kind: 'KNOWLEDGE_REVISED', threadId: 't3', readingId: 'r3', bindingId: 'b-r3' }), stage)).toEqual({ kind: 'KNOWLEDGE_REVISED', topic: 'THREAD:t3', mark: 'READING:r3@b-r3' });
    expect(cueOfDelivery(items({ kind: 'RELATION_ESTABLISHED', a: 't1', b: 't2', relation: 'RELATED' as never }), stage))
      .toEqual({ kind: 'RELATION_CHANGED', pairs: [{ a: 'THREAD:t1', b: 'THREAD:t2', established: true }] });
    expect(cueOfDelivery(items({ kind: 'RELATION_REVISED', a: 't1', b: 't2', from: 'A' as never, to: 'B' as never }), stage))
      .toEqual({ kind: 'RELATION_CHANGED', pairs: [{ a: 'THREAD:t1', b: 'THREAD:t2', established: false }] });
    // A withdrawal revises both topics everywhere (no `below`): exactly two of them name the pair.
    expect(cueOfDelivery(items({ kind: 'RELATION_WITHDRAWN', a: 't1', b: 't2' }), stage))
      .toEqual({ kind: 'RELATION_CHANGED', pairs: [{ a: 'THREAD:t1', b: 'THREAD:t2', established: false }] });
    // Knowledge that only became visible (case 7) names no mark: no cue.
    expect(cueOfDelivery(items({ kind: 'TOPIC_NEWLY_VISIBLE', threadId: 't4' }), stage)).toBeNull();
    // Significance: relation established > topic established > revision > knowledge added > other relation change.
    const all: KnowledgeChange[] = [
      { kind: 'KNOWLEDGE_ADDED', threadId: 't3', readingId: 'r3', bindingId: 'b-r3' },
      { kind: 'KNOWLEDGE_REVISED', threadId: 't2', readingId: 'r2', bindingId: 'b-r2' },
      { kind: 'TOPIC_ESTABLISHED', threadId: 't4' },
      { kind: 'RELATION_ESTABLISHED', a: 't1', b: 't4', relation: 'RELATED' as never },
    ];
    expect(cueOfDelivery(items(...all), stage)?.kind).toBe('RELATION_CHANGED');
    expect(cueOfDelivery(items(...all.slice(0, 3)), stage)).toMatchObject({ kind: 'TOPIC_ESTABLISHED', topic: 'THREAD:t4' });
    expect(cueOfDelivery(items(...all.slice(0, 2)), stage)).toMatchObject({ kind: 'KNOWLEDGE_REVISED', topic: 'THREAD:t2' });
    expect(cueOfDelivery(items(all[0], { kind: 'RELATION_REVISED', a: 't1', b: 't2', from: 'A' as never, to: 'B' as never }), stage)?.kind).toBe('KNOWLEDGE_ADDED');
  });
});

describe('the live director — proportionate, calm, and always yielding to the person', () => {
  it('a new topic: approached at THREAD, through one guided move, at once', () => {
    const d = director();
    const shot = d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }), context());
    expect(shot).toMatchObject({ kind: 'APPROACH_TOPIC', ids: ['THREAD:t2'], rung: 1, aims: 'THREAD:t2' });
    expect(shot?.to.scale).toBe(rungScale(1));
    expect(d.chipVisible).toBe(false);
  });

  // RE-ANCHORED by R3 WP2 (AM-04; declared): knowledge off the glass is approached at the depth it is understood at.
  it('development of a topic already comfortably in view HOLDS (its GROW shows it); the same development off the glass is approached', () => {
    const d = director();
    expect(d.deliver(items({ kind: 'KNOWLEDGE_ADDED', threadId: 't2', readingId: 'r2', bindingId: 'b-r2' }), context())).toBeNull();
    expect(d.dueAt).toBeNull();
    expect(d.chipVisible).toBe(false);
    const shot = d.deliver(items({ kind: 'KNOWLEDGE_ADDED', threadId: 't3', readingId: 'r3', bindingId: 'b-r3' }), context());
    expect(shot).toMatchObject({ kind: 'APPROACH_KNOWLEDGE', ids: ['READING:r3'], subject: 'READING:r3@b-r3', aims: 'THREAD:t3', rung: 3 });
  });

  it('a correction: approached when off the glass, held when its topic is in view', () => {
    const d = director();
    expect(d.deliver(items({ kind: 'KNOWLEDGE_REVISED', threadId: 't2', readingId: 'r2', bindingId: 'b-r2' }), context())).toBeNull();
    expect(d.deliver(items({ kind: 'KNOWLEDGE_REVISED', threadId: 't3', readingId: 'r3', bindingId: 'b-r3' }), context()))
      .toMatchObject({ kind: 'APPROACH_KNOWLEDGE', aims: 'THREAD:t3', rung: 3 });
  });

  it('a relation newly established from the aimed topic: reveal (WORLD framing), then, after the hold, follow to the related topic', () => {
    const d = director();
    const approach = d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't1' }), context());
    expect(approach).not.toBeNull();
    d.played(approach!, 2000);
    expect(d.aimed).toBe('THREAD:t1');
    // At THREAD on t1, after the calm gap.
    clock += 2000 + LIVE_CALM_GAP_MS;
    const atT1 = context({ rung: 1, camera: { cx: 0, cy: 0, scale: 8 } });
    const reveal = d.deliver(items({ kind: 'RELATION_ESTABLISHED', a: 't1', b: 't2', relation: 'RELATED' as never }), atT1);
    expect(reveal).toMatchObject({ kind: 'REVEAL_CONNECTION', rung: null, aims: null });
    expect(reveal!.to.scale).toBeLessThan(rungScale(1));
    d.played(reveal!, 1800);
    expect(d.dueAt).toBe(clock + 1800 + FOLLOW_HOLD_MS);
    expect(d.due(context())).toBeNull();
    clock += 1800 + FOLLOW_HOLD_MS;
    const follow = d.due(context());
    expect(follow).toMatchObject({ kind: 'FOLLOW_CONNECTION', ids: ['THREAD:t2'], rung: 1, aims: 'THREAD:t2' });
    d.played(follow!, 2000);
    expect(d.dueAt).toBeNull();
  });

  it('a move the owner refused (the camera never reached its depth) leaves nothing aimed: no hold, no follow from there', () => {
    const d = director();
    const approach = d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't3' }), context());
    expect(approach).toMatchObject({ kind: 'APPROACH_TOPIC', aims: 'THREAD:t3' });
    d.played(approach!, 0, false);
    expect(d.aimed).toBeNull();
    clock += LIVE_CALM_GAP_MS;
    // A correction of t3 is not mistaken as already shown: it is approached again.
    expect(d.deliver(items({ kind: 'KNOWLEDGE_REVISED', threadId: 't3', readingId: 'r3', bindingId: 'b-r3' }), context()))
      .toMatchObject({ kind: 'APPROACH_KNOWLEDGE', aims: 'THREAD:t3' });
  });

  it('an event that must not move the camera: a relation withdrawn between two topics already in view, or knowledge merely visible', () => {
    const d = director();
    expect(d.deliver(items({ kind: 'RELATION_WITHDRAWN', a: 't1', b: 't2' }), context())).toBeNull();
    expect(d.deliver(items({ kind: 'TOPIC_NEWLY_VISIBLE', threadId: 't3' }), context())).toBeNull();
    expect(d.deliver([], context())).toBeNull();
    expect([d.dueAt, d.chipVisible]).toEqual([null, false]);
  });

  it('a relation whose other end is NOT drawn: truthfully no reveal and no follow, and no invented target', () => {
    const d = director();
    const stage = stageOf(['t1', 't2']);
    const cue = cueOfDelivery(items({ kind: 'RELATION_ESTABLISHED', a: 't1', b: 'gone', relation: 'RELATED' as never }), stage);
    expect(cue).toEqual({ kind: 'RELATION_CHANGED', pairs: [{ a: 'THREAD:t1', b: 'THREAD:gone', established: true }] });
    expect(shotsForCue(cue!, liveSituation(stage, VIEW, 'THREAD:t1'))).toEqual([]);
    expect(d.deliver(items({ kind: 'RELATION_ESTABLISHED', a: 't1', b: 'gone', relation: 'RELATED' as never }), context({ stage, rung: 1, camera: { cx: 0, cy: 0, scale: 8 } }))).toBeNull();
    expect(d.dueAt).toBeNull();
  });

  it('the person took the camera: a cue waits (chip shown, no move); the chip returns to GUIDED and plays it', () => {
    const d = director();
    d.onManual();
    // Taking the camera alone shows nothing new: the chip appears once a move waits.
    expect([d.mode, d.chipVisible]).toEqual(['MANUAL', false]);
    expect(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't3' }), context())).toBeNull();
    expect([d.dueAt, d.chipVisible]).toEqual([null, true]);
    clock += 60_000;
    expect(d.due(context())).toBeNull();
    // A newer cue replaces the waiting one (one slot), still without moving.
    expect(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }), context())).toBeNull();
    const shot = d.resume(context());
    expect(shot).toMatchObject({ kind: 'APPROACH_TOPIC', ids: ['THREAD:t2'] });
    d.played(shot!, 2000);
    expect([d.mode, d.chipVisible, d.dueAt]).toEqual(['GUIDED', false, null]);
    // The chip with nothing waiting only hands the camera back.
    d.onManual();
    expect(d.resume(context())).toBeNull();
    expect(d.chipVisible).toBe(false);
  });

  it('a gesture in the middle of a two-shot move: the rest waits for the chip', () => {
    const d = director();
    d.played(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't1' }), context())!, 2000);
    clock += 10_000;
    const reveal = d.deliver(items({ kind: 'RELATION_ESTABLISHED', a: 't1', b: 't2', relation: 'RELATED' as never }), context({ rung: 1, camera: { cx: 0, cy: 0, scale: 8 } }));
    d.played(reveal!, 1800);
    d.onManual();
    clock += 10_000;
    expect(d.due(context())).toBeNull();
    expect(d.chipVisible).toBe(true);
    expect(d.resume(context())).toMatchObject({ kind: 'FOLLOW_CONNECTION', ids: ['THREAD:t2'] });
  });

  it('while the person reads (an open PEEK, or SESSION and deeper), a move waits for the chip; the mode stays GUIDED', () => {
    for (const reading of [context({ reading: true }), context({ rung: 2, camera: { cx: 0, cy: 0, scale: 64 } })]) {
      const d = director();
      expect(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't3' }), reading)).toBeNull();
      expect([d.mode, d.chipVisible, d.dueAt]).toEqual(['GUIDED', true, null]);
      expect(d.resume(reading)).toMatchObject({ kind: 'APPROACH_TOPIC', ids: ['THREAD:t3'] });
    }
  });

  it('Reduce Motion: never an automatic move; the chip offers it (the host then plays it instantly)', () => {
    const d = director();
    const reduced = context({ reducedMotion: true });
    expect(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't3' }), reduced)).toBeNull();
    clock += 60_000;
    expect(d.due(reduced)).toBeNull();
    expect(d.chipVisible).toBe(true);
    expect(d.resume(reduced)).toMatchObject({ kind: 'APPROACH_TOPIC', ids: ['THREAD:t3'] });
  });

  it('the calm gap: a cue during or just after a move waits; a newer one replaces it; one move, never a chase', () => {
    const d = director();
    d.played(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't3' }), context())!, 2000);
    const end = clock + 2000;
    clock += 1000;
    expect(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }), context())).toBeNull();
    expect(d.dueAt).toBe(end + LIVE_CALM_GAP_MS);
    clock += 1000;
    expect(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't4' }), context())).toBeNull();
    expect(d.dueAt).toBe(end + LIVE_CALM_GAP_MS);
    expect(d.chipVisible).toBe(false);
    clock = end + LIVE_CALM_GAP_MS - 1;
    expect(d.due(context())).toBeNull();
    clock += 1;
    expect(d.due(context())).toMatchObject({ kind: 'APPROACH_TOPIC', ids: ['THREAD:t4'] });
    expect(d.due(context())).toBeNull();
  });

  it('every third topic frames the established topics (WORLD); held when they are all comfortably in view already', () => {
    const d = director();
    const three = compileStage({ world: 'PERSONAL', rungs: 5, focusId: null, rtl: false, entities: [topic('t1', 0, 0), topic('t2', 60, 40), topic('t3', 500, 0)] });
    expect(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't3' }), context({ stage: three }))).toMatchObject({ kind: 'FRAME_ESTABLISHED_TOPICS', rung: null });
    // R3 WP2: topics no one glass can hold are not framed (every one would lie off it): the new one is approached.
    expect(director().deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't3' }), context({ stage: stageOf(['t1', 't2', 't3']) }))).toMatchObject({ kind: 'APPROACH_TOPIC', aims: 'THREAD:t3' });
    const near = compileStage({ world: 'PERSONAL', rungs: 5, focusId: null, rtl: false, entities: [topic('t1', 0, 0), topic('t2', 60, 40), topic('t4', -40, 70)] });
    clock += 60_000;
    expect(director().deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't4' }), context({ stage: near }))).toBeNull();
  });
});

describe('R3 WP2 (AM-04) — the depth understanding is met at, and the return to a known topic', () => {
  const at = (id: string) => ({ rung: 1, camera: { cx: id === 't3' ? 900 : 0, cy: 0, scale: 8 } });
  const added: KnowledgeChange = { kind: 'KNOWLEDGE_ADDED', threadId: 't3', readingId: 'r3', bindingId: 'b-r3' };
  const evidence: KnowledgeChange = { kind: 'EVIDENCE_CHANGED', threadId: 't3', readingId: 'r3', bindingId: 'b-r3' };
  const arrivedAtT3 = () => { const d = director(); d.played(d.deliver([], context(), 'THREAD:t3')!, 2000); clock += 2000 + LIVE_CALM_GAP_MS; return d; };

  it('a known topic returned to is gone to, with nothing new about it; the same topic again holds; none is none', () => {
    const d = director();
    expect(d.deliver([], context(), null)).toBeNull();
    const back = d.deliver([], context(), 'THREAD:t3');
    expect(back).toMatchObject({ kind: 'APPROACH_TOPIC', ids: ['THREAD:t3'], rung: 1 });
    d.played(back!, 2000);
    clock += 60_000;
    expect(d.deliver([], context(at('t3')), 'THREAD:t3')).toBeNull();
    expect(d.deliver([], context(), 'THREAD:not-drawn')).toBeNull();
  });

  it('the understanding of the present topic is followed to its own depth: the conclusion, then its sources at the fifth', () => {
    const d = arrivedAtT3();
    const conclusion = d.deliver(items(added), context(at('t3')));
    expect(conclusion).toMatchObject({ rung: KNOWLEDGE_DEPTH.CONCLUSION, subject: 'READING:r3@b-r3' });
    d.played(conclusion!, 2000);
    clock += 2000 + LIVE_CALM_GAP_MS;
    // The depth guidance itself brought the camera to is not the person's reading: the next move still plays.
    const source = d.deliver(items(evidence), context({ rung: 3, camera: conclusion!.to }));
    expect(source).toMatchObject({ rung: KNOWLEDGE_DEPTH.EVIDENCE, to: { scale: rungScale(4) } });
    d.played(source!, 2000);
    clock += 2000 + LIVE_CALM_GAP_MS;
    // And a new topic is met at its own depth again.
    expect(d.deliver(items({ kind: 'TOPIC_ESTABLISHED', threadId: 't2' }), context({ rung: 4, camera: source!.to }))).toMatchObject({ rung: 1, aims: 'THREAD:t2' });
  });

  it('a known conclusion in new words is met at the words; a depth not drawn yields the one above it', () => {
    const again = { ...reading('r3', 't3', 902, 0), id: 'READING:r3@b-again' };
    const stage = compileStage({ world: 'PERSONAL', rungs: 5, focusId: null, rtl: false, entities: [topic('t3', 900, 0), reading('r3', 't3', 900, 0), again] });
    expect(arrivedAtT3().deliver(items({ ...added, bindingId: 'b-again' } as KnowledgeChange), context({ ...at('t3'), stage }))).toMatchObject({ rung: KNOWLEDGE_DEPTH.WORDS });
    const shallow = { ...stageOf(), layers: stageOf().layers.map((layer, rung) => (rung > 2 ? { ...layer, hits: [] } : layer)) } as Stage;
    expect(arrivedAtT3().deliver(items(evidence), context({ ...at('t3'), stage: shallow }))).toMatchObject({ rung: 2 });
  });

  it('a touch ends it: at any depth the next move waits, and only the chip plays it; a depth the person entered is theirs', () => {
    const d = arrivedAtT3();
    d.played(d.deliver(items(added), context(at('t3')))!, 2000);
    d.onManual();
    clock += 60_000;
    expect(d.deliver([], context({ rung: 3 }), 'THREAD:t1')).toBeNull();
    expect([d.dueAt, d.chipVisible]).toEqual([null, true]);
    expect(d.due(context())).toBeNull();
    expect(d.resume(context())).toMatchObject({ aims: 'THREAD:t1' });
    const reader = director();
    expect(reader.deliver([], context({ rung: 3 }), 'THREAD:t1')).toBeNull();
    expect(reader.chipVisible).toBe(true);
  });

  it('two related topics no one glass can hold: the camera goes to the related one', () => {
    const stage = compileStage({ world: 'PERSONAL', rungs: 5, focusId: null, rtl: false, entities: [topic('t1', 0, 0), topic('t3', 3600, 900)] });
    const d = director();
    d.played(d.deliver([], context({ stage }), 'THREAD:t1')!, 0);
    clock += LIVE_CALM_GAP_MS;
    expect(d.deliver(items({ kind: 'RELATION_ESTABLISHED', a: 't1', b: 't3', relation: 'RELATED' as never }), context({ stage, rung: 1, camera: { cx: 0, cy: 0, scale: 8 } })))
      .toMatchObject({ kind: 'APPROACH_TOPIC', aims: 'THREAD:t3' });
  });
});
