import { StewardshipRepository, readStewardshipWorld } from './stewardship.repository';
import { EPISODE, NOW, OLD, SESSION_A, T, U } from './stewardship-world.fixture';
import type { StewardshipActJson } from './stewardship-act-binding';

// Synthetic payloads only. No database is reached: the RPC is a jest function.

const USER = 'dddddddd-dddd-5ddd-8ddd-ddddddddddd1';
const TRIGGER = { userId: USER, sessionId: SESSION_A, episodeId: EPISODE, consentEpoch: 1 };
const RAW = {
  now: NOW,
  episode: { episodeId: EPISODE, sessionId: SESSION_A, endedAt: NOW },
  topics: [{
    threadId: T(1), name: 'a', gist: null, headRevisionId: 'rev-1', establishedAt: OLD, revisedAt: null, revisingEpisodeOpen: false,
    personNamed: true, personReinstated: false, personEvidenceItems: 2, embedding: [0.1, 0.2],
    units: [
      { cuId: U(1), speaker: 'USER', text: 'one', sessionId: SESSION_A, ordinal: 3, committedAt: OLD, hearingDoubtful: true, attributionAuthor: 'PERSON',
        attributionRevisedAt: OLD, attributionEpisodeOpen: false, evidence: [{ itemId: 'i1', itemKind: 'UNIT_ATTRIBUTION', subjectThreadId: T(1), owner: 'STATED' }, { itemId: 'i2', itemKind: 'bad kind', owner: 'STATED' }] },
      { cuId: U(2), speaker: 'ASSISTANT', text: 'two', sessionId: SESSION_A, ordinal: 4, committedAt: OLD, hearingDoubtful: true },
      { cuId: U(3), speaker: 'SYSTEM', text: 'three', sessionId: SESSION_A, ordinal: 5, committedAt: OLD },
      { cuId: U(4), speaker: 'USER', text: 'four', sessionId: SESSION_A, ordinal: 6, committedAt: OLD, attributionRevisedAt: 'not a date' },
    ],
  }, { threadId: T(2), establishedAt: OLD, revisedAt: 'garbage' }, { threadId: T(3) }],
  relations: [{ threadId: T(1), relatedThreadId: T(2), relation: 'PART_OF', author: 'CONSOLIDATION' }, { threadId: T(1), relatedThreadId: T(2), relation: 'SIBLING', author: 'PERSON' }],
  acts: [{ actId: 'act-1', author: 'STEWARDSHIP', kind: 'MERGE', committedAt: OLD, threadIds: [T(1), T(2)], cuIds: [] }, { actId: 'act-2', author: 'X', kind: 'MERGE', committedAt: OLD }],
  actsThisEpisode: 1,
};

describe('readStewardshipWorld (read 1, defensively)', () => {
  it('reads what is well formed and drops what is not; never guesses stability', () => {
    const world = readStewardshipWorld(RAW);
    expect(world).not.toBeNull();
    expect(world!.topics.map((topic) => topic.threadId)).toEqual([T(1)]);
    const [topic] = world!.topics;
    expect(topic).toMatchObject({ name: 'a', gist: null, headRevisionId: 'rev-1', personNamed: true, personEvidenceItems: 2, embedding: [0.1, 0.2], revisingEpisodeOpen: false });
    expect(topic.units.map((unit) => [unit.cuId, unit.speaker, unit.hearingDoubtful, unit.attributionAuthor])).toEqual([[U(1), 'USER', true, 'PERSON'], [U(2), 'ASSISTANT', false, null]]);
    expect(topic.units[0].evidence).toEqual([{ itemId: 'i1', itemKind: 'UNIT_ATTRIBUTION', subjectThreadId: T(1), owner: 'STATED' }]);
    expect(world!.relations).toEqual([{ threadId: T(1), relatedThreadId: T(2), relation: 'PART_OF', author: 'CONSOLIDATION' }]);
    expect(world!.acts.map((act) => act.actId)).toEqual(['act-1']);
    expect(world!.actsThisEpisode).toBe(1);
  });

  it('an episode whose openness is not stated is open; an envelope without now or episode is nothing', () => {
    const world = readStewardshipWorld({ ...RAW, topics: [{ threadId: T(1), establishedAt: OLD }] });
    expect(world!.topics[0].revisingEpisodeOpen).toBe(true);
    expect(readStewardshipWorld({ ...RAW, now: null })).toBeNull();
    expect(readStewardshipWorld({ ...RAW, episode: null })).toBeNull();
    expect(readStewardshipWorld(null)).toBeNull();
  });
});

describe('StewardshipRepository', () => {
  it('reads the world through server_read_stewardship_world_v1 (docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_STEWARDSHIP_DB_READS_v1.md read 1)', async () => {
    const rpc = jest.fn().mockResolvedValue(RAW);
    await new StewardshipRepository({ rpc }).readWorld(TRIGGER);
    expect(rpc).toHaveBeenCalledWith('server_read_stewardship_world_v1', { p_user_id: USER, p_session_id: SESSION_A, p_episode_id: EPISODE });
  });

  it('offers ONE act to server_record_understanding_act_v1 and reads its answer defensively', async () => {
    const act = { actId: 'a', kind: 'RENAME' } as unknown as StewardshipActJson;
    const rpc = jest.fn().mockResolvedValue([{ outcome: 'REJECTED', reason_code: 'ACT_OVERRULES_PERSON', revision_ids: [], established_thread_id: null }]);
    const repository = new StewardshipRepository({ rpc });
    await expect(repository.recordAct(USER, act)).resolves.toEqual({ outcome: 'REJECTED', reasonCode: 'ACT_OVERRULES_PERSON' });
    expect(rpc).toHaveBeenCalledWith('server_record_understanding_act_v1', { p_user_id: USER, p_act: act });
    rpc.mockResolvedValueOnce([{ outcome: 'applied?' }]);
    await expect(repository.recordAct(USER, act)).resolves.toEqual({ outcome: 'UNREADABLE', reasonCode: null });
  });
});
