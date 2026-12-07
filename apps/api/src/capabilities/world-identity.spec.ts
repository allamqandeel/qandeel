import { TEXT_V1_BEHAVIORAL_GUIDANCE, withWorldNeutralPersonality } from '../conversation/behavioral-response-policy.service';
import { SAFETY_HUMOUR_SUSPENSION_LINE } from '../interaction-preferences/interaction-preference-guidance';
import { assemblePublicQandeelRequest, PUBLIC_QANDEEL_FRAME } from '../public-world/public-qandeel-model-input';
import { assembleSharedConversationRequest, SHARED_CONVERSATION_FRAME } from '../shared-world/shared-conversation-model-input';
import { CAPABILITY_CONTAINER, QANDEEL_ACTION_KINDS } from './qandeel-capability-catalogue';
import { QANDEEL_IDENTITY_GUIDANCE, QANDEEL_INITIATIVE_GUIDANCE, QANDEEL_STANDING_PREFERENCE_GUIDANCE } from './qandeel-self-knowledge';
import {
  QANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE, QANDEEL_SHARED_WORLD_ROLE_GUIDANCE, QANDEEL_WORLD_IDENTITY_GUIDANCE, withWorldIdentity,
} from './world-identity';

/** RECOVERY-01 Task 9 v1.1 §9 — QANDEEL's identity and role in a Shared World and a Public discussion, never Personal. */
describe('World identity (ID-T9-W1 … W3)', () => {
  const SHARED_PREFIX = `${TEXT_V1_BEHAVIORAL_GUIDANCE}\n${SHARED_CONVERSATION_FRAME}`;
  const PUBLIC_PREFIX = `${TEXT_V1_BEHAVIORAL_GUIDANCE}\n${PUBLIC_QANDEEL_FRAME}`;

  it('follows the frozen world-neutral guidance unchanged, then the identity and the World\'s own role; the suspension stays last', () => {
    expect(withWorldIdentity(SHARED_PREFIX, 'SHARED', false))
      .toBe([withWorldNeutralPersonality(SHARED_PREFIX, false), QANDEEL_WORLD_IDENTITY_GUIDANCE, QANDEEL_SHARED_WORLD_ROLE_GUIDANCE].join('\n\n'));
    expect(withWorldIdentity(PUBLIC_PREFIX, 'PUBLIC', false))
      .toBe([withWorldNeutralPersonality(PUBLIC_PREFIX, false), QANDEEL_WORLD_IDENTITY_GUIDANCE, QANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE].join('\n\n'));
    for (const [prefix, world] of [[SHARED_PREFIX, 'SHARED'], [PUBLIC_PREFIX, 'PUBLIC']] as const) {
      const guided = withWorldIdentity(prefix, world, true);
      expect(guided).toBe(`${withWorldIdentity(prefix, world, false)}\n\n${SAFETY_HUMOUR_SUSPENSION_LINE}`);
      expect(guided.split(SAFETY_HUMOUR_SUSPENSION_LINE)).toHaveLength(2);
    }
  });

  it('each World carries only its own role', () => {
    const shared = withWorldIdentity(SHARED_PREFIX, 'SHARED', false);
    const publicGuidance = withWorldIdentity(PUBLIC_PREFIX, 'PUBLIC', false);
    expect(shared).not.toContain(QANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE);
    expect(publicGuidance).not.toContain(QANDEEL_SHARED_WORLD_ROLE_GUIDANCE);
  });

  it('no Personal self-knowledge reaches a World: no capability list, no action or preference grammar, no Personal identity line', () => {
    for (const guidance of [withWorldIdentity(SHARED_PREFIX, 'SHARED', false), withWorldIdentity(PUBLIC_PREFIX, 'PUBLIC', true)]) {
      expect(guidance).not.toContain(`<${CAPABILITY_CONTAINER}>`);
      expect(guidance).not.toContain('[[act:');
      expect(guidance).not.toContain('[[pref:');
      for (const kind of QANDEEL_ACTION_KINDS) expect(guidance).not.toContain(kind);
      for (const personal of [QANDEEL_IDENTITY_GUIDANCE, QANDEEL_INITIATIVE_GUIDANCE, QANDEEL_STANDING_PREFERENCE_GUIDANCE]) {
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
    const p = assemblePublicQandeelRequest({
      versionId: 'v', meaning: 'm', primaryThemes: [], secondaryThemes: [], content: [], earlierResponses: [], related: [],
      posts: [{ id: 'p', ordinal: 1, invoking: true, text: '@qandeel انت مين؟' }],
    })!;
    expect(p.behavioralGuidance).toBe(withWorldIdentity(PUBLIC_PREFIX, 'PUBLIC', false));
  });

  it('states truthful limits: no preparing or carrying out anything from a World, and no knowledge of private conversations', () => {
    expect(QANDEEL_WORLD_IDENTITY_GUIDANCE).toContain('nothing from anyone\'s private conversation');
    expect(QANDEEL_SHARED_WORLD_ROLE_GUIDANCE).toContain('you cannot prepare or carry out anything for them from here');
    expect(QANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE).toContain('you cannot publish, change or remove anything');
    // Scripts no reply and names no trigger word.
    for (const line of [QANDEEL_WORLD_IDENTITY_GUIDANCE, QANDEEL_SHARED_WORLD_ROLE_GUIDANCE, QANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE]) {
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
