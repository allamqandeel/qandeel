import {
  BRAND_CONTINUITY_GUIDANCE, BRAND_NAME_AR, BRAND_NAME_EN, FORMER_BRAND_NAME_AR, FORMER_BRAND_NAME_EN,
} from './brand-identity';
import { PERSONAL_IDENTITY } from '../conversation/personal-reply-instructions';
import { ANDEEL_WORLD_IDENTITY_GUIDANCE } from './world-identity';
import { interpretMemoryControl } from '../memory/memory-control.interpreter';
import {
  interpretInteractionPreferenceCommand, interpretLegacyInteractionPreference,
} from '../interaction-preferences/interaction-preference-command.interpreter';
import { LOCK_SCREEN_COPY } from '../push/push-projection';

/**
 * ANDEEL — OFFICIAL BRAND IDENTITY MIGRATION-01 (Product Owner, 2026-12-19): the assistant is ANDEEL (أنديل) on every
 * surface whose identity line the API writes (Personal text, voice messages and live calls share the Personal identity;
 * Shared and Public World share the World identity), the identity comes from the one canonical source, and the former
 * name is still understood without ever being required.
 */
describe('ANDEEL brand identity (canonical source)', () => {
  it('names the official identity exactly', () => {
    expect(BRAND_NAME_EN).toBe('ANDEEL');
    expect(BRAND_NAME_AR).toBe('أنديل');
    expect(FORMER_BRAND_NAME_EN).toBe('QANDEEL');
    expect(FORMER_BRAND_NAME_AR).toBe('قنديل');
  });

  it('Personal (text, voice messages, live calls): the assistant is ANDEEL (أنديل), and the former name is only recognised', () => {
    expect(PERSONAL_IDENTITY.startsWith('You are ANDEEL (أنديل), the intelligence of the ANDEEL app')).toBe(true);
    expect(PERSONAL_IDENTITY).not.toMatch(/you are QANDEEL|of the QANDEEL app/iu);
    expect(PERSONAL_IDENTITY).toContain('Your name was QANDEEL (قنديل) until 19 December 2026; it is now ANDEEL (أنديل).');
    expect(PERSONAL_IDENTITY).toContain('Someone may still use the former name, and labels in the data may still read QANDEEL: both mean you. Refer to yourself as ANDEEL.');
  });

  it('Shared and Public World: the assistant is ANDEEL (أنديل), and the former name is only recognised', () => {
    const guidance = ANDEEL_WORLD_IDENTITY_GUIDANCE;
    expect(guidance.startsWith('Who you are: you are ANDEEL (أنديل), the intelligence of the ANDEEL app')).toBe(true);
    expect(guidance).not.toContain('you are QANDEEL');
    expect(guidance).not.toContain('of the QANDEEL app');
    expect(guidance.endsWith(BRAND_CONTINUITY_GUIDANCE)).toBe(true);
    expect(BRAND_CONTINUITY_GUIDANCE).toContain('Always refer to yourself as ANDEEL (أنديل)');
    expect(BRAND_CONTINUITY_GUIDANCE).toContain('mention the former name only if someone asks about it');
  });

  it('the server-written notification titles carry the new name', () => {
    expect(LOCK_SCREEN_COPY.generic.QANDEEL).toEqual({ ar: 'رسالة من أنديل', en: 'A message from ANDEEL' });
    expect(LOCK_SCREEN_COPY.title.QANDEEL).toEqual({ ar: 'أنديل', en: 'ANDEEL' });
  });

  it.each(['أنديل، انت فاكر عني ايه', 'يا أنديل انت فاكر عني ايه', 'انديل، انت فاكر عني ايه', 'andeel, what do you remember about me?',
    'قنديل، انت فاكر عني ايه'])('a memory question addressed by name, new or former, is understood: %s', (content) => {
    expect(interpretMemoryControl(content)).toEqual({ kind: 'INSPECT' });
  });

  it.each(['يا أنديل', 'أنديل', 'يا انديل', 'andeel', 'يا قنديل', 'qandeel'])(
    'a preference prefixed with the name «%s» reads as the same command', (name) => {
      const base = /[a-z]/u.test(name) ? 'always be brief' : 'دايما كلمني بالإنجليزي'; // the command's language follows its words
      expect(interpretInteractionPreferenceCommand(`${name} ${base}`)).toEqual(interpretInteractionPreferenceCommand(base));
      expect(interpretLegacyInteractionPreference(`${name} ${base}`)).toEqual(interpretLegacyInteractionPreference(base));
    });
});
