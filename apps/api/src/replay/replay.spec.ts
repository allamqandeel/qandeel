import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { DataApiError, type SupabaseDataApiService } from '../conversation/supabase-data-api.service';
import { projectionRow, READING, SESSION as PROJECTION_SESSION, THREAD } from '../historical-projection/historical-projection.fixture.spec';
import { ReplayController } from './replay.controller';
import { ReplayModule } from './replay.module';
import { ReplayRepository } from './replay.repository';
import { ReplayService } from './replay.service';

// S7-01 - the API boundary of the Personal Replay (migration 0169): the exact request shapes, strict decoding of every
// row, the bounded refusal words passed on exactly and nothing else of the database's answer, no identity from the
// client, the moment analysis mapped and disclosed by the ONE T-03C mapper and depth law, and a module that imports no
// mobile, graphics, AI or distribution code.

const COMMAND = '11111111-1111-4111-8111-111111111111';
const SESSION = '22222222-2222-4222-8222-222222222222';
const REPLAY = '33333333-3333-4333-8333-333333333333';
const VERSION = '44444444-4444-4444-8444-444444444444';
const AT = '2026-10-19T09:40:19.123456+00:00';
const PACKAGE = '55555555-5555-4555-8555-555555555555';

const refusal = (keys: readonly string[], outcome: string) => Object.fromEntries(keys.map((key) => [key, key === 'outcome' ? outcome : null]));
const replayRow = (overrides: Record<string, unknown> = {}) => ({
  replay_id: REPLAY, replay_lifecycle: 'PREVIEW_READY', created_at: AT, draft_revision: 2, draft_coverage_class: 'SELECTED_EXCERPT', draft_selected_item_count: 2,
  draft_first_tc: 1, draft_last_tc: 2, draft_source_state: 'CURRENT', draft_updated_at: AT, current_replay_version_id: VERSION, current_replay_version_revision: 1,
  current_version_finalized: false, ...overrides,
});
// S8B-07 CP1-A (Product Owner S-2 option (a)): the fixture carries the real V1 render contract of 0102, value for value,
// because the version decoder now admits only the two approved contracts. The values it carried before could never be
// stored (0102's CHECKs refuse them); no assertion is weakened.
const POLICIES = {
  original_medium_policy: 'PRESERVE_ORIGINAL_MEDIUM_ONLY', source_text_policy: 'EXACT_SOURCE_TEXT', semantic_cut_policy: 'WHOLE_ITEM_ONLY_PROVEN_SAFE',
  temporal_discontinuity_policy: 'PERCEPTIBLE_DISCONTINUITY_REQUIRED', timing_integrity_policy: 'PRESENTATION_PACING_DECLARED',
  analytical_projection_policy: 'BOUND_HISTORICAL_PROJECTION_DIGEST', camera_emphasis_policy: 'EMPHASIS_WITHOUT_MEANING_CREATION',
  motion_policy: 'EXPLANATORY_MOTION_ONLY', caption_provenance_policy: 'DERIVED_CAPTION_DISTINCT_FROM_SOURCE',
  accessibility_parity_policy: 'EQUIVALENT_TRUTH_REQUIRED', reduced_motion_parity_policy: 'EQUIVALENT_TRUTH_REQUIRED',
  editorial_annotation_policy: 'NO_EDITORIAL_ANNOTATION',
};
const versionRow = (overrides: Record<string, unknown> = {}) => ({
  replay_id: REPLAY, replay_version_id: VERSION, replay_version_revision: 1, version_created_at: AT, is_current: true, finalized: false,
  coverage_class: 'SELECTED_EXCERPT', moment_count: 2, temporal_discontinuity_count: 0, first_tc: 1, last_tc: 2, render_contract_revision: 1,
  render_contract_schema: 'QANDEEL_REPLAY_RENDER_CONTRACT_V1', source_medium_class: 'ORIGINAL_TEXT_ONLY', ...POLICIES,
  source_layer: 'DEREFERENCEABLE', analytical_layer: 'SEALED_HISTORICAL_EVIDENCE', viewing_state: 'VIEWABLE', not_viewable_class: null, ...overrides,
});
// REPLAY-RECOVERY-01 (0209): the moments v2 row - 0169's own, plus the moment's analytical state and the sealed position
// it shows, and whether its original voice is no longer available. A row is its own sealed analysis (OWN, at its own
// position), typed, unless a test says otherwise.
const momentRow = (ordinal: number, overrides: Record<string, unknown> = {}) => ({
  selected_ordinal: ordinal, tc: ordinal, source_role: ordinal % 2 ? 'USER' : 'ASSISTANT', original_medium: 'ORIGINAL_TEXT', omitted_before: 0,
  source_text: `message ${ordinal}`, analysis_state: 'OWN', analysis_tc: 'tc' in overrides ? overrides.tc : ordinal, voice_unavailable: false,
  ...overrides,
});
const OPEN_KEYS = ['outcome', 'replay_id', 'replay_version_id', 'moment_count', 'coverage_class'];
const openedRow = (overrides: Record<string, unknown> = {}) => ({
  outcome: 'OPENED', replay_id: REPLAY, replay_version_id: VERSION, moment_count: 4, coverage_class: 'FULL_SOURCE', ...overrides,
});
const TURN_A = '66666666-6666-4666-8666-666666666666';
const TURN_B = '77777777-7777-4777-8777-777777777777';
const CALL = '88888888-8888-4888-8888-888888888888';
/**
 * The 0169 analysis object: the canonical V1 families at TC 2, without the header, the Moments or a Material's expiry.
 * 0169 reads `get_session_historical_projection_v1`, so its Threads carry no `name` / `origin` (the shared fixture is the V2
 * Personal row since COSMOS E-2 Slice A; PR #402 CI caught the Replay spec feeding it V2).
 */
const RELIED_AT_TC = { relianceAtTc: 'RELIED', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'NONE' } as const;
function analysisOf(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const { session_id: _s, live_head: _l, tc: _t, sealed: _x, revision: _r, moments: _m, ...families } = projectionRow();
  const materials = (families.materials as Record<string, unknown>[]).map(({ expiry: _e, ...material }) => material);
  const threads = (families.threads as Record<string, unknown>[]).map(({ name: _n, origin: _o, ...thread }) => thread);
  // 0169 reads V1: its Readings carry no `evidenceChange` (COSMOS E-2 0200 gates the Personal V2 row only). SEMANTIC-ZOOM-
  // RICHNESS-01 (0212 v4): each carries its reliance at TC instead (amendment H-1); here every Reading was relied on.
  const readings = (families.readings as Record<string, unknown>[]).map(({ evidenceChange: _c, ...reading }) => ({
    ...reading, ...RELIED_AT_TC }));
  return { ...families, threads, readings, materials, ...overrides };
}
/** REPLAY-DIST-01 M-3 (0208): the names the database resolved at TC, one per Thread of `analysisOf()`, in its order. */
const STOOD_NAME = { text: 'حديقتي الصغيرة', source: 'USER_ALIAS' };
function namesOf(name: Record<string, unknown> = STOOD_NAME): Record<string, unknown>[] {
  return (analysisOf().threads as { id: string }[]).map((thread) => ({ threadId: thread.id, name }));
}

describe('S7-01 - ReplayService', () => {
  let repository: Record<keyof ReplayRepository, jest.Mock>;
  let service: ReplayService;

  beforeEach(() => {
    repository = {
      capability: jest.fn().mockResolvedValue([{ creation_available: false }]),
      open: jest.fn().mockResolvedValue([openedRow()]),
      conversationReplays: jest.fn().mockResolvedValue([]),
      replay: jest.fn().mockResolvedValue([replayRow()]),
      version: jest.fn().mockResolvedValue([versionRow()]),
      moments: jest.fn().mockResolvedValue([momentRow(1), momentRow(2)]),
      momentAnalysis: jest.fn().mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: analysisOf(), thread_names: namesOf(), thread_relations: [] }]),
      videoAvailability: jest.fn().mockResolvedValue([{ create_available: false, share_available: false, publish_state: 'NOT_AVAILABLE' }]),
      prepareVideoPackage: jest.fn().mockResolvedValue([{ outcome: 'PREPARED', package_id: PACKAGE, destination_action: 'DOWNLOAD' }]),
      publishVideo: jest.fn().mockResolvedValue([{ outcome: 'PUBLISHED', package_id: PACKAGE }]),
      unpublishVideo: jest.fn().mockResolvedValue([{ outcome: 'UNPUBLISHED', package_id: PACKAGE }]),
    } as unknown as Record<keyof ReplayRepository, jest.Mock>;
    service = new ReplayService(repository as unknown as ReplayRepository);
  });

  describe('capability', () => {
    it('answers the closed-by-default capability exactly', async () => {
      await expect(service.capability('token')).resolves.toEqual({ creationAvailable: false });
      expect(repository.capability).toHaveBeenCalledWith('token');
    });
    it.each([[[]], [[{ creation_available: 'yes' }]], [[{ creation_available: true, restriction_version: 3 }]]])('fails closed on %j', async (rows) => {
      repository.capability.mockResolvedValue(rows);
      await expect(service.capability('token')).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('commands', () => {
    // RE-ANCHORED by REPLAY-RECOVERY-01 (0209 section 7b; the Product Owner's architectural clarification, 2026-12-01: one
    // engine, no competing path, no fallback to a mandatory draft). The S7-01 step-by-step commands - draft, revise,
    // preview, finalize, reopen - are RETIRED: superseded by the one open act, gone from the service and the repository,
    // and executable by no application role. Their earlier tests asserted a path that no longer exists.
    it('the step-by-step commands are retired: the service and the repository offer the one open act and nothing like them', () => {
      for (const name of ['createDraft', 'reviseDraft', 'preparePreview', 'finalize', 'reopen']) {
        expect(Object.getOwnPropertyNames(ReplayService.prototype)).not.toContain(name);
        expect(Object.getOwnPropertyNames(ReplayRepository.prototype)).not.toContain(name);
        expect(Object.getOwnPropertyNames(ReplayController.prototype)).not.toContain(name);
      }
      expect(Object.getOwnPropertyNames(ReplayService.prototype)).toContain('open');
      const sources = ['replay.controller.ts', 'replay.service.ts', 'replay.repository.ts'].map((file) => readFileSync(join(__dirname, file), 'utf8')).join('\n');
      for (const retired of ['create_my_replay_draft_v1', 'revise_my_replay_draft_v1', 'prepare_my_replay_preview_v1',
        'finalize_my_replay_version_v1', 'reopen_my_replay_for_revision_v1', "@Post('drafts')", "@Post(':replayId/revisions')",
        "@Post(':replayId/preview')", "@Post(':replayId/finalize')", "@Post(':replayId/reopen')"]) {
        expect(sources).not.toContain(retired);
      }
    });

    describe('REPLAY-RECOVERY-01 - the one open act (0209 section 5)', () => {
      it('opens the whole conversation, a call, a part or one message, sending only the command, the conversation and what was named', async () => {
        await expect(service.open('token', { commandId: COMMAND.toUpperCase(), sessionId: SESSION })).resolves.toEqual({
          outcome: 'OPENED', replayId: REPLAY, versionId: VERSION, momentCount: 4, coverageClass: 'FULL_SOURCE' });
        expect(repository.open).toHaveBeenLastCalledWith('token', COMMAND, SESSION, null, null);
        await service.open('token', { commandId: COMMAND, sessionId: SESSION, callId: CALL.toUpperCase(), parts: null });
        expect(repository.open).toHaveBeenLastCalledWith('token', COMMAND, SESSION, CALL, null);
        await service.open('token', { commandId: COMMAND, sessionId: SESSION, parts: [{ firstTurnId: TURN_B, lastTurnId: TURN_A }, { firstTurnId: TURN_A.toUpperCase(), lastTurnId: TURN_A }] });
        expect(repository.open).toHaveBeenLastCalledWith('token', COMMAND, SESSION, null, [{ firstTurnId: TURN_B, lastTurnId: TURN_A }, { firstTurnId: TURN_A, lastTurnId: TURN_A }]);
        await service.open('token', { commandId: COMMAND, sessionId: SESSION, callId: CALL, parts: [{ firstTurnId: TURN_A, lastTurnId: TURN_A }] });
        expect(repository.open).toHaveBeenLastCalledWith('token', COMMAND, SESSION, CALL, [{ firstTurnId: TURN_A, lastTurnId: TURN_A }]);
      });

      it.each([
        ['a user id', { commandId: COMMAND, sessionId: SESSION, userId: SESSION }],
        ['a source class', { commandId: COMMAND, sessionId: SESSION, sourceClass: 'SHARED_WORLD' }],
        ['conversation units', { commandId: COMMAND, sessionId: SESSION, unitIds: [SESSION] }],
        ['a range of positions', { commandId: COMMAND, sessionId: SESSION, firstTc: 1, lastTc: 2 }],
        ['one end of a part alone', { commandId: COMMAND, sessionId: SESSION, parts: [{ firstTurnId: TURN_A }] }],
        ['no part in the parts', { commandId: COMMAND, sessionId: SESSION, parts: [] }],
        ['more than 100 parts', { commandId: COMMAND, sessionId: SESSION, parts: Array.from({ length: 101 }, () => ({ firstTurnId: TURN_A, lastTurnId: TURN_A })) }],
        ['the two ends outside the parts', { commandId: COMMAND, sessionId: SESSION, firstTurnId: TURN_A, lastTurnId: TURN_A }],
        ['the other end alone', { commandId: COMMAND, sessionId: SESSION, parts: [{ firstTurnId: null, lastTurnId: TURN_A }] }],
        ['a malformed turn', { commandId: COMMAND, sessionId: SESSION, parts: [{ firstTurnId: 't1', lastTurnId: TURN_A }] }],
        ['a malformed call', { commandId: COMMAND, sessionId: SESSION, callId: 7 }],
        ['a malformed command', { commandId: 'c1', sessionId: SESSION }],
        ['no conversation', { commandId: COMMAND }],
        ['no body', null],
        ['a list', [COMMAND, SESSION]],
      ])('refuses %s as the client\'s own error, without calling the database', async (_label, body) => {
        await expect(service.open('token', body)).rejects.toBeInstanceOf(BadRequestException);
        expect(repository.open).not.toHaveBeenCalled();
      });

      it.each(['NOT_AVAILABLE_NOW', 'UNAVAILABLE', 'RECORDING_UNAVAILABLE', 'CHANGED', 'SOURCE_CHANGED', 'COMMAND_CONFLICT'])(
        'passes on the bounded open refusal %s exactly', async (word) => {
          repository.open.mockResolvedValue([refusal(OPEN_KEYS, word)]);
          await expect(service.open('token', { commandId: COMMAND, sessionId: SESSION })).resolves.toEqual({ outcome: word });
        });

      it.each([
        ['a word the act cannot answer', refusal(OPEN_KEYS, 'MOMENT_NOT_SEALED')],
        ['a draft word', refusal(OPEN_KEYS, 'NOT_WHOLE_MESSAGES')],
        ['a refusal that carries an identity', { ...refusal(OPEN_KEYS, 'UNAVAILABLE'), replay_id: REPLAY }],
        ['an unknown column', { ...openedRow(), owner_user_id: SESSION }],
        ['no moment', openedRow({ moment_count: 0 })],
        ['an unknown coverage', openedRow({ coverage_class: 'EVERYTHING' })],
        ['a malformed identity', openedRow({ replay_version_id: 'v1' })],
        ['two rows', [openedRow(), openedRow()]],
        ['no row', []],
      ])('fails closed on %s', async (_label, row) => {
        repository.open.mockResolvedValue(Array.isArray(row) ? row : [row]);
        await expect(service.open('token', { commandId: COMMAND, sessionId: SESSION })).rejects.toBeInstanceOf(ServiceUnavailableException);
      });
    });

    it('maps a malformed-request refusal (22023) to INVALID_REQUEST and every other database refusal to UNAVAILABLE, passing nothing on', async () => {
      repository.open.mockRejectedValue(new DataApiError(400, { databaseCode: '22023', databaseMessage: 'REPLAY_REQUEST_INVALID' }));
      await expect(service.open('token', { commandId: COMMAND, sessionId: SESSION })).rejects.toBeInstanceOf(BadRequestException);
      repository.open.mockRejectedValue(new DataApiError(409, { databaseCode: '40001', databaseMessage: 'REPLAY_SOURCE_STALE' }));
      const failure = service.open('token', { commandId: COMMAND, sessionId: SESSION });
      await expect(failure).rejects.toBeInstanceOf(ServiceUnavailableException);
      await expect(failure).rejects.toMatchObject({ response: { outcome: 'UNAVAILABLE' } });
    });
  });

  // S8B-07 CP2-B G-1 (0207 section 10b): the creator's own video path. Exact bodies, exact rows, the bounded words only;
  // the PUBLISH confirmation is the human's own and is required in the request; no identity crosses.
  describe('G-1 - the creator\'s video path', () => {
    it('answers the closed-by-default availability exactly, and nothing for a malformed path', async () => {
      await expect(service.videoAvailability('token', REPLAY, VERSION)).resolves.toEqual({ createAvailable: false, shareAvailable: false, publishState: 'NOT_AVAILABLE' });
      expect(repository.videoAvailability).toHaveBeenCalledWith('token', REPLAY, VERSION);
      // REPLAY-DIST-01 M-2c (0208): the truthful hint v2 - each publication state crosses exactly as the database answers it.
      for (const state of ['PUBLIC_PUBLICATION_NOT_OPEN', 'AVAILABLE', 'NOT_AVAILABLE']) {
        repository.videoAvailability.mockResolvedValue([{ create_available: true, share_available: true, publish_state: state }]);
        await expect(service.videoAvailability('token', REPLAY.toUpperCase(), VERSION)).resolves.toEqual({ createAvailable: true, shareAvailable: true, publishState: state });
        expect(repository.videoAvailability).toHaveBeenLastCalledWith('token', REPLAY, VERSION);
      }
      repository.videoAvailability.mockClear();
      await expect(service.videoAvailability('token', 'nope', VERSION)).resolves.toEqual({ createAvailable: false, shareAvailable: false, publishState: 'NOT_AVAILABLE' });
      expect(repository.videoAvailability).not.toHaveBeenCalled();
    });
    it.each([
      [[]], [[{ create_available: 'yes', share_available: false, publish_state: 'NOT_AVAILABLE' }]],
      [[{ create_available: false, share_available: true, publish_state: 'NOT_AVAILABLE' }]],
      [[{ create_available: false, share_available: false, publish_state: 'AVAILABLE' }]],
      [[{ create_available: false, share_available: false, publish_state: 'PUBLIC_PUBLICATION_NOT_OPEN' }]],
      [[{ create_available: true, share_available: true, publish_state: 'OPEN' }]],
      [[{ create_available: true, share_available: true, publish_state: true }]],
      [[{ create_available: true, share_available: true, publish_state: null }]],
      // The v1 column is not the v2 hint: a stale shape is refused, never read as "not open".
      [[{ create_available: true, share_available: true, publish_available: false }]],
      [[{ create_available: true, share_available: true, publish_state: 'AVAILABLE', audience: 'PUBLIC' }]],
    ])('fails the availability closed on %j', async (rows) => {
      repository.videoAvailability.mockResolvedValue(rows);
      await expect(service.videoAvailability('token', REPLAY, VERSION)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('prepares a delivery package with only the command and the destination; a publication needs the explicit confirmation', async () => {
      await expect(service.prepareVideoPackage('token', REPLAY, VERSION, { commandId: COMMAND, destination: 'DOWNLOAD' }))
        .resolves.toEqual({ outcome: 'PREPARED', packageId: PACKAGE, destination: 'DOWNLOAD' });
      expect(repository.prepareVideoPackage).toHaveBeenCalledWith('token', COMMAND, REPLAY, VERSION, 'DOWNLOAD');
      repository.prepareVideoPackage.mockResolvedValue([{ outcome: 'ALREADY_PREPARED', package_id: PACKAGE, destination_action: 'PUBLISH_TO_PUBLIC_WORLD' }]);
      await expect(service.prepareVideoPackage('token', REPLAY, VERSION, { commandId: COMMAND, destination: 'PUBLISH_TO_PUBLIC_WORLD', confirmed: true }))
        .resolves.toEqual({ outcome: 'ALREADY_PREPARED', packageId: PACKAGE, destination: 'PUBLISH_TO_PUBLIC_WORLD' });
    });
    it.each([
      [{ commandId: COMMAND, destination: 'PUBLISH_TO_PUBLIC_WORLD' }], [{ commandId: COMMAND, destination: 'PUBLISH_TO_PUBLIC_WORLD', confirmed: 'yes' }],
      [{ commandId: COMMAND, destination: 'PUBLISH_TO_PUBLIC_WORLD', confirmed: false }], [{ commandId: COMMAND, destination: 'DOWNLOAD', confirmed: true }],
      [{ commandId: COMMAND, destination: 'SHARE_EXTERNALLY', confirmed: true }], [{ commandId: COMMAND, destination: 'PUBLIC' }],
      [{ commandId: 'x', destination: 'DOWNLOAD' }], [{ commandId: COMMAND, destination: 'DOWNLOAD', userId: SESSION }],
      [{ commandId: COMMAND, destination: 'PUBLISH_TO_PUBLIC_WORLD', confirmed: true, audience: 'PUBLIC' }], [null], [[COMMAND]],
    ])('refuses %j as the client\'s own error, without calling the database', async (body) => {
      await expect(service.prepareVideoPackage('token', REPLAY, VERSION, body)).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.prepareVideoPackage).not.toHaveBeenCalled();
    });
    it('passes on the bounded refusals exactly, and refuses a row that names another destination or carries a package beside a refusal', async () => {
      for (const word of ['NOT_AVAILABLE_NOW', 'SOURCE_CHANGED', 'COMMAND_CONFLICT']) {
        repository.prepareVideoPackage.mockResolvedValue([{ outcome: word, package_id: null, destination_action: 'SHARE_EXTERNALLY' }]);
        await expect(service.prepareVideoPackage('token', REPLAY, VERSION, { commandId: COMMAND, destination: 'SHARE_EXTERNALLY' })).resolves.toEqual({ outcome: word });
      }
      for (const row of [
        { outcome: 'PREPARED', package_id: PACKAGE, destination_action: 'PUBLISH_TO_PUBLIC_WORLD' },
        { outcome: 'NOT_AVAILABLE_NOW', package_id: PACKAGE, destination_action: 'SHARE_EXTERNALLY' },
        { outcome: 'PREPARED', package_id: 'p', destination_action: 'SHARE_EXTERNALLY' },
        { outcome: 'PUBLISHED', package_id: PACKAGE, destination_action: 'SHARE_EXTERNALLY' },
        { outcome: 'PREPARED', package_id: PACKAGE, destination_action: 'SHARE_EXTERNALLY', experience_id: PACKAGE },
      ]) {
        repository.prepareVideoPackage.mockResolvedValue([row]);
        await expect(service.prepareVideoPackage('token', REPLAY, VERSION, { commandId: COMMAND, destination: 'SHARE_EXTERNALLY' })).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
      repository.prepareVideoPackage.mockClear();
      await expect(service.prepareVideoPackage('token', 'nope', VERSION, { commandId: COMMAND, destination: 'DOWNLOAD' })).resolves.toEqual({ outcome: 'NOT_AVAILABLE_NOW' });
      expect(repository.prepareVideoPackage).not.toHaveBeenCalled();
    });

    it('publishes exactly the package named, with only a command; VIDEO_NOT_ATTACHED and the bounded words pass on', async () => {
      await expect(service.publishVideo('token', PACKAGE, { commandId: COMMAND })).resolves.toEqual({ outcome: 'PUBLISHED', packageId: PACKAGE });
      expect(repository.publishVideo).toHaveBeenCalledWith('token', COMMAND, PACKAGE);
      for (const [word, pkg] of [['ALREADY_PUBLISHED', PACKAGE]] as const) {
        repository.publishVideo.mockResolvedValue([{ outcome: word, package_id: pkg }]);
        await expect(service.publishVideo('token', PACKAGE, { commandId: COMMAND })).resolves.toEqual({ outcome: word, packageId: PACKAGE });
      }
      for (const [word, pkg] of [['VIDEO_NOT_ATTACHED', PACKAGE], ['SOURCE_CHANGED', PACKAGE], ['NOT_AVAILABLE_NOW', null], ['NOT_AVAILABLE_NOW', PACKAGE], ['COMMAND_CONFLICT', null]] as const) {
        repository.publishVideo.mockResolvedValue([{ outcome: word, package_id: pkg }]);
        await expect(service.publishVideo('token', PACKAGE, { commandId: COMMAND })).resolves.toEqual({ outcome: word });
      }
      for (const row of [{ outcome: 'PUBLISHED', package_id: COMMAND }, { outcome: 'PUBLISHED', package_id: null }, { outcome: 'VIDEO_NOT_ATTACHED', package_id: COMMAND },
        { outcome: 'UNPUBLISHED', package_id: PACKAGE }, { outcome: 'PUBLISHED', package_id: PACKAGE, reference: 'r' }]) {
        repository.publishVideo.mockResolvedValue([row]);
        await expect(service.publishVideo('token', PACKAGE, { commandId: COMMAND })).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
      for (const body of [{}, { commandId: COMMAND, confirmed: true }, { commandId: PACKAGE }, { commandId: COMMAND, packageId: PACKAGE }]) {
        await expect(service.publishVideo('token', PACKAGE, body)).rejects.toBeInstanceOf(BadRequestException);
      }
    });

    it('unpublishes exactly the package named, with only a command; a stranger\'s or a delivery package answers NOT_AVAILABLE_NOW', async () => {
      await expect(service.unpublishVideo('token', PACKAGE, { commandId: COMMAND })).resolves.toEqual({ outcome: 'UNPUBLISHED', packageId: PACKAGE });
      expect(repository.unpublishVideo).toHaveBeenCalledWith('token', COMMAND, PACKAGE);
      repository.unpublishVideo.mockResolvedValue([{ outcome: 'ALREADY_UNPUBLISHED', package_id: PACKAGE }]);
      await expect(service.unpublishVideo('token', PACKAGE, { commandId: COMMAND })).resolves.toEqual({ outcome: 'ALREADY_UNPUBLISHED', packageId: PACKAGE });
      for (const word of ['NOT_AVAILABLE_NOW', 'COMMAND_CONFLICT']) {
        repository.unpublishVideo.mockResolvedValue([{ outcome: word, package_id: null }]);
        await expect(service.unpublishVideo('token', PACKAGE, { commandId: COMMAND })).resolves.toEqual({ outcome: word });
      }
      for (const row of [{ outcome: 'NOT_AVAILABLE_NOW', package_id: PACKAGE }, { outcome: 'UNPUBLISHED', package_id: COMMAND }, { outcome: 'SOURCE_CHANGED', package_id: null }]) {
        repository.unpublishVideo.mockResolvedValue([row]);
        await expect(service.unpublishVideo('token', PACKAGE, { commandId: COMMAND })).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
      repository.unpublishVideo.mockClear();
      await expect(service.unpublishVideo('token', 'nope', { commandId: COMMAND })).resolves.toEqual({ outcome: 'NOT_AVAILABLE_NOW' });
      expect(repository.unpublishVideo).not.toHaveBeenCalled();
    });

    it('maps 22023 to INVALID_REQUEST and any other database refusal to UNAVAILABLE, passing nothing on', async () => {
      repository.publishVideo.mockRejectedValue(new DataApiError(400, { databaseCode: '22023', databaseMessage: 'REPLAY_REQUEST_INVALID' }));
      await expect(service.publishVideo('token', PACKAGE, { commandId: COMMAND })).rejects.toBeInstanceOf(BadRequestException);
      repository.publishVideo.mockRejectedValue(new DataApiError(403, { databaseCode: '42501', databaseMessage: 'permission denied for function authorize_replay_distribution_v1' }));
      const failure = service.publishVideo('token', PACKAGE, { commandId: COMMAND });
      await expect(failure).rejects.toBeInstanceOf(ServiceUnavailableException);
      await expect(failure).rejects.toMatchObject({ response: { outcome: 'UNAVAILABLE' } });
    });
  });

  describe('reads', () => {
    it('lists the caller\'s Replays of one conversation', async () => {
      repository.conversationReplays.mockResolvedValue([{ replay_id: REPLAY, replay_lifecycle: 'FINALIZED', created_at: AT, current_replay_version_id: VERSION, current_version_finalized: true }]);
      await expect(service.conversationReplays('token', SESSION)).resolves.toEqual({ replays: [
        { replayId: REPLAY, lifecycle: 'FINALIZED', createdAt: AT, currentVersionId: VERSION, currentVersionFinalized: true },
      ] });
      await expect(service.conversationReplays('token', 'not-a-session')).resolves.toEqual({ replays: [] });
      expect(repository.conversationReplays).toHaveBeenCalledTimes(1);
    });

    // S7-04 G-1: 0169's list answers the finalization with an EXISTS, so a fresh draft (no version) reads `false` there.
    it('S7-04 G-1: lists a fresh draft with no version, and still refuses a contradictory answer', async () => {
      const summary = (lifecycle: string, version: string | null, finalized: unknown) =>
        ({ replay_id: REPLAY, replay_lifecycle: lifecycle, created_at: AT, current_replay_version_id: version, current_version_finalized: finalized });
      repository.conversationReplays.mockResolvedValue([summary('DRAFT', null, false), summary('PREVIEW_READY', VERSION, false),
        summary('FINALIZED', VERSION, true), summary('DRAFT', VERSION, true)]);
      await expect(service.conversationReplays('token', SESSION)).resolves.toEqual({ replays: [
        { replayId: REPLAY, lifecycle: 'DRAFT', createdAt: AT, currentVersionId: null, currentVersionFinalized: null },
        { replayId: REPLAY, lifecycle: 'PREVIEW_READY', createdAt: AT, currentVersionId: VERSION, currentVersionFinalized: false },
        { replayId: REPLAY, lifecycle: 'FINALIZED', createdAt: AT, currentVersionId: VERSION, currentVersionFinalized: true },
        { replayId: REPLAY, lifecycle: 'DRAFT', createdAt: AT, currentVersionId: VERSION, currentVersionFinalized: true },
      ] });
      for (const wrong of [summary('DRAFT', null, true), summary('DRAFT', null, null), summary('DRAFT', null, 'false'),
        summary('PREVIEW_READY', VERSION, null), summary('DRAFT', 'not-a-version', false)]) {
        repository.conversationReplays.mockResolvedValue([summary('DRAFT', null, false), wrong]);
        await expect(service.conversationReplays('token', SESSION)).rejects.toMatchObject({ response: { outcome: 'UNAVAILABLE' } });
      }
    });

    it('reads one Replay, with no current version before the first preview', async () => {
      await expect(service.replay('token', REPLAY)).resolves.toMatchObject({ outcome: 'FOUND', lifecycle: 'PREVIEW_READY',
        draft: { revision: 2, firstTc: 1, lastTc: 2, sourceState: 'CURRENT' }, currentVersion: { versionId: VERSION, revision: 1, finalized: false } });
      repository.replay.mockResolvedValue([replayRow({ replay_lifecycle: 'DRAFT', current_replay_version_id: null, current_replay_version_revision: null, current_version_finalized: null })]);
      await expect(service.replay('token', REPLAY)).resolves.toMatchObject({ outcome: 'FOUND', currentVersion: null });
      // REPLAY-RECOVERY-01 (0209): a source-first selection none of whose messages has a position yet reads both as null.
      repository.replay.mockResolvedValue([replayRow({ draft_first_tc: null, draft_last_tc: null })]);
      await expect(service.replay('token', REPLAY)).resolves.toMatchObject({ outcome: 'FOUND', draft: { firstTc: null, lastTc: null } });
      for (const bad of [replayRow({ draft_first_tc: null }), replayRow({ draft_last_tc: null }), replayRow({ draft_first_tc: 3, draft_last_tc: 2 })]) {
        repository.replay.mockResolvedValue([bad]);
        await expect(service.replay('token', REPLAY)).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
      repository.replay.mockResolvedValue([]);
      await expect(service.replay('token', REPLAY)).resolves.toEqual({ outcome: 'UNAVAILABLE' });
      repository.replay.mockResolvedValue([replayRow({ replay_id: VERSION })]);
      await expect(service.replay('token', REPLAY)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('reads one version with its render truth contract and both layers', async () => {
      const view = await service.version('token', REPLAY, VERSION);
      expect(view).toMatchObject({ outcome: 'FOUND', isCurrent: true, finalized: false, momentCount: 2,
        renderContract: { revision: 1, sourceMediumClass: 'ORIGINAL_TEXT_ONLY', policies: { originalMedium: 'PRESERVE_ORIGINAL_MEDIUM_ONLY', editorialAnnotation: 'NO_EDITORIAL_ANNOTATION' } },
        viewing: { state: 'VIEWABLE', notViewableClass: null, sourceLayer: 'DEREFERENCEABLE', analyticalLayer: 'SEALED_HISTORICAL_EVIDENCE' } });
      repository.version.mockResolvedValue([versionRow({ viewing_state: 'NOT_VIEWABLE', not_viewable_class: 'SOURCE_NOT_CURRENTLY_AVAILABLE', source_layer: 'NOT_DEREFERENCEABLE' })]);
      await expect(service.version('token', REPLAY, VERSION)).resolves.toMatchObject({ viewing: { state: 'NOT_VIEWABLE', notViewableClass: 'SOURCE_NOT_CURRENTLY_AVAILABLE' } });
      // REPLAY-RECOVERY-01 (0209): no moment with a position of its own - both null, never one.
      repository.version.mockResolvedValue([versionRow({ first_tc: null, last_tc: null })]);
      await expect(service.version('token', REPLAY, VERSION)).resolves.toMatchObject({ outcome: 'FOUND', firstTc: null, lastTc: null });
      for (const bad of [versionRow({ viewing_state: 'NOT_VIEWABLE', not_viewable_class: null }), versionRow({ not_viewable_class: 'VERSION_SUPERSEDED' }),
        versionRow({ motion_policy: '' }), { ...versionRow(), colour: '#ff0000' }, versionRow({ first_tc: null }), versionRow({ last_tc: null }),
        versionRow({ first_tc: 2, last_tc: 1 })]) {
        repository.version.mockResolvedValue([bad]);
        await expect(service.version('token', REPLAY, VERSION)).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
    });

    it('reads the moments in canonical chronology, the text of every moment or of none', async () => {
      await expect(service.moments('token', REPLAY, VERSION)).resolves.toEqual({ outcome: 'FOUND', moments: [
        { ordinal: 1, tc: 1, analysisState: 'OWN', analysisTc: 1, sourceRole: 'USER', originalMedium: 'ORIGINAL_TEXT', omittedBefore: 0, text: 'message 1',
          voiceUnavailable: false },
        { ordinal: 2, tc: 2, analysisState: 'OWN', analysisTc: 2, sourceRole: 'ASSISTANT', originalMedium: 'ORIGINAL_TEXT', omittedBefore: 0, text: 'message 2',
          voiceUnavailable: false },
      ] });
      repository.moments.mockResolvedValue([momentRow(1, { source_text: null }), momentRow(2, { source_text: null })]);
      await expect(service.moments('token', REPLAY, VERSION)).resolves.toMatchObject({ moments: [{ text: null }, { text: null }] });
      for (const bad of [[momentRow(1), momentRow(2, { source_text: null })], [momentRow(2)], [momentRow(1, { tc: 4 }), momentRow(2, { tc: 3 })],
        [momentRow(1, { omitted_before: 2 })], [{ ...momentRow(1), conversation_unit_id: SESSION }]]) {
        repository.moments.mockResolvedValue(bad);
        await expect(service.moments('token', REPLAY, VERSION)).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
    });

    // REPLAY-RECOVERY-01 (0209 section 6): every message is a moment, whatever its analysis. Each carries its state as a
    // closed law; a message with no position of its own stands in the conversation's order, outside the position law.
    it('REPLAY-RECOVERY-01: each moment says honestly what analysis it shows - its own, a held one, or none', async () => {
      repository.moments.mockResolvedValue([momentRow(1, { tc: 3 }), momentRow(2, { tc: 5 }), momentRow(3, { tc: 7, analysis_state: 'HELD', analysis_tc: 6 }),
        momentRow(4, { tc: null, analysis_state: 'HELD', analysis_tc: 6 }), momentRow(5, { tc: null, analysis_state: 'ABSENT', analysis_tc: null })]);
      await expect(service.moments('token', REPLAY, VERSION)).resolves.toMatchObject({ outcome: 'FOUND', moments: [
        { ordinal: 1, tc: 3, analysisState: 'OWN', analysisTc: 3 }, { ordinal: 2, tc: 5, analysisState: 'OWN', analysisTc: 5 },
        { ordinal: 3, tc: 7, analysisState: 'HELD', analysisTc: 6 }, { ordinal: 4, tc: null, analysisState: 'HELD', analysisTc: 6 },
        { ordinal: 5, tc: null, analysisState: 'ABSENT', analysisTc: null },
      ] });
      // A conversation with no analysis at all: every moment ABSENT, its own position where it has one.
      repository.moments.mockResolvedValue([momentRow(1, { tc: 2, analysis_state: 'ABSENT', analysis_tc: null })]);
      await expect(service.moments('token', REPLAY, VERSION)).resolves.toMatchObject({ moments: [{ tc: 2, analysisState: 'ABSENT', analysisTc: null }] });
      for (const bad of [
        [momentRow(1, { analysis_tc: 2 })],
        [momentRow(1, { tc: null, analysis_state: 'OWN', analysis_tc: null })],
        [momentRow(1, { tc: 6, analysis_state: 'HELD', analysis_tc: 6 })],
        [momentRow(1, { tc: 6, analysis_state: 'HELD', analysis_tc: 7 })],
        [momentRow(1, { tc: null, analysis_state: 'HELD', analysis_tc: null })],
        [momentRow(1, { analysis_state: 'ABSENT', analysis_tc: 1 })],
        [momentRow(1, { analysis_state: 'GUESSED' })],
        [momentRow(1, { tc: 0, analysis_tc: 0 })],
        [momentRow(1, { tc: 5 }), momentRow(2, { tc: null, analysis_state: 'ABSENT', analysis_tc: null }), momentRow(3, { tc: 4 })],
        [(() => { const { analysis_state: _s, ...row } = momentRow(1); return row; })()],
      ]) {
        repository.moments.mockResolvedValue(bad);
        await expect(service.moments('token', REPLAY, VERSION)).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
    });

    it('a mixed V2 version: each text moment its text, each original-audio moment none (S8B-07 CP1-B F-1)', async () => {
      const audio = (n: number, extra: Record<string, unknown> = {}) => momentRow(n, { original_medium: 'ORIGINAL_AUDIO', source_text: null, ...extra });
      repository.moments.mockResolvedValue([momentRow(1), audio(2), momentRow(3), audio(4)]);
      await expect(service.moments('token', REPLAY, VERSION)).resolves.toMatchObject({ outcome: 'FOUND', moments: [
        { ordinal: 1, originalMedium: 'ORIGINAL_TEXT', text: 'message 1' }, { ordinal: 2, originalMedium: 'ORIGINAL_AUDIO', text: null },
        { ordinal: 3, originalMedium: 'ORIGINAL_TEXT', text: 'message 3' }, { ordinal: 4, originalMedium: 'ORIGINAL_AUDIO', text: null },
      ] });
      // all audio, and a NOT_VIEWABLE mixed version (no text anywhere): found, with none
      repository.moments.mockResolvedValue([audio(1), audio(2)]);
      await expect(service.moments('token', REPLAY, VERSION)).resolves.toMatchObject({ moments: [{ text: null }, { text: null }] });
      repository.moments.mockResolvedValue([momentRow(1, { source_text: null }), audio(2)]);
      await expect(service.moments('token', REPLAY, VERSION)).resolves.toMatchObject({ moments: [{ text: null }, { text: null }] });
      // an audio moment that carries any text, or text moments that disagree, are refused whole
      for (const bad of [[momentRow(1), audio(2, { source_text: 'a transcript' })], [momentRow(1), audio(2), momentRow(3, { source_text: null })],
        [momentRow(1), momentRow(2, { original_medium: 'MIXED', source_text: null })]]) {
        repository.moments.mockResolvedValue(bad);
        await expect(service.moments('token', REPLAY, VERSION)).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
    });

    // The Product Owner's final decision 2 (2026-12-01): a spoken message whose recording can no longer be read is
    // presented by its words, and says so; only a written moment can carry the flag.
    it('REPLAY-RECOVERY-01: a spoken message whose voice is no longer available is its words, and says so', async () => {
      repository.moments.mockResolvedValue([momentRow(1), momentRow(2, { voice_unavailable: true })]);
      await expect(service.moments('token', REPLAY, VERSION)).resolves.toMatchObject({ outcome: 'FOUND', moments: [
        { ordinal: 1, originalMedium: 'ORIGINAL_TEXT', text: 'message 1', voiceUnavailable: false },
        { ordinal: 2, originalMedium: 'ORIGINAL_TEXT', text: 'message 2', voiceUnavailable: true },
      ] });
      for (const bad of [[momentRow(1, { original_medium: 'ORIGINAL_AUDIO', source_text: null, voice_unavailable: true })],
        [momentRow(1, { voice_unavailable: null })], [momentRow(1, { voice_unavailable: 'true' })],
        [(() => { const { voice_unavailable: _v, ...row } = momentRow(1); return row; })()]]) {
        repository.moments.mockResolvedValue(bad);
        await expect(service.moments('token', REPLAY, VERSION)).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
    });

    it('discloses a moment\'s analysis through the T-03C depth law, with no Session identity, Live Head, revision or Moments', async () => {
      const world = await service.momentAnalysis('token', REPLAY, VERSION, '2', undefined);
      expect(world).toMatchObject({ outcome: 'AVAILABLE', ordinal: 2, tc: 2, depth: 'WORLD', thread: { status: 'DEPTH_WITHHELD' }, session: { status: 'DEPTH_WITHHELD' },
        analyticalObject: { status: 'DEPTH_WITHHELD' }, sourceProvenance: { status: 'DEPTH_WITHHELD' } });
      expect((world as unknown as { world: { threads: { id: string }[] } }).world.threads.map((thread) => thread.id)).toEqual([THREAD]);
      const deep = await service.momentAnalysis('token', REPLAY, VERSION, '2', 'SOURCE_PROVENANCE');
      expect(deep).toMatchObject({ analyticalObject: { status: 'DISCLOSED', value: { readings: [{ id: READING }] } }, sourceProvenance: { status: 'DISCLOSED' } });
      const wire = JSON.stringify(deep);
      for (const forbidden of ['sessionId', 'liveHead', 'revision', 'moments', 'expiry', 'committedText', 'sourceTurnId', 'assistantTurnId']) expect(wire).not.toContain(forbidden);
      expect(repository.momentAnalysis).toHaveBeenCalledWith('token', REPLAY, VERSION, 2);
    });

    it('S7-05 F-2: a Reading\'s scope leaves as its class alone, for this Session\'s Readings and an earlier Session\'s, and nothing else moves', async () => {
      const EARLIER = '55555555-5555-4555-8555-555555555555';
      const families = analysisOf();
      const [reading] = families.readings as Record<string, unknown>[];
      const earlier = { ...reading, id: '66666666-6666-4666-8666-666666666666', scope: `CONVERSATION_SESSION:${EARLIER}` };
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: { ...families, readings: [reading, earlier] }, thread_names: namesOf(), thread_relations: [] }]);
      const deep = await service.momentAnalysis('token', REPLAY, VERSION, '2', 'SOURCE_PROVENANCE');
      if (deep.outcome !== 'AVAILABLE' || deep.analyticalObject.status !== 'DISCLOSED') throw new Error('expected a disclosed analysis');
      expect(deep.analyticalObject.value.readings.map((item) => item.scope)).toEqual(['CONVERSATION_SESSION', 'CONVERSATION_SESSION']);
      const wire = JSON.stringify(deep);
      for (const session of [PROJECTION_SESSION, EARLIER]) expect(wire).not.toContain(session);
      expect(wire).not.toContain('CONVERSATION_SESSION:');
      // Everything else is exactly what the T-03C mapper and depth law disclose: each Reading differs in its scope alone,
      // and every other rung and family is untouched.
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: { ...families, readings: [reading, earlier] }, thread_names: namesOf(), thread_relations: [] }]);
      const again = await service.momentAnalysis('token', REPLAY, VERSION, '2', 'SOURCE_PROVENANCE');
      expect(again).toEqual(deep);
      const unscoped = (items: readonly Record<string, unknown>[]) => items.map(({ scope: _scope, ...rest }) => rest);
      // 0212 v4: the row's three reliance-at-TC columns cross as the Reading's one `historicalEvidence` (amendment H-1).
      const nested = (items: readonly Record<string, unknown>[]) => items.map(({ relianceAtTc, evidenceRecordAtTc, presentRestriction, ...rest }) => ({
        ...rest, historicalEvidence: { relianceAtTc, evidenceRecordAtTc, presentRestriction } }));
      expect(unscoped(deep.analyticalObject.value.readings)).toEqual(unscoped(nested([reading, earlier])));
      expect(deep.analyticalObject.value.readingRelations).toEqual(families.reading_relations);
    });

    // SEMANTIC-ZOOM-RICHNESS-01 (0212 v4; amendment H-2): a Reading's words cross exactly where its reliance AT TC shows them.
    it.each([
      ['relied on at TC', { relianceAtTc: 'RELIED', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'NONE' }, true],
      ['no evidence at TC', { relianceAtTc: 'RELIED', evidenceRecordAtTc: 'NONE_EXISTED', presentRestriction: 'NONE' }, true],
      ['records unavailable before the attribution backfill', { relianceAtTc: 'UNKNOWN', evidenceRecordAtTc: 'UNAVAILABLE_PRE_GATE', presentRestriction: 'NONE' }, true],
      ['an unpositioned evidence change', { relianceAtTc: 'UNKNOWN', evidenceRecordAtTc: 'UNAVAILABLE_UNPOSITIONED', presentRestriction: 'NONE' }, true],
      ['under review at TC', { relianceAtTc: 'NOT_RELIED_REVIEW_PENDING', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'NONE' }, false],
      ['no remaining support at TC', { relianceAtTc: 'NOT_RELIED_NO_REMAINING_SUPPORT', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'NONE' }, false],
      ['relied on, but its support since withdrawn by the person', { relianceAtTc: 'RELIED', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'SUPPORT_WITHDRAWN_BY_YOU' }, false],
    ])('0212 H-2: a Reading %s crosses with its reliance, and its words only where H-2 shows them', async (_label, evidence, shown) => {
      const families = analysisOf();
      const [reading] = families.readings as Record<string, unknown>[];
      const row = shown ? { ...reading, ...evidence } : { ...reading, ...evidence, statement: null, assumptions: [], disconfirmingConditions: [] };
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: { ...families, readings: [row] }, thread_names: namesOf(), thread_relations: [] }]);
      const deep = await service.momentAnalysis('token', REPLAY, VERSION, '2', 'SOURCE_PROVENANCE');
      if (deep.outcome !== 'AVAILABLE' || deep.analyticalObject.status !== 'DISCLOSED') throw new Error('expected a disclosed analysis');
      const [wire] = deep.analyticalObject.value.readings;
      expect(wire.historicalEvidence).toEqual(evidence);
      expect(wire.statement).toEqual(shown ? reading.statement : null);
      if (!shown) expect(JSON.stringify(deep)).not.toContain(String(reading.statement));
    });

    it.each([
      ['words on a Reading not relied on at TC', { relianceAtTc: 'NOT_RELIED_REVIEW_PENDING', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'NONE' }, {}],
      ['words on a Reading whose support the person withdrew', { relianceAtTc: 'RELIED', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'SUPPORT_WITHDRAWN_BY_YOU' }, {}],
      ['no words on a Reading relied on at TC', { relianceAtTc: 'RELIED', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'NONE' }, { statement: null }],
      ['an unknown reliance on a recorded moment', { relianceAtTc: 'UNKNOWN', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'NONE' }, {}],
      ['a withheld reliance with no evidence at all', { relianceAtTc: 'NOT_RELIED_NO_REMAINING_SUPPORT', evidenceRecordAtTc: 'NONE_EXISTED', presentRestriction: 'NONE' }, { statement: null, assumptions: [], disconfirmingConditions: [] }],
      ['a reliance word outside the contract', { relianceAtTc: 'SUPPORTED', evidenceRecordAtTc: 'RECORDED', presentRestriction: 'NONE' }, {}],
      ['no reliance at all', {}, {}],
    ])('0212 H-2: refuses %s whole — never repaired, never passed on', async (_label, evidence, overrides) => {
      const families = analysisOf();
      const { relianceAtTc: _a, evidenceRecordAtTc: _b, presentRestriction: _c, ...bare } = (families.readings as Record<string, unknown>[])[0];
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: { ...families, readings: [{ ...bare, ...evidence, ...overrides }] }, thread_names: namesOf(), thread_relations: [] }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SOURCE_PROVENANCE')).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it.each([
      ['a free-text scope (the table admits one; no live writer produces it)', 'USER'],
      ['the class without its Session', 'CONVERSATION_SESSION'],
      ['an empty Session', 'CONVERSATION_SESSION:'],
      ['an upper-case Session (not the canonical uuid::text)', 'CONVERSATION_SESSION:5555555A-5555-4555-8555-555555555555'],
      ['a padded scope', `CONVERSATION_SESSION:${SESSION} `],
      ['another scope class', `GOAL:${SESSION}`],
      ['two Sessions', `CONVERSATION_SESSION:${SESSION}:${SESSION}`],
    ])('S7-05 F-2: refuses %s whole — never repaired, never passed on', async (_label, scope) => {
      const families = analysisOf();
      const [reading] = families.readings as Record<string, unknown>[];
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: { ...families, readings: [{ ...reading, scope }] }, thread_names: namesOf(), thread_relations: [] }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SOURCE_PROVENANCE')).rejects.toBeInstanceOf(ServiceUnavailableException);
      // Below the rung that carries Readings nothing of them is disclosed, so nothing about their scope is answered.
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'WORLD')).resolves.toMatchObject({ outcome: 'AVAILABLE', analyticalObject: { status: 'DEPTH_WITHHELD' } });
    });

    it('never lets the analysis stand in for a version that is not viewable', async () => {
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'NOT_VIEWABLE', selected_ordinal: 2, tc: 2, analysis: null, thread_names: null, thread_relations: null }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SESSION')).resolves.toEqual({ outcome: 'NOT_VIEWABLE', ordinal: 2, tc: 2 });
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'NOT_VIEWABLE', selected_ordinal: 2, tc: 2, analysis: analysisOf(), thread_names: null, thread_relations: null }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SESSION')).rejects.toBeInstanceOf(ServiceUnavailableException);
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'ANALYSIS_NOT_CURRENTLY_AVAILABLE', selected_ordinal: 2, tc: 2, analysis: null, thread_names: null, thread_relations: null }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SESSION')).resolves.toEqual({ outcome: 'ANALYSIS_NOT_CURRENTLY_AVAILABLE', ordinal: 2, tc: 2 });
      // REPLAY-DIST-01 M-3: a name never stands in for an analysis either.
      for (const outcome of ['NOT_VIEWABLE', 'ANALYSIS_NOT_CURRENTLY_AVAILABLE']) {
        repository.momentAnalysis.mockResolvedValue([{ outcome, selected_ordinal: 2, tc: 2, analysis: null, thread_names: namesOf(), thread_relations: [] }]);
        await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SESSION')).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
    });

    // REPLAY-RECOVERY-01 (0209): a moment with no sealed analysis at or before it answers NOT_ANALYZED - nothing claimed,
    // nothing invented, no name; a HELD moment's analysis is the sealed one it holds, at that position.
    it('REPLAY-RECOVERY-01: NOT_ANALYZED carries nothing but the moment, and a held analysis is served at its sealed position', async () => {
      for (const tc of [2, null]) {
        repository.momentAnalysis.mockResolvedValue([{ outcome: 'NOT_ANALYZED', selected_ordinal: 2, tc, analysis: null, thread_names: null, thread_relations: null }]);
        await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SESSION')).resolves.toEqual({ outcome: 'NOT_ANALYZED', ordinal: 2, tc });
      }
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'NOT_VIEWABLE', selected_ordinal: 2, tc: null, analysis: null, thread_names: null, thread_relations: null }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SESSION')).resolves.toEqual({ outcome: 'NOT_VIEWABLE', ordinal: 2, tc: null });
      for (const bad of [
        { outcome: 'NOT_ANALYZED', selected_ordinal: 2, tc: 2, analysis: analysisOf(), thread_names: null, thread_relations: null },
        { outcome: 'NOT_ANALYZED', selected_ordinal: 2, tc: 2, analysis: null, thread_names: namesOf(), thread_relations: [] },
        { outcome: 'NOT_ANALYZED', selected_ordinal: 2, tc: 0, analysis: null, thread_names: null, thread_relations: null },
        { outcome: 'NOT_ANALYZED', selected_ordinal: 3, tc: 2, analysis: null, thread_names: null, thread_relations: null },
        { outcome: 'AVAILABLE', selected_ordinal: 2, tc: null, analysis: analysisOf(), thread_names: namesOf(), thread_relations: [] },
        { outcome: 'ANALYSIS_NOT_CURRENTLY_AVAILABLE', selected_ordinal: 2, tc: null, analysis: null, thread_names: null, thread_relations: null },
      ]) {
        repository.momentAnalysis.mockResolvedValue([bad]);
        await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SESSION')).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
    });

    it('REPLAY-DIST-01 M-3: each topic carries its name as it stood at TC, exactly as the database resolved it, and still no origin', async () => {
      // INTEL-RECOVERY-01 (C1, 0210): ANDEEL's own name, as the database resolved it at TC, crosses like the others.
      for (const name of [STOOD_NAME, { text: 'فكرة فتح الكافيه', source: 'QANDEEL_NAME' }, { text: 'the garden', source: 'GROUNDING_WORDING' }, { text: null, source: 'NONE' }, { text: 'ا'.repeat(80), source: 'GROUNDING_WORDING' }]) {
        repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: analysisOf(), thread_names: namesOf(name), thread_relations: [] }]);
        const answer = await service.momentAnalysis('token', REPLAY, VERSION, '2', undefined);
        if (answer.outcome !== 'AVAILABLE') throw new Error('expected an analysis');
        expect(answer.world.threads.map((thread) => [thread.id, thread.name])).toEqual([[THREAD, name]]);
        expect(answer.world.threads.every((thread) => !('origin' in thread))).toBe(true);
        expect(JSON.stringify(answer)).not.toContain(PROJECTION_SESSION);
      }
    });

    it.each([
      ['no names at all', null],
      ['no name for the topic', []],
      ['a name for another topic', [{ threadId: '77777777-7777-4777-8777-777777777777', name: STOOD_NAME }]],
      ['two names for one topic', [...namesOf(), ...namesOf()]],
      ['an extra key', namesOf().map((entry) => ({ ...entry, origin: { sessionId: PROJECTION_SESSION, sp: 1 } }))],
      ['a name with an extra key', namesOf({ ...STOOD_NAME, at: 1 })],
      ['an unknown source', namesOf({ text: 'x', source: 'AI_TITLE' })],
      ['NONE with text', namesOf({ text: 'x', source: 'NONE' })],
      ['an alias with no text', namesOf({ text: null, source: 'USER_ALIAS' })],
      ['an ANDEEL name with no text', namesOf({ text: null, source: 'QANDEEL_NAME' })],
      ['a blank wording', namesOf({ text: '   ', source: 'GROUNDING_WORDING' })],
      ['a name beyond the stored bound', namesOf({ text: 'ا'.repeat(81), source: 'USER_ALIAS' })],
      ['a non-uuid topic', [{ threadId: 'thread-1', name: STOOD_NAME }]],
    ])('REPLAY-DIST-01 M-3: refuses the whole moment on %s, never a guessed or present-day name', async (_label, names) => {
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: analysisOf(), thread_names: names, thread_relations: [] }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', undefined)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('MAP-RECOVERY-01 FIX-2: the moment\'s topic relations as known at TC cross on the World rung, among its own topics only', async () => {
      const OTHER = '99999999-9999-4999-8999-999999999990';
      const base = analysisOf();
      const threads = [...(base.threads as Record<string, unknown>[]), { ...(base.threads as Record<string, unknown>[])[0], id: OTHER }];
      const names = threads.map((thread) => ({ threadId: thread.id, name: STOOD_NAME }));
      const [a, b] = [THREAD, OTHER].sort();
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: analysisOf({ threads }), thread_names: names,
        thread_relations: [{ a, b, kind: 'PART_OF' }] }]);
      for (const depth of ['WORLD', 'SOURCE_PROVENANCE']) {
        const answer = await service.momentAnalysis('token', REPLAY, VERSION, '2', depth);
        if (answer.outcome !== 'AVAILABLE') throw new Error('expected an analysis');
        expect(answer.world.relations).toEqual([{ a, b, kind: 'PART_OF' }]);
      }
    });

    it.each([
      ['no relations at all', null],
      ['a topic the moment does not hold', [{ a: '00000000-0000-4000-8000-000000000001', b: THREAD, kind: 'RELATED' }]],
      ['a withdrawal', [{ a: THREAD, b: 'ffffffff-ffff-4fff-8fff-ffffffffffff', kind: 'NOT_RELATED' }]],
      ['an extra key', [{ a: THREAD, b: THREAD, kind: 'RELATED', score: 1 }]],
    ])('MAP-RECOVERY-01 FIX-2: refuses the whole moment on %s, never a guessed relation', async (_label, relations) => {
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis: analysisOf(), thread_names: namesOf(), thread_relations: relations }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', undefined)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('MAP-RECOVERY-01 FIX-2: a moment with no analysis carries no relations either', async () => {
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'NOT_VIEWABLE', selected_ordinal: 2, tc: 2, analysis: null, thread_names: null, thread_relations: [] }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', undefined)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it.each([
      ['a Material that still carries its expiry', analysisOf({ materials: projectionRow().materials })],
      ['the Moments', analysisOf({ moments: [] })],
      ['a missing family', (() => { const { gaps: _g, ...rest } = analysisOf(); return rest; })()],
      ['an attention beyond TC', analysisOf({ emerging_focuses: [{ id: 'f', startedSp: 3, lastAttentionSp: null, promotedThreadId: null }] })],
    ])('fails closed on an analysis with %s, never an empty understanding', async (_label, analysis) => {
      repository.momentAnalysis.mockResolvedValue([{ outcome: 'AVAILABLE', selected_ordinal: 2, tc: 2, analysis, thread_names: namesOf(), thread_relations: [] }]);
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'SOURCE_PROVENANCE')).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('refuses an unknown depth as the client\'s error and answers a malformed ordinal as UNAVAILABLE', async () => {
      await expect(service.momentAnalysis('token', REPLAY, VERSION, '2', 'EVERYTHING')).rejects.toBeInstanceOf(BadRequestException);
      for (const ordinal of ['0', '-1', '1.5', 'x', '99999999999']) {
        await expect(service.momentAnalysis('token', REPLAY, VERSION, ordinal, undefined)).resolves.toEqual({ outcome: 'UNAVAILABLE' });
      }
      expect(repository.momentAnalysis).not.toHaveBeenCalled();
    });
  });
});

describe('S7-01 - ReplayRepository', () => {
  it('calls exactly the migration 0169 product reads (0209\'s open and moments v2) on the caller\'s token, never a frozen I-06 core, a private function or a retired command', async () => {
    const request = jest.fn().mockResolvedValue([]);
    const repository = new ReplayRepository({ request } as unknown as SupabaseDataApiService);
    await repository.open('t', COMMAND, SESSION, CALL, [{ firstTurnId: TURN_A, lastTurnId: TURN_B }]);
    await repository.capability('t');
    await repository.conversationReplays('t', SESSION);
    await repository.replay('t', REPLAY);
    await repository.version('t', REPLAY, VERSION);
    await repository.moments('t', REPLAY, VERSION);
    await repository.momentAnalysis('t', REPLAY, VERSION, 2);
    expect(request.mock.calls.map(([token, path]) => [token, path])).toEqual([
      ['t', 'rpc/open_my_replay_selection_v2'],
      ['t', 'rpc/read_my_replay_capability_v1'], ['t', 'rpc/list_my_conversation_replays_v1'],
      ['t', 'rpc/read_my_replay_v1'], ['t', 'rpc/read_my_replay_version_v1'],
      ['t', 'rpc/read_my_replay_moments_v2'], ['t', 'rpc/read_my_replay_moment_analysis_v4'],
    ]);
    expect(JSON.parse(request.mock.calls[0][2].body)).toEqual({ p_command_id: COMMAND, p_session_id: SESSION, p_call_id: CALL, p_parts: [{ first: TURN_A, last: TURN_B }] });
    expect(request.mock.calls[0][2].method).toBe('POST');
    for (const [, , init] of request.mock.calls) expect(Object.keys(JSON.parse(init.body)).some((key) => /user|owner|actor|source_class|unit/u.test(key))).toBe(false);
  });

  it('S8B-07 CP2-B G-1: the creator\'s path calls exactly the four creator wrappers (0207; the hint\'s v2 from 0208) on the caller\'s token, never a frozen I-06C core', async () => {
    const request = jest.fn().mockResolvedValue([]);
    const repository = new ReplayRepository({ request } as unknown as SupabaseDataApiService);
    await repository.videoAvailability('t', REPLAY, VERSION);
    await repository.prepareVideoPackage('t', COMMAND, REPLAY, VERSION, 'PUBLISH_TO_PUBLIC_WORLD');
    await repository.publishVideo('t', COMMAND, PACKAGE);
    await repository.unpublishVideo('t', COMMAND, PACKAGE);
    expect(request.mock.calls.map(([token, path, init]) => [token, path, init.method, JSON.parse(init.body)])).toEqual([
      ['t', 'rpc/read_my_replay_video_availability_v2', 'POST', { p_replay_id: REPLAY, p_replay_version_id: VERSION }],
      ['t', 'rpc/prepare_my_replay_video_package_v1', 'POST', { p_command_id: COMMAND, p_replay_id: REPLAY, p_replay_version_id: VERSION, p_destination_action: 'PUBLISH_TO_PUBLIC_WORLD' }],
      ['t', 'rpc/publish_my_replay_video_v1', 'POST', { p_command_id: COMMAND, p_package_id: PACKAGE }],
      ['t', 'rpc/withdraw_my_replay_video_publication_v1', 'POST', { p_command_id: COMMAND, p_package_id: PACKAGE }],
    ]);
  });
});

describe('S7-01 - the Replay module is graphics-independent and isolated', () => {
  const SRC = join(__dirname, '..');
  const sources = (dir: string): string[] => readdirSync(join(SRC, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(SRC, path)).isDirectory()) return sources(path);
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
  });
  const own = sources('replay');

  it('is exactly the expected files', () => {
    expect(own.map((path) => path.replace(/\\/gu, '/')).sort()).toEqual([
      'replay/replay.controller.ts', 'replay/replay.module.ts', 'replay/replay.repository.ts', 'replay/replay.service.ts', 'replay/replay.types.ts',
    ]);
  });

  it.each(own)('%s imports only its own files, auth, the Data API transport and the T-03C historical-projection functions', (path) => {
    const text = readFileSync(join(SRC, path), 'utf8');
    for (const target of [...text.matchAll(/from '([^']+)'/gu)].map((match) => match[1])) {
      expect(target.startsWith('./') || ['@nestjs/common', '@andeel/runtime', '../auth/authenticated-request', '../auth/supabase-auth.guard',
        '../auth/supabase-auth.service', '../conversation/supabase-data-api.service', '../historical-projection/historical-disclosure',
        '../historical-projection/historical-projection-mapper'].includes(target)).toBe(true);
    }
    const code = text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/^\s*\/\/.*$/gmu, '');
    expect(code).not.toMatch(/apps\/mobile|react|skia|reanimated|LivingAnalysis|MapSurface|temporal-navigation|bridge|model-router|service[-_]role/iu);
    expect(code).not.toMatch(/console\.|Logger|captureException|Sentry/u);
    expect(code).not.toMatch(/colou?r|#[0-9a-f]{6}|hsl\(|rgb\(|easing|keyframe/iu);
    // RE-ANCHORED by S8B-07 CP2-B G-1 (the Product Owner's "G-1 FINAL AUTHORIZATION", 2026-11-30): exactly the four 0207
    // creator wrappers, their `publish_available` column and the three frozen I-06C destination words are admitted; every other export, publication,
    // distribution or download name - a frozen I-06C core above all - stays refused, as before.
    // RE-ANCHORED again by REPLAY-DIST-01 M-2c (0208): the hint is read through its truthful v2 wrapper and `publish_state`
    // column INSTEAD of v1's - still exactly four names and one column, and the v1 hint is no longer admitted at all.
    const admitted = code.replace(/'(?:read_my_replay_video_availability_v2|prepare_my_replay_video_package_v1|publish_my_replay_video_v1|withdraw_my_replay_video_publication_v1)'/gu, "''")
      .replace(/\b(?:DOWNLOAD|SHARE_EXTERNALLY|PUBLISH_TO_PUBLIC_WORLD|publish_state)\b/gu, '');
    expect(admitted).not.toMatch(/export_|publish_|distribut|replay_packages|public_bridge|download/iu);
    expect(code).not.toMatch(/prepare_replay_distribution|approve_replay_distribution|authorize_replay_distribution|withdraw_replay_distribution|public_media|service_role/iu);
  });

  it('only the Account module composes it, and the module declares exactly its own controller and providers', () => {
    const importers = sources('.').filter((path) => !path.replace(/\\/gu, '/').startsWith('replay/')
      && readFileSync(join(SRC, path), 'utf8').includes("'../replay/"));
    expect(importers.map((path) => path.replace(/\\/gu, '/'))).toEqual(['account/account.module.ts']);
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, ReplayModule)).toEqual([ReplayController]);
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, ReplayModule) ?? []).toEqual([]);
  });
});
