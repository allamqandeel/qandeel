/**
 * R3 WP3 (`QAN-BL-MOB-02`) — the composer empties at once on Send, no sent word comes back, and no new letter is lost.
 *
 * Cause (R3 WP0, on a device): a letter typed between Send and the native clear makes the clear out of date, so the field
 * drops it; the next change then carries the SENT words with the new letters behind them. That change is recognised here (it
 * begins with the words just sent) and only what is new of it is kept.
 *
 * The field is given the new letters directly, never emptied again first: on Android emptying a field restarts the
 * keyboard's connection to it, and a letter typed during that restart is lost (measured, R3 WP3 record §4).
 */
import { useCallback, useRef } from 'react';

/** A change older than this after Send (or after the last recognised one) is the person's own, whatever it begins with. */
export const SENT_ECHO_MS = 1500;

/** What is new in `text`, when it is the sent words with something behind them; null when it is the person's own writing. */
export function newAfterSent(sent: string, text: string): string | null {
  return text.length > sent.length && text.startsWith(sent) ? text.slice(sent.length) : null;
}

export function useComposerInput({ draft, setDraft, send }: { readonly draft: string; readonly setDraft: (text: string) => void; readonly send: () => void }) {
  const sent = useRef<{ readonly words: string; readonly until: number } | null>(null);
  const onChangeText = useCallback((text: string) => {
    const echo = sent.current;
    if (echo !== null) {
      const fresh = Date.now() <= echo.until ? newAfterSent(echo.words, text) : null;
      sent.current = fresh === null ? null : { words: echo.words, until: Date.now() + SENT_ECHO_MS };
      setDraft(fresh ?? text);
      return;
    }
    setDraft(text);
  }, [setDraft]);
  const onSend = useCallback(() => {
    sent.current = { words: draft, until: Date.now() + SENT_ECHO_MS };
    send();
  }, [draft, send]);
  return { value: draft, onChangeText, onSend };
}
