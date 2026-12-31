/** R3 WP3 (`QAN-BL-MOB-02`) — Send empties the composer; no sent word returns and no new letter is lost. */
import { act, renderHook } from '@testing-library/react-native';
import { useState } from 'react';

import { newAfterSent, SENT_ECHO_MS, useComposerInput } from '../composer-input';

async function composer() {
  const sent: string[] = [];
  const values: string[] = [];
  const hook = await renderHook(() => {
    const [draft, setDraft] = useState('');
    const input = useComposerInput({ draft, setDraft, send: () => { sent.push(draft); setDraft(''); } });
    values.push(input.value);
    return { ...input, draft };
  });
  const type = (text: string) => act(async () => hook.result.current.onChangeText(text));
  const send = () => act(async () => hook.result.current.onSend());
  return { hook, sent, values, type, send, draft: () => hook.result.current.draft };
}

describe('MOB-02', () => {
  afterEach(() => jest.restoreAllMocks());

  it('a letter typed before the field was emptied keeps only itself, letter after letter, and the field is never emptied under the typing', async () => {
    const h = await composer();
    await h.type('مرحبا يا صديقي');
    await h.send();
    h.values.length = 0;
    await h.type('مرحبا يا صديقيك');
    expect(h.draft()).toBe('ك');
    // On Android an emptied field restarts the keyboard, and a letter typed then is lost.
    expect(h.values).toEqual(['ك']);
    await h.type('مرحبا يا صديقيكي');
    expect(h.draft()).toBe('كي');
    await h.type('كيف');
    await h.type('كيف حالك');
    expect(h.draft()).toBe('كيف حالك');
    await h.send();
    expect(h.sent).toEqual(['مرحبا يا صديقي', 'كيف حالك']);
  });

  it('the person’s own writing is never taken for it: the same word again, a new word, and anything later', async () => {
    const h = await composer();
    await h.type('k');
    await h.send();
    await h.type('k');
    expect(h.draft()).toBe('k');
    await h.type('kk');
    expect(h.draft()).toBe('kk');
    await h.send();
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now + SENT_ECHO_MS + 1);
    await h.type('kk again');
    expect(h.draft()).toBe('kk again');
    expect(newAfterSent('ok', 'ok')).toBeNull();
  });
});
