import { ServiceUnavailableException } from '@nestjs/common';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { HistoricalSemanticDepth } from '@andeel/runtime';
import { ReplayRepository } from './replay.repository';
import { ReplayService } from './replay.service';

// S7-04 - the second link of the production player's truth chain: the rows the 0169 wrappers answered on a real
// PostgreSQL database for one Replay's whole lifecycle journey (`database/replay-composite-proof-world.mjs --player`,
// captured in `tests/fixtures/s7-04-replay-player/rows.json`) are passed through the REAL ReplayService, step by step,
// with the exact arguments each wrapper was called with. What it answers is exactly the HTTP the player's journey proofs
// serve to the production mobile clients (`apps/mobile/src/replay-player/__fixtures__/replay-player-wire.json`, inside
// the mobile build inputs). Nothing is drawn by hand on the way: a row the service would refuse is recorded as the 503
// the controller answers with.
//
// Regenerate the wire after a fresh capture with `S704_WRITE_WIRE=1 npx jest src/replay/replay-player-proof.spec.ts`.
//
// RE-ANCHORED by REPLAY-RECOVERY-01 (0209 section 7b; the Product Owner's architectural clarification, 2026-12-01: one
// engine, no competing path, no fallback to a mandatory draft). The capture records the S7-04 step-by-step lifecycle
// (draft, preview, finalize, reopen), which is RETIRED: no route serves it and no application role may execute it, so the
// wire serves none of those steps. What this proof keeps is backward compatibility: every Replay that lifecycle made -
// a draft, a previewed one, a finalized one, one reopened after finalizing - is still read, listed and viewed through the
// real service, exactly as the database answered. What the player is reached by NOW is captured too: the one open act
// (`open`, its retry under the same id) and the reads that follow it, served as `POST /replay/open` and its reads.

const FIXTURE = join(__dirname, '..', '..', '..', '..', 'tests', 'fixtures', 's7-04-replay-player');
const WIRE = join(__dirname, '..', '..', '..', 'mobile', 'src', 'replay-player', '__fixtures__', 'replay-player-wire.json');
const DEPTHS: readonly HistoricalSemanticDepth[] = ['WORLD', 'THREAD', 'SESSION', 'ANALYTICAL_OBJECT', 'SOURCE_PROVENANCE'];
const TOKEN = 'the-human-s-own-verified-token';

type Row = Record<string, unknown>;
interface CapturedStep {
  readonly fn: string;
  readonly args: readonly unknown[];
  readonly rows: Row[];
}
interface CapturedScene {
  readonly replayId: string;
  readonly versionId: string;
  readonly version: Row[];
  readonly moments: Row[];
  readonly analysis: Record<string, Row[]>;
}
interface Capture {
  readonly steps: Record<string, CapturedStep>;
  readonly scenes: Record<string, CapturedScene>;
  readonly provenance: Record<string, string>;
}
interface WireStep {
  readonly request: { readonly method: 'GET' | 'POST'; readonly path: string; readonly body?: Record<string, unknown> };
  readonly status: number;
  readonly body: unknown;
}

const capture = JSON.parse(readFileSync(join(FIXTURE, 'rows.json'), 'utf8')) as Capture;
const text = (value: unknown) => String(value);

/** A repository whose ONE method answers exactly what the database answered, and only for exactly those arguments. */
function repositoryFor(step: CapturedStep): ReplayRepository {
  // Captured through 0209's V1 (whole: a null call, first and last). Since 0342 the service names the parts, and V1 is V2 with one
  // part; the whole conversation names none either way.
  const answering = (method: string, expected: readonly unknown[]) => async (_token: string, ...args: unknown[]) => {
    expect({ method, args }).toEqual({ method, args: expected });
    return step.rows;
  };
  const refuse = (method: string) => async () => {
    throw new Error(`${method} was not part of this step (${step.fn})`);
  };
  const methods = ['capability', 'conversationReplays', 'open', 'replay', 'version', 'moments', 'momentAnalysis'];
  const repository = Object.fromEntries(methods.map((method) => [method, refuse(method)])) as Record<string, unknown>;
  const name = {
    'public.read_my_replay_capability_v1': 'capability',
    'public.list_my_conversation_replays_v1': 'conversationReplays',
    'public.open_my_replay_selection_v1': 'open',
    'public.read_my_replay_v1': 'replay',
    'public.read_my_replay_version_v1': 'version',
  }[step.fn];
  if (name === undefined) throw new Error(`an unmapped step: ${step.fn}`);
  repository[name] = answering(name, name === 'open' ? [...step.args.slice(0, 3), null] : step.args);
  return repository as unknown as ReplayRepository;
}

/** The retired step-by-step commands (0209 section 7b): captured history, served by no route. */
const RETIRED = new Set(['public.create_my_replay_draft_v1', 'public.revise_my_replay_draft_v1', 'public.prepare_my_replay_preview_v1',
  'public.finalize_my_replay_version_v1', 'public.reopen_my_replay_for_revision_v1']);

/** One step, through the real service, as the HTTP exchange the controller would answer it with. */
async function wireStep(step: CapturedStep): Promise<WireStep> {
  const service = new ReplayService(repositoryFor(step));
  const [a, b] = step.args;
  let request: WireStep['request'];
  let call: () => Promise<unknown>;
  switch (step.fn) {
    case 'public.read_my_replay_capability_v1':
      request = { method: 'GET', path: '/replay/capability' };
      call = () => service.capability(TOKEN);
      break;
    case 'public.list_my_conversation_replays_v1':
      request = { method: 'GET', path: `/replay/conversations/${text(a)}` };
      call = () => service.conversationReplays(TOKEN, text(a));
      break;
    case 'public.open_my_replay_selection_v1': {
      // The whole conversation: the command and the conversation, nothing else (no call, no turns).
      const sent = { commandId: text(a), sessionId: text(b) };
      request = { method: 'POST', path: '/replay/open', body: sent };
      call = () => service.open(TOKEN, sent);
      break;
    }
    case 'public.read_my_replay_v1':
      request = { method: 'GET', path: `/replay/${text(a)}` };
      call = () => service.replay(TOKEN, text(a));
      break;
    case 'public.read_my_replay_version_v1':
      request = { method: 'GET', path: `/replay/${text(a)}/versions/${text(b)}` };
      call = () => service.version(TOKEN, text(a), text(b));
      break;
    default:
      throw new Error(`an unmapped step: ${step.fn}`);
  }
  try {
    return { request, status: 200, body: await call() };
  } catch (error) {
    // The controller answers a refused row as a 503 with nothing of the database's answer in it.
    if (error instanceof ServiceUnavailableException) return { request, status: 503, body: { outcome: 'UNAVAILABLE' } };
    throw error;
  }
}

function sceneRepository(scene: CapturedScene): ReplayRepository {
  const mine = (replayId: string, versionId: string) => replayId === scene.replayId && versionId === scene.versionId;
  return {
    version: async (_token: string, replayId: string, versionId: string) => (mine(replayId, versionId) ? scene.version : []),
    moments: async (_token: string, replayId: string, versionId: string) => (mine(replayId, versionId) ? scene.moments : []),
    momentAnalysis: async (_token: string, replayId: string, versionId: string, ordinal: number) =>
      (mine(replayId, versionId) ? scene.analysis[String(ordinal)] ?? [] : []),
  } as unknown as ReplayRepository;
}

async function wireScene(scene: CapturedScene) {
  const service = new ReplayService(sceneRepository(scene));
  const analysis: Record<string, Record<string, unknown>> = {};
  for (const ordinal of Object.keys(scene.analysis)) {
    analysis[ordinal] = {};
    for (const depth of DEPTHS) analysis[ordinal][depth] = await service.momentAnalysis(TOKEN, scene.replayId, scene.versionId, ordinal, depth);
  }
  return {
    replayId: scene.replayId,
    versionId: scene.versionId,
    version: await service.version(TOKEN, scene.replayId, scene.versionId),
    moments: await service.moments(TOKEN, scene.replayId, scene.versionId),
    analysis,
  };
}

async function buildWire() {
  const steps: Record<string, WireStep> = {};
  for (const [label, step] of Object.entries(capture.steps)) if (!RETIRED.has(step.fn)) steps[label] = await wireStep(step);
  const scenes: Record<string, unknown> = {};
  for (const [name, scene] of Object.entries(capture.scenes)) scenes[name] = await wireScene(scene);
  return { provenance: { ...capture.provenance, mappedBy: 'apps/api/src/replay/replay.service.ts (ReplayService; S7-01, with the S7-04 G-1 list decoding)' }, steps, scenes };
}

describe('S7-04 - the captured lifecycle journey through the real ReplayService', () => {
  let wire: Awaited<ReturnType<typeof buildWire>>;
  beforeAll(async () => {
    wire = await buildWire();
    if (process.env.S704_WRITE_WIRE === '1') writeFileSync(WIRE, `${JSON.stringify(wire, null, 2)}\n`);
  });
  const body = (label: string) => wire.steps[label].body as Record<string, unknown>;

  it('answers exactly the wire the player journey proofs serve', () => {
    expect(JSON.parse(readFileSync(WIRE, 'utf8'))).toEqual(JSON.parse(JSON.stringify(wire)));
  });

  it('S7-05 F-2: no answer carries a Session — every Reading the database answered is canonical, and leaves as its class', () => {
    const captured = JSON.stringify(capture.scenes).match(/"scope":"[^"]*"/gu) ?? [];
    expect(captured.length).toBeGreaterThan(0);
    for (const scope of captured) expect(scope).toMatch(/^"scope":"CONVERSATION_SESSION:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"$/u);
    const answers = JSON.stringify([Object.values(wire.steps).map((step) => step.body), wire.scenes]);
    // Each Reading is served at every depth that discloses it (ANALYTICAL_OBJECT and below), always as the class.
    const scopes = answers.match(/"scope":"[^"]*"/gu) ?? [];
    expect(scopes.length).toBeGreaterThanOrEqual(captured.length);
    expect(new Set(scopes)).toEqual(new Set(['"scope":"CONVERSATION_SESSION"']));
    // The conversation's Session reaches the API only in what the client itself sends (the list path, the draft body).
    for (const session of new Set(captured.map((scope) => scope.slice('"scope":"CONVERSATION_SESSION:'.length, -1)))) expect(answers).not.toContain(session);
  });

  it('REPLAY-RECOVERY-01: the retired step-by-step commands are captured history only - the wire serves none of them', () => {
    const retired = Object.entries(capture.steps).filter(([, step]) => RETIRED.has(step.fn)).map(([label]) => label);
    expect(retired.length).toBeGreaterThan(10);
    for (const label of retired) expect(wire.steps).not.toHaveProperty(label);
    for (const step of Object.values(wire.steps)) {
      expect(step.request.path).not.toMatch(/\/(drafts|revisions|preview|finalize|reopen)$/u);
      // The one command the wire serves is the open act.
      if (step.request.method !== 'GET') expect(step.request).toMatchObject({ method: 'POST', path: '/replay/open' });
    }
  });

  it('REPLAY-RECOVERY-01: the one open act opens the whole conversation FINALIZED at once; a retry under the same id is the same Replay', () => {
    const opened = capture.steps.open.rows[0] as { replay_id: string; replay_version_id: string; moment_count: number };
    expect(wire.steps.open).toEqual({
      request: { method: 'POST', path: '/replay/open', body: { commandId: capture.steps.open.args[0], sessionId: capture.steps.open.args[1] } },
      status: 200,
      body: { outcome: 'OPENED', replayId: opened.replay_id, versionId: opened.replay_version_id, momentCount: opened.moment_count, coverageClass: 'FULL_SOURCE' },
    });
    expect(wire.steps.openRetry.request).toEqual(wire.steps.open.request);
    expect(wire.steps.openRetry.body).toEqual(wire.steps.open.body);
    // What the player reads next: the Replay, FINALIZED, its current version the one opened, viewable.
    expect(body('readOpened')).toMatchObject({ outcome: 'FOUND', replayId: opened.replay_id, lifecycle: 'FINALIZED',
      currentVersion: { versionId: opened.replay_version_id, finalized: true } });
    const scene = wire.scenes.opened as { version: { viewing: unknown; momentCount: number }; moments: { moments: unknown[] } };
    expect(scene.version).toMatchObject({ viewing: { state: 'VIEWABLE' }, momentCount: opened.moment_count });
    // Every message, the open Live Head's included: nothing is cut for the analysis it has not reached.
    expect(scene.moments.moments).toHaveLength(opened.moment_count);
  });

  it('backward compatibility: every Replay the retired lifecycle made is still read, exactly as the database keeps it', () => {
    const previewed = capture.steps.preview.rows[0] as { replay_id: string; replay_version_id: string };
    expect(body('readDraft')).toMatchObject({ outcome: 'FOUND', lifecycle: 'DRAFT', currentVersion: null });
    expect(body('readPreview')).toMatchObject({ lifecycle: 'PREVIEW_READY', currentVersion: { versionId: previewed.replay_version_id, revision: 1, finalized: false } });
    expect(body('readFinalized')).toMatchObject({ lifecycle: 'FINALIZED', currentVersion: { versionId: previewed.replay_version_id, finalized: true } });
    expect(body('versionFinalized')).toMatchObject({ isCurrent: true, finalized: true, viewing: { state: 'VIEWABLE' } });
    // Reopened after finalizing: the finalized version stays the current one shown, viewable; a later version does not
    // take the earlier finalized one away.
    expect(body('readAfterReopen')).toMatchObject({ lifecycle: 'DRAFT', currentVersion: { versionId: previewed.replay_version_id, finalized: true } });
    expect(body('versionAfterReopen')).toMatchObject({ isCurrent: true, finalized: true, viewing: { state: 'VIEWABLE' } });
    expect(body('versionFirstAfterSecond')).toMatchObject({ isCurrent: false, finalized: true, viewing: { state: 'VIEWABLE' } });
    // Left PREVIEW_READY by a refused finalize, and over the open Live Head: still read, never lost.
    expect(body('readSourceAfterRefusal')).toMatchObject({ lifecycle: 'PREVIEW_READY' });
    expect(body('readAnalysisAfterRefusal')).toMatchObject({ lifecycle: 'PREVIEW_READY', currentVersion: { finalized: false } });
    expect(body('readOpenHead')).toMatchObject({ lifecycle: 'PREVIEW_READY', currentVersion: { finalized: false } });
  });

  it('a source changed while a version is viewed withdraws it: no text, and every moment analysis NOT_VIEWABLE', () => {
    const withdrawn = wire.scenes.sourceWithdrawn as { version: { viewing: unknown }; moments: { moments: { text: string | null }[] }; analysis: Record<string, Record<string, { outcome: string }>> };
    expect(withdrawn.version.viewing).toMatchObject({ state: 'NOT_VIEWABLE', sourceLayer: 'NOT_DEREFERENCEABLE' });
    expect(withdrawn.moments.moments.every((moment) => moment.text === null)).toBe(true);
    expect(withdrawn.analysis['2'].WORLD.outcome).toBe('NOT_VIEWABLE');
  });

  // S7-04 G-1 (record §5, corrected): the 0169 list wrapper answers `current_version_finalized = false` beside a null
  // version (an EXISTS is never null). The summary decoder reads exactly that as "no version yet", so a fresh draft is
  // listed with the wire's own null; before the correction the whole list failed closed (503).
  it('G-1: the conversation list lists a fresh draft with no version, in each lifecycle after it as well', () => {
    expect(capture.steps.listDraft.rows).toEqual([expect.objectContaining({ current_replay_version_id: null, current_version_finalized: false })]);
    expect(wire.steps.listDraft).toMatchObject({ status: 200, body: { replays: [
      { replayId: capture.steps.listDraft.rows[0].replay_id, lifecycle: 'DRAFT', currentVersionId: null, currentVersionFinalized: null }] } });
    expect(wire.steps.listBefore).toMatchObject({ status: 200, body: { replays: [] } });
    expect(wire.steps.listAfterReopen).toMatchObject({ status: 200, body: { replays: [{ lifecycle: 'DRAFT', currentVersionFinalized: true }] } });
    // The Replay read itself carries null there, and is read.
    expect(wire.steps.readDraft).toMatchObject({ status: 200, body: { outcome: 'FOUND', currentVersion: null } });
    expect(wire.steps.listPreview).toMatchObject({ status: 200, body: { replays: [{ lifecycle: 'PREVIEW_READY', currentVersionFinalized: false }] } });
    expect(wire.steps.listFinalized).toMatchObject({ status: 200, body: { replays: [{ lifecycle: 'FINALIZED', currentVersionFinalized: true }] } });
  });
});
