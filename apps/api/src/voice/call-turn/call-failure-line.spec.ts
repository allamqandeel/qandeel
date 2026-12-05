import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OpusPacketDecoder } from '../call/codec/opus-codec';
import { pcmToWav, wavToPcm } from '../listen/wav';
import {
  CALL_RECOVERY_LINES, callFailureLine, callRecoveryLineId, failureLineFor, loadCallRecoveryLines, VOICE_CALL_RECOVERY_DIR,
  type CallRecoveryCause, type CallRecoveryLineId,
} from './call-failure-line';

/** A synthetic tone (never a voice, never a provider): `ms` of a 440 Hz sine at 24 kHz. */
const tone = (ms: number): Buffer => {
  const samples = (24_000 * ms) / 1000;
  const pcm = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i += 1) pcm.writeInt16LE(Math.round(8_000 * Math.sin((2 * Math.PI * 440 * i) / 24_000)), i * 2);
  return pcm;
};
const IDS = Object.keys(CALL_RECOVERY_LINES) as CallRecoveryLineId[];
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

function installed(mutate: (manifest: { lines: Record<string, { text: string; file: string; sha256: string; contentType: string }> }) => void = () => undefined): string {
  const dir = mkdtempSync(join(tmpdir(), 'ctkl-call-recovery-'));
  const lines: Record<string, { text: string; file: string; sha256: string; contentType: string }> = {};
  IDS.forEach((id, i) => {
    const wav = pcmToWav(tone(20 * (i + 1)), 24_000);
    const file = `${id.toLowerCase()}.wav`;
    writeFileSync(join(dir, file), wav);
    lines[id] = { text: CALL_RECOVERY_LINES[id].text, file, sha256: digest(wav), contentType: 'audio/wav' };
  });
  const manifest = { set: 'CALL-RECOVERY', state: 'INSTALLED', lines };
  mutate(manifest);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  return dir;
}

describe('CTKL-01 QAN-BL-VOICE-10 the call recovery lines (supersede S8B-05 CP4 single F-01 in calls)', () => {
  it('reads only a canonical 16-bit mono WAV at the rate asked; anything else is refused', () => {
    const pcm = tone(30);
    expect(wavToPcm(pcmToWav(pcm, 24_000), 24_000).equals(pcm)).toBe(true);
    expect(() => wavToPcm(pcmToWav(pcm, 16_000), 24_000)).toThrow('WAV_UNSUPPORTED');
    expect(() => wavToPcm(pcmToWav(pcm, 24_000).subarray(0, 50), 24_000)).toThrow('WAV_UNSUPPORTED');
    expect(() => wavToPcm(Buffer.alloc(100), 24_000)).toThrow('WAV_UNSUPPORTED');
  });

  it('carries the Product Owner approved Egyptian copy verbatim, and F-01 approved English line for English', () => {
    expect(CALL_RECOVERY_LINES['CALL-R-01'].text).toBe('معلش، حصلت مشكلة في الاتصال لحظة.');
    expect(CALL_RECOVERY_LINES['CALL-R-02'].text).toBe('ممكن تكمل، أنا معاك.');
    expect(CALL_RECOVERY_LINES['CALL-R-03'].text).toBe('في مشكلة مؤقتة، خلينا نحاول تاني.');
    expect(CALL_RECOVERY_LINES['CALL-R-EN'].text).toBe("The spoken reply couldn't be completed. Writing is available.");
  });

  it('chooses the truthful line per failure; the person interrupting has none', () => {
    const table: Array<[CallRecoveryCause, CallRecoveryLineId | null]> = [
      ['TRANSIENT', 'CALL-R-03'], ['TIMEOUT', 'CALL-R-03'], ['SPEECH', 'CALL-R-01'], ['UNAVAILABLE', 'CALL-R-01'],
      ['PERMANENT', 'CALL-R-02'], ['REFUSAL', 'CALL-R-02'], ['UNKNOWN', 'CALL-R-02'], ['INTERRUPTED', null],
    ];
    for (const [cause, id] of table) {
      expect(callRecoveryLineId(cause, 'ar')).toBe(id);
      expect(callRecoveryLineId(cause, 'en')).toBe(id === null ? null : 'CALL-R-EN');
    }
  });

  it('is null while not installed: nothing is played', () => {
    expect(callFailureLine({ state: 'NOT_INSTALLED' })).toBeNull();
    expect(failureLineFor(null, 'TRANSIENT', 'مرحبا')).toBeNull();
  });

  it('loads every line pinned by its sha256 and approved text; a wrong digest, text, or set refuses to load', () => {
    const good = installed();
    const wrongText = installed((m) => { m.lines['CALL-R-02']!.text = 'غير معتمد'; });
    const wrongDigest = installed((m) => { m.lines['CALL-R-01']!.sha256 = '0'.repeat(64); });
    const missing = installed((m) => { delete m.lines['CALL-R-EN']; });
    try {
      expect(loadCallRecoveryLines(good).state).toBe('READY');
      expect(() => loadCallRecoveryLines(wrongText)).toThrow('CALL_RECOVERY_MANIFEST_INVALID');
      expect(() => loadCallRecoveryLines(wrongDigest)).toThrow('CALL_RECOVERY_DIGEST_MISMATCH');
      expect(() => loadCallRecoveryLines(missing)).toThrow('CALL_RECOVERY_MANIFEST_INVALID');
    } finally {
      for (const dir of [good, wrongText, wrongDigest, missing]) rmSync(dir, { recursive: true, force: true });
    }
  });

  it('encodes each line once as 20 ms Opus 24 kHz packets (the last completed with silence), chosen by cause and the words of the exchange', () => {
    const dir = installed();
    try {
      const line = callFailureLine(loadCallRecoveryLines(dir))!;
      expect(IDS.map((id) => line[id].length)).toEqual([1, 2, 3, 4]);
      const decoder = new OpusPacketDecoder(24_000);
      try {
        for (const packet of line['CALL-R-03']) expect(decoder.decode(packet).length).toBe(960);
      } finally {
        decoder.close();
      }
      expect(failureLineFor(line, 'TIMEOUT', 'مرحبا يا قنديل')).toEqual({ id: 'CALL-R-03', packets: line['CALL-R-03'] });
      expect(failureLineFor(line, 'TIMEOUT', 'hello there')).toEqual({ id: 'CALL-R-EN', packets: line['CALL-R-EN'] });
      expect(failureLineFor(line, 'INTERRUPTED', 'مرحبا')).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the shipped manifest loads (installed recordings verified, or explicitly NOT_INSTALLED)', () => {
    expect(['READY', 'NOT_INSTALLED']).toContain(loadCallRecoveryLines(VOICE_CALL_RECOVERY_DIR).state);
  });
});
