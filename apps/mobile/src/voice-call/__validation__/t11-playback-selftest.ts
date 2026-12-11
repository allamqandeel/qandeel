/**
 * Task 11 EVALUATION BUILD ONLY (this branch never merges). Which delivery of a spoken reply the iPhone's own player
 * accepts: the paired PC serves one WAV four ways and each is tried with the production player options (and once with
 * `downloadFirst`). Runs only when the PC's sink orders `play`; reports content-free notes.
 */
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function tryOne(name: string, uri: string, downloadFirst: boolean, note: (line: string) => void): Promise<void> {
  const began = Date.now();
  let firstPlayingMs = -1;
  let finished = false;
  let error = '';
  let last = '';
  try {
    const player = createAudioPlayer({ uri, headers: { Authorization: 'Bearer t11-selftest' } }, { updateInterval: 250, downloadFirst });
    const sub = player.addListener('playbackStatusUpdate', (s) => {
      if (s.playing && s.currentTime > 0 && firstPlayingMs < 0) firstPlayingMs = Date.now() - began;
      if (s.didJustFinish) finished = true;
      const e = (s as { error?: string | null }).error;
      if (typeof e === 'string' && e.length > 0) error = e.slice(0, 80);
      last = `state=${String(s.playbackState)} loaded=${String(s.isLoaded)} buf=${String(s.isBuffering)} at=${s.currentTime.toFixed(2)} dur=${Number.isFinite(s.duration) ? s.duration.toFixed(2) : 'inf'}`;
    });
    player.play();
    const deadline = Date.now() + 14_000;
    while (!finished && error === '' && Date.now() < deadline) await wait(100);
    sub.remove();
    try { player.pause(); } catch { /* gone */ }
    player.release();
  } catch (thrown) {
    error = `threw ${thrown instanceof Error ? thrown.message.slice(0, 80) : 'non-error'}`;
  }
  note(`playtest ${name} dl=${String(downloadFirst)} firstPlayingMs=${firstPlayingMs} finished=${String(finished)} ms=${Date.now() - began} ${last} err=${error}`);
}

export async function runPlaybackSelfTest(sink: string, note: (line: string) => void): Promise<void> {
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: 'doNotMix' });
  for (const shape of ['chunked', 'length', 'range'] as const) await tryOne(shape, `${sink}/selftest-wav/${shape}`, false, note);
  await tryOne('chunked', `${sink}/selftest-wav/chunked`, true, note);
  note('playtest END');
}
