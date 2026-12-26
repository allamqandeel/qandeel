import type { BackgroundPermitGate } from '../live-analysis/background-permits';
import { CallAttentionTracker, advanceAttentionWindow, withoutRepeatedSets } from './call-attention.tracker';
import type { AttentionObservation, ProvisionalAttentionConfig } from './provisional-attention.types';
import { FakeAttentionEvaluator, InMemoryAttentionStore, none, set, usage } from './testing/fake-attention-evaluator';

const flush = async (rounds = 8): Promise<void> => {
  for (let i = 0; i < rounds; i += 1) await new Promise<void>((resolve) => setImmediate(resolve));
};

class ManualTimers {
  private handles = new Map<number, { readonly fn: () => void; readonly ms: number }>();
  private next = 1;
  set = (fn: () => void, ms: number): unknown => {
    const id = this.next++;
    this.handles.set(id, { fn, ms });
    return id;
  };
  clear = (handle: unknown): void => {
    this.handles.delete(handle as number);
  };
  fire(): number {
    const due = [...this.handles.entries()];
    this.handles.clear();
    for (const [, h] of due) h.fn();
    return due.length;
  }
  get pending(): readonly number[] {
    return [...this.handles.values()].map((h) => h.ms);
  }
}

function harness(opts: {
  readonly evaluator?: FakeAttentionEvaluator; readonly granted?: () => boolean; readonly config?: Partial<ProvisionalAttentionConfig>;
} = {}) {
  const store = new InMemoryAttentionStore();
  const evaluator = opts.evaluator ?? new FakeAttentionEvaluator();
  const timers = new ManualTimers();
  const observations: AttentionObservation[] = [];
  let clock = 0;
  let now = 1_000_000;
  const permitsAsked: Array<{ kind: string; respectCriticalWindow?: boolean; maxWaitMs?: number }> = [];
  const permits: BackgroundPermitGate = {
    acquire: async (_user, kind, options) => {
      permitsAsked.push({ kind, respectCriticalWindow: options?.respectCriticalWindow, maxWaitMs: options?.maxWaitMs });
      return (opts.granted?.() ?? true) ? { waitedMs: 0, release: async () => undefined } : null;
    },
  };
  const tracker = new CallAttentionTracker({
    userId: 'u1', callId: 'c1', epoch: 1, evaluator, store, permits, captureClock: () => clock, now: () => now,
    config: opts.config, observe: (o) => observations.push(o), timers,
  });
  return {
    store, evaluator, timers, observations, tracker, permitsAsked,
    setClock: (ms: number) => { clock = ms; },
    advance: (ms: number) => { now += ms; },
  };
}

describe('INTEL-LIVE-01 CP1: the provisional attention tracker', () => {
  it('admits the first FINAL at once: no time, word-count or keyword prerequisite; the permit never waits', async () => {
    const h = harness();
    await h.tracker.start();
    h.setClock(900);
    h.tracker.evidence('USER', 'نعم', 400, 800);
    await flush();
    expect(h.evaluator.inputs).toHaveLength(1);
    expect(h.evaluator.inputs[0]!.newEvidence).toEqual([{ seq: 1, text: 'نعم' }]);
    expect(h.permitsAsked[0]).toEqual({ kind: 'PROVISIONAL_ATTENTION', respectCriticalWindow: true, maxWaitMs: 0 });
    expect(h.store.records[0]).toMatchObject({ track: 'USER', coversFromClockMs: 0, coversToClockMs: 800, outcome: 'NONE' });
    expect(h.tracker.snapshot().tracks.USER).toMatchObject({ coveredTo: 800, pending: 0 });
  });

  it('keeps ONE evaluation in flight; what arrives meanwhile is the next span, whole and in order', async () => {
    const evaluator = new FakeAttentionEvaluator('MANUAL');
    const h = harness({ evaluator });
    await h.tracker.start();
    h.tracker.evidence('USER', 'first', 0, 500);
    await flush();
    h.tracker.evidence('USER', 'second', 600, 900);
    h.tracker.evidence('USER', 'third', 950, 1_200);
    await flush();
    expect(evaluator.open).toBe(1);
    evaluator.answer(none());
    await flush();
    expect(evaluator.open).toBe(1);
    expect(evaluator.inputs[1]!.newEvidence.map((e) => e.text)).toEqual(['second', 'third']);
    expect(evaluator.inputs[1]!.priorText).toBe('first');
    evaluator.answer((input) => set('job', input.newEvidence[1]!.seq));
    await flush();
    expect(h.store.records.map((r) => [r.coversFromClockMs, r.coversToClockMs])).toEqual([[0, 500], [500, 1_200]]);
    expect(h.store.events[0]).toMatchObject({ subjectKey: 'job', anchorClockMs: 950 });
    expect(h.tracker.snapshot().tracks.USER.open).toEqual(['job']);
  });

  it('serves both tracks in arrival order, one at a time', async () => {
    const evaluator = new FakeAttentionEvaluator('MANUAL');
    const h = harness({ evaluator });
    await h.tracker.start();
    h.tracker.evidence('USER', 'u1', 0, 400);
    await flush();
    h.tracker.evidence('QANDEEL', 'q1', 500, 900);
    h.tracker.evidence('USER', 'u2', 1_000, 1_300);
    evaluator.answer(none());
    await flush();
    expect(evaluator.inputs[1]!.track).toBe('QANDEEL');
    evaluator.answer(none());
    await flush();
    expect(evaluator.inputs[2]!.track).toBe('USER');
  });

  it('a failure leaves the span pending; two in a row wait the backoff; a success then covers it', async () => {
    let calls = 0;
    const evaluator = new FakeAttentionEvaluator(() => (++calls <= 2 ? { kind: 'TIMEOUT', usage: null, providerMs: 4_000 } : none()));
    const h = harness({ evaluator });
    await h.tracker.start();
    h.tracker.evidence('USER', 'something', 0, 500);
    await flush();
    expect(h.store.records.map((r) => r.outcome)).toEqual(['TIMEOUT', 'TIMEOUT']);
    expect(h.tracker.snapshot().tracks.USER).toMatchObject({ coveredTo: 0, pending: 1 });
    expect(h.timers.pending).toEqual([5_000]);
    h.advance(5_000);
    h.timers.fire();
    await flush();
    expect(h.store.records.map((r) => r.outcome)).toEqual(['TIMEOUT', 'TIMEOUT', 'NONE']);
    expect(h.store.records[2]).toMatchObject({ coversFromClockMs: 0, coversToClockMs: 500 });
    expect(h.tracker.snapshot().tracks.USER).toMatchObject({ coveredTo: 500, pending: 0 });
  });

  it('an evaluator that throws is a provider failure, never a stuck lane', async () => {
    let calls = 0;
    const evaluator = new FakeAttentionEvaluator(() => {
      if (++calls === 1) throw new Error('boom');
      return none();
    });
    const h = harness({ evaluator });
    await h.tracker.start();
    h.tracker.evidence('USER', 'x', 0, 100);
    await flush();
    expect(h.store.records.map((r) => r.outcome)).toEqual(['PROVIDER_FAILED', 'NONE']);
  });

  it('no permit: DEFERRED_PERMIT is recorded, the span stays pending and is asked again after the retry', async () => {
    let grant = false;
    const h = harness({ granted: () => grant });
    await h.tracker.start();
    h.tracker.evidence('USER', 'x', 0, 100);
    await flush();
    expect(h.store.records.map((r) => r.outcome)).toEqual(['DEFERRED_PERMIT']);
    expect(h.evaluator.inputs).toHaveLength(0);
    expect(h.timers.pending).toEqual([1_000]);
    grant = true;
    h.timers.fire();
    await flush();
    expect(h.store.records.map((r) => r.outcome)).toEqual(['DEFERRED_PERMIT', 'NONE']);
  });

  it('past the word window the evaluated text overflows and the carry is required (a word boundary, not a duration)', async () => {
    const h = harness({ config: { maxTurnTextWords: 10 } });
    await h.tracker.start();
    const seven = 'a b c d e f g';
    h.tracker.evidence('USER', seven, 0, 100);
    await flush();
    h.tracker.evidence('USER', seven, 100, 200);
    await flush();
    expect(h.evaluator.inputs[0]!.carryRequired).toBe(false);
    expect(h.evaluator.inputs[1]!.carryRequired).toBe(true);
    h.tracker.evidence('USER', 'h', 200, 300);
    await flush();
    expect(h.evaluator.inputs[2]!.carryRequired).toBe(true);
    // RE-ANCHORED (INTEL-RECOVERY-01 C4): past the bound the window is trimmed by a whole step (a quarter of the bound),
    // not by exactly the overflow, so the prior text stays a stable prefix between steps. It never exceeds the bound.
    expect(h.evaluator.inputs[2]!.priorText.split(' ')).toHaveLength(8);
  });

  it('INTEL-RECOVERY-01 C4: between steps the prior text only grows at its end, so each request begins as the last did', async () => {
    const h = harness({ config: { maxTurnTextWords: 40 } });
    await h.tracker.start();
    for (let i = 0; i < 24; i += 1) {
      h.tracker.evidence('USER', `w${i}a w${i}b w${i}c`, i * 100, i * 100 + 90);
      await flush();
    }
    const prior = h.evaluator.inputs.map((input) => input.priorText);
    let kept = 0;
    let stepped = 0;
    for (let i = 1; i < prior.length; i += 1) {
      expect(prior[i]!.split(' ').filter((w) => w !== '').length).toBeLessThanOrEqual(40);
      if (prior[i]!.startsWith(prior[i - 1]!)) kept += 1;
      else stepped += 1;
    }
    // 72 words through a 40-word window: the prefix moves only on a step, never on every evaluation.
    expect(stepped).toBeGreaterThan(0);
    expect(stepped).toBeLessThanOrEqual(Math.ceil((72 - 40) / 10) + 1);
    expect(kept).toBeGreaterThan(stepped * 2);
  });

  it('a span longer than the bound is admitted as consecutive whole sub-spans, none cut, none dropped', async () => {
    const evaluator = new FakeAttentionEvaluator('MANUAL');
    const h = harness({ evaluator, config: { maxTurnTextWords: 10 } });
    await h.tracker.start();
    h.tracker.evidence('USER', 'start', 0, 50);
    await flush();
    for (let i = 0; i < 4; i += 1) h.tracker.evidence('USER', 'w1 w2 w3 w4', 100 + i * 100, 190 + i * 100);
    evaluator.answer(none());
    await flush();
    expect(evaluator.inputs[1]!.newEvidence).toHaveLength(2);
    evaluator.answer(none());
    await flush();
    expect(evaluator.inputs[2]!.newEvidence).toHaveLength(2);
    evaluator.answer(none());
    await flush();
    expect(h.store.records.map((r) => [r.coversFromClockMs, r.coversToClockMs])).toEqual([[0, 50], [50, 290], [290, 490]]);
    expect(h.observations.filter((o) => o.kind === 'ATTENTION_ADMITTED').map((o) => (o as { subSpan: boolean }).subSpan)).toEqual([false, true, false]);
  });

  it('beyond the fold threshold the oldest open subjects travel folded, whole, never dropped', async () => {
    let n = 0;
    const evaluator = new FakeAttentionEvaluator((input) => set(`s${++n}`, input.newEvidence[0]!.seq));
    const h = harness({ evaluator, config: { maxOpenSubjects: 2 } });
    await h.tracker.start();
    for (let i = 0; i < 4; i += 1) {
      h.tracker.evidence('USER', `t${i}`, i * 100, i * 100 + 50);
      await flush();
    }
    const last = evaluator.inputs[3]!;
    expect(last.foldedSubjects.map((s) => s.subjectKey)).toEqual(['s1']);
    expect(last.openSubjects.map((s) => s.subjectKey)).toEqual(['s2', 's3']);
    expect(Object.keys(last.foldedSubjects[0]!).sort()).toEqual(['confidence', 'kind', 'label', 'subjectKey', 'threadRef']);
  });

  it('the hand-over records what was not covered as MISSED_HANDOVER, under its epoch, and stops', async () => {
    const evaluator = new FakeAttentionEvaluator('MANUAL');
    const h = harness({ evaluator });
    await h.tracker.start();
    h.tracker.evidence('USER', 'one', 0, 300);
    await flush();
    h.tracker.evidence('USER', 'two', 400, 700);
    h.tracker.evidence('QANDEEL', 'reply', 800, 1_100);
    await h.tracker.handover();
    await flush();
    expect(h.store.records.map((r) => [r.track, r.outcome, r.coversFromClockMs, r.coversToClockMs])).toEqual([
      ['USER', 'MISSED_HANDOVER', 0, 700], ['QANDEEL', 'MISSED_HANDOVER', 0, 1_100],
    ]);
    expect(h.store.records.every((r) => r.epoch === 1)).toBe(true);
    expect(h.tracker.snapshot().stopped).toBe('HANDOVER');
    h.tracker.evidence('USER', 'late', 1_200, 1_300);
    await flush();
    expect(evaluator.inputs).toHaveLength(1);
  });

  it('a fenced write stops the lane (a newer connection holds the call)', async () => {
    const h = harness();
    await h.tracker.start();
    h.store.epoch = 2;
    h.tracker.evidence('USER', 'x', 0, 100);
    await flush();
    expect(h.tracker.snapshot().stopped).toBe('FENCED');
  });

  it('ALREADY_COVERED adopts the database position (a lost acknowledgement), never re-evaluates covered evidence', async () => {
    const h = harness();
    await h.tracker.start();
    h.store.accounted.USER = 500;
    h.tracker.evidence('USER', 'x', 0, 400);
    await flush();
    expect(h.tracker.snapshot().tracks.USER).toMatchObject({ coveredTo: 500, pending: 0 });
    expect(h.evaluator.inputs).toHaveLength(1);
  });

  it('a lost write leaves the span pending and retries it', async () => {
    const h = harness();
    await h.tracker.start();
    h.store.failNextWrites = 1;
    h.tracker.evidence('USER', 'x', 0, 100);
    await flush();
    expect(h.tracker.snapshot().tracks.USER.pending).toBe(1);
    h.timers.fire();
    await flush();
    expect(h.tracker.snapshot().tracks.USER).toMatchObject({ coveredTo: 100, pending: 0 });
  });

  it('the emergency spend guard (when set) degrades the lane; the next commit records DEGRADED_SUSPENDED', async () => {
    const evaluator = new FakeAttentionEvaluator(() => ({ ...none(), usage: { ...usage(), completionTokens: 1_000_000 } }));
    const h = harness({ evaluator, config: { emergencyCallSpendUsd: 0.5 } });
    await h.tracker.start();
    h.tracker.evidence('USER', 'x', 0, 100);
    await flush();
    expect(h.tracker.snapshot().degraded).toBe('EMERGENCY_SPEND');
    h.tracker.evidence('USER', 'y', 200, 300);
    await flush();
    expect(evaluator.inputs).toHaveLength(1);
    h.tracker.turnCommitted();
    await flush();
    expect(h.store.records.map((r) => r.outcome)).toEqual(['NONE', 'DEGRADED_SUSPENDED']);
  });

  it('the guard is disabled by default: spend never stops understanding', async () => {
    const evaluator = new FakeAttentionEvaluator(() => ({ ...none(), usage: { ...usage(), completionTokens: 1_000_000 } }));
    const h = harness({ evaluator });
    await h.tracker.start();
    for (let i = 0; i < 3; i += 1) {
      h.tracker.evidence('USER', 'x', i * 100, i * 100 + 50);
      await flush();
    }
    expect(h.tracker.snapshot().degraded).toBeNull();
    expect(evaluator.inputs).toHaveLength(3);
  });

  it('sustained provider overload degrades the lane', async () => {
    const evaluator = new FakeAttentionEvaluator(() => ({ kind: 'PROVIDER_FAILED', usage: null, providerMs: 10, overloaded: true }));
    const h = harness({ evaluator, config: { overloadedFailuresBeforeDegraded: 3 } });
    await h.tracker.start();
    h.tracker.evidence('USER', 'x', 0, 100);
    await flush();
    expect(h.tracker.snapshot().degraded).toBeNull();
    h.advance(5_000);
    h.timers.fire();
    await flush();
    expect(h.tracker.snapshot().degraded).toBe('PROVIDER_OVERLOADED');
  });

  it('a resumed connection continues from the database: covered evidence is never sent again', async () => {
    const h = harness();
    h.store.accounted.USER = 1_000;
    h.store.open.USER.set('job', { subjectKey: 'job', label: 'job', kind: 'TOPIC', confidence: 'HIGH', threadRef: null });
    await h.tracker.start();
    h.tracker.evidence('USER', 'old', 500, 900);
    h.tracker.evidence('USER', 'new', 1_100, 1_400);
    await flush();
    expect(h.evaluator.inputs[0]!.newEvidence.map((e) => e.text)).toEqual(['new']);
    expect(h.evaluator.inputs[0]!.openSubjects.map((s) => s.subjectKey)).toEqual(['job']);
    expect(h.store.records[0]).toMatchObject({ coversFromClockMs: 1_000, coversToClockMs: 1_400 });
  });

  it('an ended call stops the lane at start; a missing call too', async () => {
    const ended = harness();
    ended.store.ended = true;
    await ended.tracker.start();
    expect(ended.tracker.snapshot().stopped).toBe('CALL_ENDED');
    const missing = harness();
    missing.store.exists = false;
    await missing.tracker.start();
    expect(missing.tracker.snapshot().stopped).toBe('NOT_FOUND');
  });

  it('observations carry instants and counts only, never a word', async () => {
    const h = harness({ evaluator: new FakeAttentionEvaluator((i) => set('secret-key', i.newEvidence[0]!.seq, 'private label')) });
    await h.tracker.start();
    h.tracker.evidence('USER', 'very private words', 0, 100);
    await flush();
    expect(JSON.stringify(h.observations)).not.toMatch(/private|secret/u);
  });
});

describe('INTEL-LIVE-01 CP1: mechanical duplication (PO directive 2026-11-25 §2)', () => {
  const open = new Map([['job', { subjectKey: 'job', label: 'الشغل', kind: 'TOPIC' as const, confidence: 'HIGH' as const, threadRef: null }]]);

  it('drops a SET that names an open subject exactly as it is open; an answer left empty is a NONE', () => {
    const out = withoutRepeatedSets(open, set('job', 1, 'الشغل'));
    expect(out).toMatchObject({ kind: 'NONE', developments: [] });
  });

  it('keeps a SET that changes anything, a WITHDRAW, and a SET after a WITHDRAW of the same key', () => {
    expect(withoutRepeatedSets(open, set('job', 1, 'الشغل الجديد')).kind).toBe('DEVELOPMENTS');
    expect(withoutRepeatedSets(open, set('job', 1, 'الشغل', 'CONCERN')).kind).toBe('DEVELOPMENTS');
    const both = withoutRepeatedSets(open, {
      kind: 'DEVELOPMENTS', contextCarry: null, usage: null, providerMs: 1,
      developments: [
        { op: 'WITHDRAW', subjectKey: 'job', label: 'الشغل', kind: 'TOPIC', confidence: 'HIGH', threadRef: null, dependsOnSeq: 1 },
        { op: 'SET', subjectKey: 'job', label: 'الشغل', kind: 'TOPIC', confidence: 'HIGH', threadRef: null, dependsOnSeq: 1 },
      ],
    });
    expect(both.kind === 'DEVELOPMENTS' && both.developments.map((d) => d.op)).toEqual(['WITHDRAW', 'SET']);
  });

  it('records the repeat as NONE: the span is covered and no event is written', async () => {
    const evaluator = new FakeAttentionEvaluator('MANUAL');
    const h = harness({ evaluator });
    await h.tracker.start();
    h.tracker.evidence('USER', 'first', 0, 500);
    await flush();
    evaluator.answer((input) => set('job', input.newEvidence[0]!.seq, 'الشغل'));
    await flush();
    h.tracker.evidence('USER', 'second', 600, 900);
    await flush();
    evaluator.answer((input) => set('job', input.newEvidence[0]!.seq, 'الشغل'));
    await flush();
    expect(h.store.records.map((r) => r.outcome)).toEqual(['DEVELOPMENTS', 'NONE']);
    expect(h.store.events).toHaveLength(1);
    expect(h.tracker.snapshot().tracks.USER).toMatchObject({ coveredTo: 900, pending: 0, open: ['job'] });
  });
});

describe('INTEL-RECOVERY-01 C4: the stepped prior-text window', () => {
  const words = (n: number, from = 0): string[] => Array.from({ length: n }, (_, i) => `w${from + i}`);

  it('below the bound it only grows: nothing leaves, nothing is trimmed', () => {
    expect(advanceAttentionWindow(words(3), words(2, 3), 10)).toEqual({ window: words(5), trimmed: false });
    expect(advanceAttentionWindow(words(8), words(2, 8), 10)).toEqual({ window: words(10), trimmed: false });
  });

  it('past the bound the oldest words leave by a whole step, keeping the newest; it never exceeds the bound', () => {
    const next = advanceAttentionWindow(words(10), words(1, 10), 10);
    expect(next.trimmed).toBe(true);
    expect(next.window).toEqual(words(8, 3));
    const big = advanceAttentionWindow(words(10), words(25, 10), 10);
    expect(big.window).toEqual(words(8, 27));
  });

  it('the production bound (600) steps by 150: the prefix moves once per step, not once per evaluation', () => {
    let window: readonly string[] = [];
    let steps = 0;
    for (let i = 0; i < 2_000; i += 10) {
      const next = advanceAttentionWindow(window, words(10, i), 600);
      expect(next.window.length).toBeLessThanOrEqual(600);
      if (next.trimmed) steps += 1;
      window = next.window;
    }
    // 2,000 words in 10-word evaluations through a 600-word window: the first step at word 610, then one per 160 words -
    // 9 prefix moves, instead of a slide on every one of the 140 evaluations past the bound.
    expect(steps).toBe(9);
  });
});

// ISR-01 B-6.1 / B-6.3 (migration 0258, DEC-10): while RECONCILIATION is ACTIVE or HELD for the person the present attention
// writer is stopped: the lane never becomes ready (no permit, no evaluation, no provider request), and a responsibility held
// during the call stops it at the next committed turn. The voice path, the permits and the queue are untouched.
describe('ISR-01 B-6.1: the provisional attention lane of a stopped present writer evaluates nothing', () => {
  function stoppable(answer: () => Promise<boolean>) {
    const store = new InMemoryAttentionStore();
    const evaluator = new FakeAttentionEvaluator();
    const timers = new ManualTimers();
    const signals: string[] = [];
    let permitsAsked = 0;
    const permits: BackgroundPermitGate = { acquire: async () => { permitsAsked += 1; return { waitedMs: 0, release: async () => undefined }; } };
    const tracker = new CallAttentionTracker({
      userId: 'u1', callId: 'c1', epoch: 1, evaluator, store, permits, captureClock: () => 2_000, now: () => 1_000_000, timers,
      signal: (op, outcome) => signals.push(`${op}:${outcome}`), legacyWriterStopped: answer,
    });
    return { tracker, evaluator, timers, signals, permitsAsked: () => permitsAsked };
  }

  it('stopped when the call starts: FENCED before ready - no permit asked, nothing evaluated', async () => {
    const h = stoppable(async () => true);
    await h.tracker.start();
    h.tracker.evidence('USER', 'نعم', 400, 800);
    h.tracker.turnCommitted();
    await flush();
    expect(h.tracker.snapshot()).toMatchObject({ ready: false, stopped: 'FENCED' });
    expect(h.permitsAsked()).toBe(0);
    expect(h.evaluator.inputs).toHaveLength(0);
  });

  it('NEGATIVE CONTROL: not stopped (LEGACY) - the same evidence is evaluated as before', async () => {
    const h = stoppable(async () => false);
    await h.tracker.start();
    h.tracker.evidence('USER', 'نعم', 400, 800);
    await flush();
    expect(h.tracker.snapshot()).toMatchObject({ ready: true, stopped: null });
    expect(h.evaluator.inputs).toHaveLength(1);
  });

  it('INTEL-48: a pause or a withdrawal during a turn stops the very next request, before any committed turn', async () => {
    let stopped = false;
    const h = stoppable(async () => stopped);
    await h.tracker.start();
    h.tracker.evidence('USER', 'قبل', 400, 800);
    await flush();
    expect(h.evaluator.inputs).toHaveLength(1);
    stopped = true;
    h.tracker.evidence('USER', 'بعد', 900, 1_300);
    await flush();
    expect(h.evaluator.inputs).toHaveLength(1);
    expect(h.tracker.snapshot().stopped).toBe('FENCED');
  });

  it('INTEL-48: when the permission cannot be read nothing is sent, and the words wait', async () => {
    let readable = true;
    const h = stoppable(async () => { if (!readable) throw new Error('down'); return false; });
    await h.tracker.start();
    readable = false;
    h.tracker.evidence('USER', 'نعم', 400, 800);
    await flush();
    expect(h.evaluator.inputs).toHaveLength(0);
    expect(h.tracker.snapshot()).toMatchObject({ stopped: null, tracks: { USER: { pending: 1 } } });
    readable = true;
    h.timers.fire();
    await flush();
    expect(h.evaluator.inputs).toHaveLength(1);
  });

  it('held during the call: the next committed turn stops the lane; later evidence is never evaluated', async () => {
    let stopped = false;
    const h = stoppable(async () => stopped);
    await h.tracker.start();
    h.tracker.evidence('USER', 'first', 0, 500);
    await flush();
    expect(h.evaluator.inputs).toHaveLength(1);
    stopped = true;
    h.tracker.turnCommitted();
    await flush();
    expect(h.tracker.snapshot().stopped).toBe('FENCED');
    h.tracker.evidence('USER', 'second', 600, 900);
    await flush();
    expect(h.evaluator.inputs).toHaveLength(1);
  });

  it('unanswerable at the start: never ready until it answers (retried); unanswerable on a turn: signalled, the commit fence still decides', async () => {
    let calls = 0;
    const h = stoppable(async () => { calls += 1; if (calls === 1 || calls === 3) throw new Error('down'); return false; });
    const starting = h.tracker.start();
    await flush();
    expect(h.tracker.snapshot().ready).toBe(false);
    expect(h.signals).toContain('attention:state_unavailable');
    h.timers.fire();
    await starting;
    expect(h.tracker.snapshot()).toMatchObject({ ready: true, stopped: null });
    h.tracker.turnCommitted();
    await flush();
    expect(h.signals).toContain('attention:legacy_stop_unavailable');
    expect(h.tracker.snapshot().stopped).toBeNull();
  });
});

describe('ISR-01 B-6.1: the production lane asks the database which present writers are stopped', () => {
  it('stopped only while RECONCILIATION is among them; an unreadable answer throws (the lane retries at its start)', async () => {
    const { legacyAttentionWriterStopped } = await import('./live-attention.provider');
    const ask = (rows: unknown) => legacyAttentionWriterStopped({ rpc: jest.fn(async (name: string) => (name === 'server_cognition_begin_v1' ? [{ permitted: true }] : rows)) as never });
    await expect(ask([{ responsibility: 'RECONCILIATION' }])('u1')).resolves.toBe(true);
    await expect(ask([{ responsibility: 'INTERPRETATION' }])('u1')).resolves.toBe(false);
    await expect(ask([])('u1')).resolves.toBe(false);
    await expect(ask(null)('u1')).rejects.toThrow('LEGACY_WRITER_STOPS_UNREADABLE');
  });
});

// ISR-01 Stage 5 (0301): what the person had forgotten during the call leaves everything this lane would send again.
describe('Stage 5: a forgetting confirmed during the call', () => {
  function during(answer: () => Promise<{ at: string | null; subjects: string[] }>) {
    const store = new InMemoryAttentionStore();
    const evaluator = new FakeAttentionEvaluator();
    const timers = new ManualTimers();
    const permits: BackgroundPermitGate = { acquire: async () => ({ waitedMs: 0, release: async () => undefined }) };
    const tracker = new CallAttentionTracker({ userId: 'u1', callId: 'c1', epoch: 1, evaluator, store, permits, captureClock: () => 9_000, now: () => 1_000_000, timers, withheld: answer });
    return { tracker, evaluator };
  }
  const sent = (h: { evaluator: FakeAttentionEvaluator }) => JSON.stringify(h.evaluator.inputs[1]);

  it('the words heard before it are not sent again; what is said after it is', async () => {
    let at: string | null = null;
    const h = during(async () => ({ at, subjects: [] }));
    await h.tracker.start();
    h.tracker.evidence('USER', 'the old restaurant', 0, 500);
    await flush();
    at = '2026-12-24T00:00:00.000001';
    h.tracker.evidence('USER', 'waiting word', 600, 900);
    await flush();
    expect(h.evaluator.inputs).toHaveLength(2);
    expect(sent(h)).not.toContain('restaurant');
    h.tracker.evidence('USER', 'my new work', 1_000, 1_500);
    await flush();
    expect(JSON.stringify(h.evaluator.inputs[2])).toContain('my new work');
    expect(JSON.stringify(h.evaluator.inputs[2])).not.toContain('restaurant');
  });

  it('NEGATIVE CONTROL: nothing forgotten - the earlier words are still there', async () => {
    const h = during(async () => ({ at: null, subjects: [] }));
    await h.tracker.start();
    h.tracker.evidence('USER', 'the old restaurant', 0, 500);
    await flush();
    h.tracker.evidence('USER', 'more', 600, 900);
    await flush();
    expect(sent(h)).toContain('restaurant');
  });

  it('it cannot be asked: nothing is sent', async () => {
    const h = during(async () => { throw new Error('down'); });
    await h.tracker.start();
    h.tracker.evidence('USER', 'the old restaurant', 0, 500);
    await flush();
    expect(h.evaluator.inputs).toHaveLength(0);
  });
});
