/**
 * @jest-environment node
 */
// R3 WP2 (AM-05) — the Replay and its video draw what they drew. Everything the Replay's world and the exported video are made of (each moment's stage, the
// guided camera's segments on both views, what each exported frame shows, the call's attention over a stage) and a crowded world of the same drawing engine
// are pinned to the values recorded BEFORE the live map's work (commit 7ed0e414). `R3_WP2_RECORD=1` records them; nothing else may.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';

import { PERSONAL_DEPTHS } from '../../cosmos/core/adapters';
import { compileStage, type Entity } from '../../cosmos/core/stage';
import type { ReplayAnalysisState } from '../../replay-composite/composite-controller';
import { replayViewpointKey } from '../../replay-composite/projection-adapter';
import { replayWireClient } from '../../replay-composite/__fixtures__/replay-wire';
import { healthyLongHistory, syntheticReplayWire } from '../../replay-export/__fixtures__/map-recovery-01-replay-wire';
import { STAGES, sceneOf } from '../__fixtures__/synthetic-history';
import { buildReplayCameraPlan, guidedReplayClosing } from '../camera-plan';
import { replayExportSchedule } from '../export-schedule';
import { replayWorldStages } from '../history';
import { replayAttentionStage } from '../stages';
import { buildReplayCosmosTimeline, type ReplayCosmosMomentInput } from '../timeline';

const GOLDEN = join(__dirname, '__golden__', 'r3-wp2-replay-pins.golden.json');
/** Numbers to a millionth: the drawing, not the last bit of a platform's cosine. */
const sha = (value: unknown): string => createHash('sha256').update(JSON.stringify(value, (_k, v: unknown) =>
  (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v instanceof Map ? [...v] : v instanceof Set ? [...v] : v))).digest('hex');

const moments = (count: number, every: number, at: (ordinal: number) => number): ReplayCosmosMomentInput[] => Array.from({ length: count }, (_, i) => ({
  ordinal: i + 1, tc: i + 1, windowStartMs: i * every, windowEndMs: (i + 1) * every, completeAtMs: (i + 1) * every, availability: { kind: 'RECORDED' as const, atMs: at(i + 1) } }));
const timelineOf = (input: ReplayCosmosMomentInput[]) => {
  const built = buildReplayCosmosTimeline(input, { kind: 'FULL' }, { fps: 30, mode: 'CERTIFIED' });
  if (!built.ok) throw new Error(built.reason);
  return built.timeline;
};

async function longReplay() {
  (globalThis as { TextDecoder?: unknown }).TextDecoder = TextDecoder;
  const wire = syntheticReplayWire(healthyLongHistory(40)); const client = replayWireClient(wire);
  const version = await client.version(wire.replayId, wire.versionId); const said = await client.moments(wire.replayId, wire.versionId);
  if (version.kind !== 'FOUND' || said.kind !== 'FOUND') throw new Error('the synthetic wire must decode');
  const held = new Map<string, ReplayAnalysisState>();
  for (const m of said.moments) for (const depth of PERSONAL_DEPTHS) {
    const answer = await client.momentAnalysis(wire.replayId, wire.versionId, m.ordinal, depth);
    if (answer.kind !== 'ANSWERED') throw new Error('answered');
    held.set(`${m.ordinal} ${depth}`, answer.analysis.outcome === 'NOT_ANALYZED' ? { status: 'NOT_ANALYZED' } : { status: 'AVAILABLE', analysis: answer.analysis } as ReplayAnalysisState);
  }
  return (rtl: boolean) => replayWorldStages(version.version, said.moments, replayViewpointKey(version.version), rtl, ((o: number, d: string) => held.get(`${o} ${d}`) ?? null) as never)!;
}

/** A crowded Personal world: 600 topics with Readings and long relations. */
function crowded() {
  const entities: Entity[] = [];
  for (let i = 0; i < 600; i += 1) {
    const x = (i % 25) * 52 + ((i * 7919) % 31); const y = Math.floor(i / 25) * 52 + ((i * 104729) % 29);
    entities.push({ id: `THREAD:t${i}`, kind: 'THREAD', x, y, dye: (i % 8) as Entity['dye'], label: `موضوع ${i}`, fromRung: 0 });
    for (let r = 0; r < i % 4; r += 1) entities.push({ id: `READING:r${i}-${r}@b${i}-${r}`, kind: 'READING', x, y, dye: (i % 8) as Entity['dye'], label: null, hostId: `THREAD:t${i}`, ordinal: r, solid: r % 2 === 0, fromRung: 1 });
  }
  const ties = Array.from({ length: 300 }, (_, i) => ({ a: `THREAD:t${i}`, b: `THREAD:t${(i * 37 + 11) % 600}` })).filter((t) => t.a !== t.b);
  return compileStage({ world: 'PERSONAL', rungs: 5, entities, ties, focusId: 'THREAD:t300', rtl: true });
}

it('the Replay, its camera, its video frames and a crowded world are exactly as before R3 WP2', async () => {
  const stagesOf = await longReplay();
  const [ar, en] = [stagesOf(true), stagesOf(false)];
  const long = guidedReplayClosing(timelineOf(moments(40, 4000, (o) => (o < 30 ? (o - 1) * 4000 + 4500 : 160_000))), ar);
  const scene = sceneOf(guidedReplayClosing(timelineOf(moments(6, 4000, (o) => (o <= 2 ? (o - 1) * 4000 + 4500 : 24_000))), STAGES));
  const marks = [{ subjectKey: 'a', label: 'أحمد', entityId: null, confidence: 'HIGH' as const }, { subjectKey: 'b', label: 'العمل', entityId: null, confidence: 'LOW' as const }];
  const produced = {
    stagesAr: sha([...ar]), stagesEn: sha([...en]), digests: sha([...ar.values()].map((s) => s.list.digest)),
    planVideo: sha(buildReplayCameraPlan(long, ar, { width: 360, height: 640 })), planPhone: sha(buildReplayCameraPlan(long, ar, { width: 412, height: 915 })), closing: sha(long.closingTimesMs ?? null),
    videoFrames: sha([...replayExportSchedule(scene)]), attention: sha(replayAttentionStage(ar.get(30)!, marks, true, { id: 'v', x: 10, y: 20, fromRung: 1 }).list),
    crowded: sha(crowded()),
  };
  if (process.env.R3_WP2_RECORD === '1') { mkdirSync(join(__dirname, '__golden__'), { recursive: true }); writeFileSync(GOLDEN, `${JSON.stringify(produced, null, 1)}\n`); }
  expect(existsSync(GOLDEN)).toBe(true);
  expect(produced).toEqual(JSON.parse(readFileSync(GOLDEN, 'utf8')));
});
