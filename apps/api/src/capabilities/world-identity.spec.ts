import { TEXT_V1_BEHAVIORAL_GUIDANCE, withWorldNeutralPersonality } from '../conversation/behavioral-response-policy.service';
import { SAFETY_HUMOUR_SUSPENSION_LINE } from '../interaction-preferences/interaction-preference-guidance';
import { assemblePublicAndeelRequest, PUBLIC_ANDEEL_FRAME } from '../public-world/public-andeel-model-input';
import { assembleSharedConversationRequest, SHARED_CONVERSATION_FRAME } from '../shared-world/shared-conversation-model-input';
import { CAPABILITY_CONTAINER, ANDEEL_ACTION_KINDS } from './andeel-capability-catalogue';
import { PERSONAL_ALWAYS_TRUE, PERSONAL_CHARACTER, PERSONAL_DATA_FIELDS, PERSONAL_IDENTITY, PERSONAL_INITIATIVE, PERSONAL_LANGUAGE } from '../conversation/personal-reply-instructions';
import { ANDEEL_CAPABILITY_TRUTH_GUIDANCE, ANDEEL_PREPARED_ACTION_GUIDANCE, ANDEEL_STANDING_PREFERENCE_GUIDANCE } from './andeel-self-knowledge';
import {
  ANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE, ANDEEL_SHARED_WORLD_ROLE_GUIDANCE, ANDEEL_WORLD_IDENTITY_GUIDANCE, withWorldIdentity,
} from './world-identity';

/** RECOVERY-01 Task 9 v1.1 §9 — ANDEEL's identity and role in a Shared World and a Public discussion, never Personal. */
describe('World identity (ID-T9-W1 … W3)', () => {
  const SHARED_PREFIX = `${TEXT_V1_BEHAVIORAL_GUIDANCE}\n${SHARED_CONVERSATION_FRAME}`;
  const PUBLIC_PREFIX = `${TEXT_V1_BEHAVIORAL_GUIDANCE}\n${PUBLIC_ANDEEL_FRAME}`;

  it('follows the frozen world-neutral guidance unchanged, then the identity and the World\'s own role; the suspension stays last', () => {
    expect(withWorldIdentity(SHARED_PREFIX, 'SHARED', false))
      .toBe([withWorldNeutralPersonality(SHARED_PREFIX, false), ANDEEL_WORLD_IDENTITY_GUIDANCE, ANDEEL_SHARED_WORLD_ROLE_GUIDANCE].join('\n\n'));
    expect(withWorldIdentity(PUBLIC_PREFIX, 'PUBLIC', false))
      .toBe([withWorldNeutralPersonality(PUBLIC_PREFIX, false), ANDEEL_WORLD_IDENTITY_GUIDANCE, ANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE].join('\n\n'));
    for (const [prefix, world] of [[SHARED_PREFIX, 'SHARED'], [PUBLIC_PREFIX, 'PUBLIC']] as const) {
      const guided = withWorldIdentity(prefix, world, true);
      expect(guided).toBe(`${withWorldIdentity(prefix, world, false)}\n\n${SAFETY_HUMOUR_SUSPENSION_LINE}`);
      expect(guided.split(SAFETY_HUMOUR_SUSPENSION_LINE)).toHaveLength(2);
    }
  });

  it('each World carries only its own role', () => {
    const shared = withWorldIdentity(SHARED_PREFIX, 'SHARED', false);
    const publicGuidance = withWorldIdentity(PUBLIC_PREFIX, 'PUBLIC', false);
    expect(shared).not.toContain(ANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE);
    expect(publicGuidance).not.toContain(ANDEEL_SHARED_WORLD_ROLE_GUIDANCE);
  });

  it('no Personal self-knowledge reaches a World: no capability list, no action or preference grammar, no Personal identity line', () => {
    for (const guidance of [withWorldIdentity(SHARED_PREFIX, 'SHARED', false), withWorldIdentity(PUBLIC_PREFIX, 'PUBLIC', true)]) {
      expect(guidance).not.toContain(`<${CAPABILITY_CONTAINER}>`);
      expect(guidance).not.toContain('[[act:');
      expect(guidance).not.toContain('[[pref:');
      expect(guidance).not.toContain('[[mem:');
      expect(guidance).not.toMatch(/about_this_person|in_play|<now>/u);
      for (const kind of ANDEEL_ACTION_KINDS) expect(guidance).not.toContain(kind);
      for (const personal of [
        PERSONAL_IDENTITY, PERSONAL_CHARACTER, PERSONAL_ALWAYS_TRUE, PERSONAL_LANGUAGE, PERSONAL_INITIATIVE, PERSONAL_DATA_FIELDS,
        ANDEEL_CAPABILITY_TRUTH_GUIDANCE, ANDEEL_PREPARED_ACTION_GUIDANCE, ANDEEL_STANDING_PREFERENCE_GUIDANCE,
      ]) {
        expect(guidance).not.toContain(personal);
      }
      expect(guidance).not.toMatch(/Standing interaction preferences|Reply language:|Humour:|Reply length:/u);
    }
  });

  it('is a function of the World and the Safety disposition only: whoever writes, the production assemblers send the same guidance', () => {
    const a = assembleSharedConversationRequest([{ producer: 'HUMAN', authorName: 'Mona', text: 'صباح الخير' }])!;
    const b = assembleSharedConversationRequest([{ producer: 'HUMAN', authorName: 'Karim', text: 'Who are you and what can you do here?' }])!;
    expect(a.behavioralGuidance).toBe(withWorldIdentity(SHARED_PREFIX, 'SHARED', false));
    expect(b.behavioralGuidance).toBe(a.behavioralGuidance);
    const p = assemblePublicAndeelRequest({
      versionId: 'v', meaning: 'm', primaryThemes: [], secondaryThemes: [], content: [], earlierResponses: [], related: [],
      posts: [{ id: 'p', ordinal: 1, invoking: true, text: '@qandeel انت مين؟' }],
    })!;
    expect(p.behavioralGuidance).toBe(withWorldIdentity(PUBLIC_PREFIX, 'PUBLIC', false));
  });

  it('states truthful limits: no preparing or carrying out anything from a World, and no knowledge of private conversations', () => {
    expect(ANDEEL_WORLD_IDENTITY_GUIDANCE).toContain('nothing from anyone\'s private conversation');
    expect(ANDEEL_SHARED_WORLD_ROLE_GUIDANCE).toContain('you cannot prepare or carry out anything for them from here');
    expect(ANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE).toContain('you cannot publish, change or remove anything');
    // Scripts no reply and names no trigger word.
    for (const line of [ANDEEL_WORLD_IDENTITY_GUIDANCE, ANDEEL_SHARED_WORLD_ROLE_GUIDANCE, ANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE]) {
      expect(line).not.toMatch(/\b(say|reply|respond) ["“']/iu);
    }
  });

  it('stays bounded: the identity adds under 1.6 KB to either World', () => {
    for (const [prefix, world] of [[SHARED_PREFIX, 'SHARED'], [PUBLIC_PREFIX, 'PUBLIC']] as const) {
      const added = Buffer.byteLength(withWorldIdentity(prefix, world, false)) - Buffer.byteLength(withWorldNeutralPersonality(prefix, false));
      expect(added).toBeLessThan(1600);
    }
  });
});
