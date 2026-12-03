/**
 * @jest-environment node
 */
// MAP-RECOVERY-01 (HONOR, 2026-12-02) — a 25-minute Replay of 295 moments stayed black on «يُجهَّز الصوت…» with the
// phone's JS thread busy for minutes: the world rebuilt every answered moment's stage on each of the 1 475 answers while
// they arrived (one controller revision each), which is quadratic. `replayWorldStages` builds nothing while one read is
// pending, and builds each moment once when all are in — the same stages, the same refusals. Synthetic history only.
import { TextDecoder } from 'node:util';

import { PERSONAL_DEPTHS } from '../../cosmos/core/adapters';
import type { ReplayAnalysisState } from '../../replay-composite/composite-controller';
import { replayViewpointKey } from '../../replay-composite/projection-adapter';
import { replayWireClient } from '../../replay-composite/__fixtures__/replay-wire';
import { healthyLongHistory, syntheticReplayWire } from '../../replay-export/__fixtures__/map-recovery-01-replay-wire';
import { replayMomentScenes, replayWorldStages } from '../history';

let disclosures = 0;
jest.mock('../../replay-composite/projection-adapter', () => {
  const actual = jest.requireActual('../../replay-composite/projection-adapter');
  return { ...actual, discloseReplayMoment: (...args: unknown[]) => { disclosures += 1; return actual.discloseReplayMoment(...args); } };
});

beforeAll(() => { (globalThis as { TextDecoder?: unknown }).TextDecoder = TextDecoder; });

async function decode(count: number) {
  const wire = syntheticReplayWire(healthyLongHistory(count));
  const client = replayWireClient(wire);
  const version = await client.version(wire.replayId, wire.versionId);
  const moments = await client.moments(wire.replayId, wire.versionId);
  if (version.kind !== 'FOUND' || moments.kind !== 'FOUND') throw new Error('the synthetic wire must decode');
  const answers: [string, ReplayAnalysisState][] = [];
  for (const m of moments.moments) for (const depth of PERSONAL_DEPTHS) {
    const answer = await client.momentAnalysis(wire.replayId, wire.versionId, m.ordinal, depth);
    if (answer.kind !== 'ANSWERED') throw new Error(`analysis ${m.ordinal} ${depth}: ${answer.kind}`);
    const a = answer.analysis;
    answers.push([`${m.ordinal} ${depth}`, a.outcome === 'NOT_ANALYZED' ? { status: 'NOT_ANALYZED' } : { status: 'AVAILABLE', analysis: a } as ReplayAnalysisState]);
  }
  return { version: version.version, moments: moments.moments, answers };
}

describe('MAP-RECOVERY-01 · the Replay world builds its stages once, not on every answer', () => {
  it('builds nothing while any read is pending, then each answered moment once — answers arriving in any order', async () => {
    const { version, moments, answers } = await decode(60);
    const held = new Map<string, ReplayAnalysisState>();
    const analysisOf = (o: number, d: string) => held.get(`${o} ${d}`) ?? null;
    const sessionId = replayViewpointKey(version);
    // The controller's order: moment by moment, then the late answer of the FIRST moment's last depth (a slow request).
    const late = answers.findIndex(([key]) => key === `2 ${PERSONAL_DEPTHS.at(-1)}`);
    const order = [...answers.slice(0, late), ...answers.slice(late + 1), answers[late]!];
    disclosures = 0;
    for (const [i, [key, state]] of order.entries()) {
      held.set(key, state);
      const stages = replayWorldStages(version, moments, sessionId, true, analysisOf as never);
      if (i < order.length - 1) expect(stages).toBeNull();
      else expect(stages?.size).toBe(moments.length);
    }
    // One disclosure per answered (analysed) moment and depth: the work of building once, not once per answer.
    const analysed = moments.filter((m) => m.analysisState !== 'ABSENT').length;
    expect(disclosures).toBe(analysed * PERSONAL_DEPTHS.length);
  });

  it('the stages are exactly the per-moment builder\'s (nothing dropped, nothing added)', async () => {
    const { version, moments, answers } = await decode(12);
    const held = new Map(answers);
    const analysisOf = (o: number, d: string) => held.get(`${o} ${d}`) ?? null;
    const sessionId = replayViewpointKey(version);
    const stages = replayWorldStages(version, moments, sessionId, false, analysisOf as never)!;
    for (const m of moments) {
      const read = replayMomentScenes(version, m, sessionId, false, analysisOf as never);
      if (read.status !== 'READY') throw new Error(`moment ${m.ordinal}: ${read.status}`);
      expect(stages.get(m.ordinal)).toEqual(read.stage);
    }
  });
});
