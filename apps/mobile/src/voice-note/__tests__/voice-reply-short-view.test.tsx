/**
 * RECOVERY-01 Task 9.1 (R-4, D-T91-6) — the spoken reply's control says when its audio stopped before the text ended, and
 * only then: once the voice has played to the end of what exists (ENDED), in the reader's language, beside the replay
 * control. A reply heard whole, one still playing, or one that cannot play shows no such line.
 */
import { render } from '@testing-library/react-native';

import type { ChromeLanguage } from '../../orientation-chrome';
import { VOICE_REPLY_SHORT_ROW, voiceNoteText } from '../voice-note-copy';
import type { VoiceNoteSession } from '../voice-note-session';
import type { VoiceReplyItem } from '../voice-reply';
import { VoiceReplyControl } from '../VoiceNoteViews';

jest.mock('expo-sqlite/kv-store', () => ({ SQLiteStorage: jest.fn() }));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));

const TURN = 't0000000-0000-4000-8000-000000000001';

async function control(item: Partial<VoiceReplyItem>, language: ChromeLanguage) {
  const reply: VoiceReplyItem = { turnId: TURN, replyId: 'r1', text: 'نص', phase: 'ENDED', final: true, audioShort: false, ...item };
  const state = { replies: { [TURN]: reply } };
  const session = { replies: { getState: () => state, subscribe: () => () => undefined, toggle: jest.fn() } } as unknown as VoiceNoteSession;
  return await render(<VoiceReplyControl session={session} turnId={TURN} language={language} />);
}

describe.each<ChromeLanguage>(['ar', 'en'])('R-4 — the short-audio line (%s)', (language) => {
  it('ENDED and short: the line is shown, the replay control stays', async () => {
    const view = await control({ phase: 'ENDED', audioShort: true }, language);
    expect(view.getByTestId(`qandeel-voice-reply-${TURN}-short`).props.children).toBe(voiceNoteText('V91-01', language));
    expect(view.getByTestId(`qandeel-voice-reply-${TURN}-control`)).toBeTruthy();
    expect(view.queryByTestId(`qandeel-voice-reply-${TURN}-failed`)).toBeNull();
  });

  it('heard whole, still playing, paused, or unable to play: no such line', async () => {
    for (const item of [
      { phase: 'ENDED', audioShort: false }, { phase: 'PLAYING', audioShort: true }, { phase: 'PAUSED', audioShort: true }, { phase: 'FAILED', audioShort: false },
    ] as const) {
      expect((await control(item, language)).queryByTestId(`qandeel-voice-reply-${TURN}-short`)).toBeNull();
    }
  });
});

it('R-4 — the row promises nothing the phone cannot do (no "rest", "again" or "retry"), and it is the one row V91-01', () => {
  expect(VOICE_REPLY_SHORT_ROW.id).toBe('V91-01');
  expect(VOICE_REPLY_SHORT_ROW.en).not.toMatch(/rest of|again|retry|try/iu);
  expect(VOICE_REPLY_SHORT_ROW.ar).not.toMatch(/باقي|بقية|مرة أخرى|حاول/u);
});
