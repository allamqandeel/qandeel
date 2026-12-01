import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { HistoricalSemanticDepth } from '@qandeel/runtime';
import { ReplayRepository } from './replay.repository';
import { ReplayService } from './replay.service';

// S7-03 - the second link of the composite proof's truth chain: the raw rows the 0169 wrappers answered on a real
// PostgreSQL database (`database/replay-composite-proof-world.mjs`, captured in `tests/fixtures/s7-03-replay-history/
// rows.json`) are passed through the REAL ReplayService, and what it answers is exactly the wire the composite proof
// renders (`apps/mobile/src/replay-composite/__fixtures__/replay-wire.json`, inside the mobile build inputs). Nothing is drawn by hand on the way: a row the service would refuse fails here.
//
// Regenerate the wire after a fresh capture with `S703_WRITE_WIRE=1 npx jest src/replay/replay-history-proof.spec.ts`.

const FIXTURE = join(__dirname, '..', '..', '..', '..', 'tests', 'fixtures', 's7-03-replay-history');
const WIRE = join(__dirname, '..', '..', '..', 'mobile', 'src', 'replay-composite', '__fixtures__', 'replay-wire.json');
const DEPTHS: readonly HistoricalSemanticDepth[] = ['WORLD', 'THREAD', 'SESSION', 'ANALYTICAL_OBJECT', 'SOURCE_PROVENANCE'];
const TOKEN = 'the-human-s-own-verified-token';

type Row = Record<string, unknown>;
interface CapturedScene {
  readonly replayId: string;
  readonly versionId: string;
  readonly version: Row[];
  readonly moments: Row[];
  readonly analysis: Record<string, Row[]>;
}
interface Capture {
  readonly scenes: Record<string, CapturedScene>;
  readonly commands: Record<string, Row>;
  readonly canonicalThreadsAtTc: Record<string, string[]>;
  readonly provenance: Record<string, string>;
}

const capture = JSON.parse(readFileSync(join(FIXTURE, 'rows.json'), 'utf8')) as Capture;

/** The repository, answering exactly what the database answered for each scene, and nothing else. */
function repositoryOf(scene: CapturedScene): ReplayRepository {
  const mine = (replayId: string, versionId: string) => replayId === scene.replayId && versionId === scene.versionId;
  return {
    version: async (_token: string, replayId: string, versionId: string) => (mine(replayId, versionId) ? scene.version : []),
    moments: async (_token: string, replayId: string, versionId: string) => (mine(replayId, versionId) ? scene.moments : []),
    momentAnalysis: async (_token: string, replayId: string, versionId: string, ordinal: number) =>
      (mine(replayId, versionId) ? scene.analysis[String(ordinal)] ?? [] : []),
  } as unknown as ReplayRepository;
}

async function wireOf(name: string, scene: CapturedScene) {
  const service = new ReplayService(repositoryOf(scene));
  const analysis: Record<string, Record<string, unknown>> = {};
  for (const ordinal of Object.keys(scene.analysis)) {
    analysis[ordinal] = {};
    for (const depth of DEPTHS) analysis[ordinal][depth] = await service.momentAnalysis(TOKEN, scene.replayId, scene.versionId, ordinal, depth);
  }
  return {
    scene: name,
    replayId: scene.replayId,
    versionId: scene.versionId,
    version: await service.version(TOKEN, scene.replayId, scene.versionId),
    moments: await service.moments(TOKEN, scene.replayId, scene.versionId),
    analysis,
  };
}

async function buildWire() {
  const scenes: Record<string, unknown> = {};
  for (const [name, scene] of Object.entries(capture.scenes)) scenes[name] = await wireOf(name, scene);
  return {
    provenance: { ...capture.provenance, mappedBy: 'apps/api/src/replay/replay.service.ts (ReplayService), unchanged' },
    scenes,
  };
}

describe('S7-03 - the captured real-path history through the real ReplayService', () => {
  let wire: Awaited<ReturnType<typeof buildWire>>;
  beforeAll(async () => {
    wire = await buildWire();
    if (process.env.S703_WRITE_WIRE === '1') writeFileSync(WIRE, `${JSON.stringify(wire, null, 2)}\n`);
  });

  it('answers exactly the wire the composite proof renders', () => {
    expect(JSON.parse(readFileSync(WIRE, 'utf8'))).toEqual(JSON.parse(JSON.stringify(wire)));
  });

  // REPLAY-RECOVERY-01 (0209): a HELD moment's analysis is the sealed one it holds, at that position - never hindsight.
  it('every moment analysis is at its own moment: the same ordinal and the same Session Position (a held one at the position it holds)', () => {
    for (const scene of Object.values(wire.scenes) as { moments: { outcome: string; moments?: { ordinal: number; tc: number | null; analysisState: string; analysisTc: number | null }[] }; analysis: Record<string, Record<string, { ordinal?: number; tc?: number | null }>> }[]) {
      const moments = scene.moments.moments ?? [];
      for (const [ordinal, byDepth] of Object.entries(scene.analysis)) {
        const moment = moments.find((entry) => entry.ordinal === Number(ordinal));
        for (const answer of Object.values(byDepth)) {
          expect(answer.ordinal).toBe(Number(ordinal));
          if (moment !== undefined) expect(answer.tc).toBe(moment.analysisState === 'HELD' ? moment.analysisTc : moment.tc);
        }
      }
    }
  });

  it('the Threads of every main moment are exactly the canonical K(TC) Threads at that moment (no hindsight)', () => {
    const main = wire.scenes.main as { moments: { moments: { ordinal: number; tc: number }[] }; analysis: Record<string, Record<string, { world: { threads: { id: string }[] } }>> };
    for (const moment of main.moments.moments) {
      const known = main.analysis[String(moment.ordinal)].WORLD.world.threads.map((thread) => thread.id).sort();
      expect(known).toEqual(capture.canonicalThreadsAtTc[String(moment.tc)]);
    }
  });

  it('S7-05 F-2: every Reading the real database answered has the canonical scope, and the wire carries its class and no Session', () => {
    // What PostgreSQL answered: each Reading's scope is exactly `CONVERSATION_SESSION:<uuid>` (0029 / 0033's one form).
    const captured = JSON.stringify(capture.scenes).match(/"scope":"[^"]*"/gu) ?? [];
    expect(captured.length).toBeGreaterThan(0);
    for (const scope of captured) expect(scope).toMatch(/^"scope":"CONVERSATION_SESSION:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"$/u);
    // What the API served: the class, once per Reading, and no Session id anywhere in an answer.
    const served = JSON.stringify(wire);
    // Each Reading is served at every depth that discloses it (ANALYTICAL_OBJECT and below), always as the class.
    const scopes = served.match(/"scope":"[^"]*"/gu) ?? [];
    expect(scopes.length).toBeGreaterThanOrEqual(captured.length);
    expect(new Set(scopes)).toEqual(new Set(['"scope":"CONVERSATION_SESSION"']));
    for (const session of new Set(captured.map((scope) => scope.slice('"scope":"CONVERSATION_SESSION:'.length, -1)))) expect(served).not.toContain(session);
  });

  it('the bounded states are the real path\'s own answers', () => {
    const scenes = wire.scenes as Record<string, { version: { outcome: string; viewing?: unknown }; moments: { moments: { text: string | null }[] }; analysis: Record<string, Record<string, { outcome: string }>> }>;
    expect(scenes.notViewable.version.viewing).toEqual({ state: 'NOT_VIEWABLE', notViewableClass: 'SOURCE_NOT_CURRENTLY_AVAILABLE',
      sourceLayer: 'NOT_DEREFERENCEABLE', analyticalLayer: 'SEALED_HISTORICAL_EVIDENCE' });
    expect(scenes.notViewable.moments.moments.every((moment) => moment.text === null)).toBe(true);
    expect(scenes.notViewable.analysis['1'].WORLD.outcome).toBe('NOT_VIEWABLE');
    expect(scenes.analysisMoved.analysis['1'].WORLD.outcome).toBe('AVAILABLE');
    expect(scenes.analysisMoved.analysis['2'].WORLD.outcome).toBe('ANALYSIS_NOT_CURRENTLY_AVAILABLE');
    // REPLAY-RECOVERY-01 (0209; the Product Owner's D-02 / D-03): the open Live Head is no longer refused; the legacy unit
    // path over an uncovered conversation still has no analysis to bind. RE-ANCHORED by REPLAY-RECOVERY-01 (0209 section
    // 7b; the Product Owner's architectural clarification, 2026-12-01): the step-by-step preview is retired - no route
    // serves it - so these are the database's own captured answers, and the wire carries no preview.
    expect(capture.commands.openHeadPreview).toMatchObject({ outcome: 'PREVIEW_READY', moment_count: 7 });
    expect(capture.commands.legacyPreview).toMatchObject({ outcome: 'ANALYSIS_UNAVAILABLE' });
    expect(wire).not.toHaveProperty('preview');
  });

  it('REPLAY-RECOVERY-01: the one open act serves every message, each with the analysis it honestly has', () => {
    type Scene = { version: { outcome: string; firstTc?: number | null; lastTc?: number | null; renderContract?: { schema: string } };
      moments: { moments: { ordinal: number; tc: number | null; sourceRole: string; analysisState: string; analysisTc: number | null; text: string | null }[] };
      analysis: Record<string, Record<string, { outcome: string; tc?: number | null; world?: unknown }>> };
    const scenes = wire.scenes as Record<string, Scene>;
    // The whole conversation, its open Live Head included: every message in the order it happened, the newest HELD at
    // the sealed SP6, each served with its own text and its analysis.
    const opened = scenes.opened;
    expect(opened.version).toMatchObject({ outcome: 'FOUND', firstTc: 3, lastTc: 7, renderContract: { schema: 'QANDEEL_REPLAY_RENDER_CONTRACT_V2' } });
    expect(opened.moments.moments.map((m) => [m.ordinal, m.sourceRole, m.tc, m.analysisState, m.analysisTc])).toEqual([
      [1, 'USER', 3, 'OWN', 3], [2, 'ASSISTANT', 5, 'OWN', 5], [3, 'USER', 6, 'OWN', 6], [4, 'ASSISTANT', 7, 'HELD', 6]]);
    expect(opened.moments.moments.every((m) => typeof m.text === 'string' && m.text.length > 0)).toBe(true);
    for (const ordinal of ['1', '2', '3', '4']) expect(opened.analysis[ordinal].WORLD.outcome).toBe('AVAILABLE');
    expect(opened.analysis['4'].WORLD.tc).toBe(6);
    // A conversation whose analysis never committed opens too: its message, its own text, no analysis claimed.
    const unanalyzed = scenes.unanalyzed;
    expect(unanalyzed.moments.moments.map((m) => [m.ordinal, m.analysisState, m.analysisTc])).toEqual([[1, 'ABSENT', null]]);
    expect(unanalyzed.moments.moments[0].text).toEqual(expect.any(String));
    for (const answer of Object.values(unanalyzed.analysis['1'])) expect(answer).toEqual({ outcome: 'NOT_ANALYZED', ordinal: 1, tc: unanalyzed.moments.moments[0].tc });
  });
});
