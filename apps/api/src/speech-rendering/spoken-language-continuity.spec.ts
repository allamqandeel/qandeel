import { composeSpeechStyle, QANDEEL_VOICE_IDENTITY_EGYPTIAN_ARABIC, QANDEEL_VOICE_IDENTITY_UNSTATED_LANGUAGE, type SpeechPerformance } from './speech-performance';
import {
  describeSpokenLanguage, inEffectPerformance, SpokenLanguageContinuity, spokenLanguageInEffectLine, spokenLanguageOfPreference,
  withSpokenLanguageInEffect,
} from './spoken-language-continuity';

const performance = (language: string | null, direction?: string): SpeechPerformance =>
  ({ language, directions: direction === undefined ? [] : [{ at: 0, text: direction }], sensitive: false });

describe('RECOVERY-01 Task 10 (QRE-02 correction, Workstream A): the spoken language in effect in a conversation', () => {
  it('nothing is in effect before a declaration when the person holds no durable reply-language preference', () => {
    const continuity = new SpokenLanguageContinuity();
    expect(continuity.inEffect('c1', 'DEFAULT')).toBeNull();
    // The reply is then spoken exactly as before: the identity follows the text.
    const spoken = inEffectPerformance(performance(null), continuity.inEffect('c1', 'DEFAULT'));
    expect(composeSpeechStyle(spoken.language, null, false)).toBe(QANDEEL_VOICE_IDENTITY_UNSTATED_LANGUAGE);
  });

  it('the QRE-02 defect: a reply that declares no language is spoken in the established Egyptian Arabic, on every later turn', () => {
    const continuity = new SpokenLanguageContinuity();
    continuity.declare('c1', 'ar-EG');
    for (let turn = 0; turn < 12; turn += 1) {
      const inEffect = continuity.inEffect('c1', 'DEFAULT');
      const reply = performance(null);
      continuity.declare('c1', reply.language);
      const spoken = inEffectPerformance(reply, inEffect);
      expect(spoken.language).toBe('ar-EG');
      expect(composeSpeechStyle(spoken.language, null, false)).toBe(QANDEEL_VOICE_IDENTITY_EGYPTIAN_ARABIC);
    }
  });

  it('carries the language only: each reply keeps its own fresh directions, and a reply without one gets none invented', () => {
    const continuity = new SpokenLanguageContinuity();
    continuity.declare('c1', 'ar-EG');
    const directed = inEffectPerformance(performance(null, 'Lower, slower, with a quiet pause before the last word.'), continuity.inEffect('c1', 'DEFAULT'));
    expect(directed).toEqual({ language: 'ar-EG', directions: [{ at: 0, text: 'Lower, slower, with a quiet pause before the last word.' }], sensitive: false });
    expect(inEffectPerformance(performance(null), 'ar-EG').directions).toEqual([]);
    const sensitive: SpeechPerformance = { language: null, directions: [], sensitive: true };
    expect(inEffectPerformance(sensitive, 'ar-EG')).toEqual({ language: 'ar-EG', directions: [], sensitive: true });
  });

  it('an intentional change is followed at once and then stays in effect', () => {
    const continuity = new SpokenLanguageContinuity();
    continuity.declare('c1', 'ar-EG');
    // The reply that changes the language declares it: it is spoken in the new language, not the old one.
    const switching = performance('en', 'Bright and direct.');
    const before = continuity.inEffect('c1', 'DEFAULT');
    continuity.declare('c1', switching.language);
    expect(inEffectPerformance(switching, before).language).toBe('en');
    expect(continuity.inEffect('c1', 'DEFAULT')).toBe('en');
    continuity.declare('c1', null);
    expect(continuity.inEffect('c1', 'DEFAULT')).toBe('en');
    continuity.declare('c1', 'ar');
    expect(continuity.inEffect('c1', 'DEFAULT')).toBe('ar');
  });

  it('the durable preference is in effect until the conversation declares a language; a declaration then leads', () => {
    const continuity = new SpokenLanguageContinuity();
    expect(continuity.inEffect('c1', 'EGYPTIAN_ARABIC')).toBe('ar-EG');
    expect(inEffectPerformance(performance(null), continuity.inEffect('c1', 'EGYPTIAN_ARABIC')).language).toBe('ar-EG');
    continuity.declare('c1', 'en');
    expect(continuity.inEffect('c1', 'EGYPTIAN_ARABIC')).toBe('en');
    expect(['DEFAULT', 'EGYPTIAN_ARABIC', 'MODERN_STANDARD_ARABIC', 'LEVANTINE_ARABIC', 'GULF_ARABIC', 'MAGHREBI_ARABIC', 'ENGLISH'].map((p) => spokenLanguageOfPreference(p as never)))
      .toEqual([null, 'ar-EG', 'ar', 'ar-LB', 'ar-SA', 'ar-MA', 'en']);
  });

  it('is kept per conversation, survives a reconnection of the same conversation, and ignores what is not a language tag', () => {
    const continuity = new SpokenLanguageContinuity();
    continuity.declare('c1', 'ar-EG');
    continuity.declare('c2', 'en');
    continuity.declare('c1', 'not a tag');
    continuity.declare('c1', '');
    // A reconnected call asks again with the same conversation id: the state is the conversation's, not the connection's.
    expect(continuity.inEffect('c1', 'DEFAULT')).toBe('ar-EG');
    expect(continuity.inEffect('c2', 'DEFAULT')).toBe('en');
    expect(continuity.inEffect('c3', 'DEFAULT')).toBeNull();
  });

  it('expires with the conversation\'s inactivity and is bounded', () => {
    let now = 0;
    const continuity = new SpokenLanguageContinuity(1000, 2, () => now);
    continuity.declare('c1', 'ar-EG');
    now = 900;
    expect(continuity.inEffect('c1', 'DEFAULT')).toBe('ar-EG');
    now = 1800;
    expect(continuity.inEffect('c1', 'DEFAULT')).toBe('ar-EG');
    now = 2801;
    expect(continuity.inEffect('c1', 'DEFAULT')).toBeNull();
    continuity.declare('a', 'ar');
    continuity.declare('b', 'en');
    continuity.declare('c', 'ar-EG');
    expect(continuity.inEffect('a', 'DEFAULT')).toBeNull();
    expect(continuity.inEffect('b', 'DEFAULT')).toBe('en');
    expect(continuity.inEffect('c', 'DEFAULT')).toBe('ar-EG');
  });

  it('tells the brain which language is in effect in one line, and nothing when none is', () => {
    expect(describeSpokenLanguage('ar-EG')).toBe('ar-EG (Egyptian Arabic)');
    expect(describeSpokenLanguage('ar')).toBe('ar (Modern Standard Arabic)');
    expect(describeSpokenLanguage('en')).toBe('en (English)');
    expect(withSpokenLanguageInEffect('GUIDANCE', null)).toBe('GUIDANCE');
    expect(withSpokenLanguageInEffect('GUIDANCE', 'ar-EG')).toBe(`GUIDANCE\n\n${spokenLanguageInEffectLine('ar-EG')}`);
    expect(spokenLanguageInEffectLine('ar-EG')).toContain('currently speaking ar-EG (Egyptian Arabic)');
  });
});
