import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DOWNLINK_OPUS, OpusPacketEncoder } from '../call/codec/opus-codec';
import { AUDIO_PACKET_MS } from '../call/live-call.protocol';
import { failureLineLanguage, SPOKEN_FAILURE_LINE, type FailureLineLanguage } from '../failure-line/spoken-failure-line';
import { wavToPcm } from '../listen/wav';

/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-VOICE-10 / F-01 recovery; the Product Owner's Final Corrective Execution directive,
 * 2026-12-05, §6) — the call's spoken recovery lines, SUPERSEDING S8B-05 CP4's single F-01 line in calls (Listen keeps F-01).
 *
 * A call reply that produced no speech at all is never silent: one short, pre-recorded line tells the person, chosen for
 * what actually happened, then the exchange closes FAILED. The Arabic lines are the Product Owner's approved Egyptian copy,
 * verbatim; an English exchange hears F-01's approved English line (no other English copy is approved). Every line is a
 * local file pinned by its sha256 in `apps/api/fixtures/voice-call-recovery/manifest.json` and verified when loaded (a file
 * that does not match refuses to load); none is synthesized at run time and no model is asked anything.
 *
 * Which line (truthful per failure; nothing is claimed that did not happen):
 *   TRANSIENT, TIMEOUT           the brain failed in a way that may pass (after the router's one bounded retry)  -> CALL-R-03
 *   SPEECH_BUSY                  the speech provider refused for capacity (HTTP 429), or the instance's pace for -> CALL-R-03
 *                                it, inside the segment's budget (RECOVERY-01 Task 11): temporary, not the connection
 *   SPEECH, UNAVAILABLE          the reply's voice, or the call's own services, could not be reached            -> CALL-R-01
 *   PERMANENT, REFUSAL, UNKNOWN  no claim about the cause and no promise that trying again will work           -> CALL-R-02
 *   PROVIDER_NOT_COVERED         ISR-01 AI-01 (0265): the reply's disclosure does not cover the provider - the   -> CALL-R-02
 *                                same line (no claim about the cause), no new words
 *   INTERRUPTED                  the person spoke, or the call is going: no line
 */
export const LIVE_CALL_FAILURE_LINE = Symbol('LIVE_CALL_FAILURE_LINE');

export const CALL_RECOVERY_LINES = Object.freeze({
  'CALL-R-01': Object.freeze({ language: 'ar' as const, text: 'معلش، حصلت مشكلة في الاتصال لحظة.' }),
  'CALL-R-02': Object.freeze({ language: 'ar' as const, text: 'ممكن تكمل، أنا معاك.' }),
  'CALL-R-03': Object.freeze({ language: 'ar' as const, text: 'في مشكلة مؤقتة، خلينا نحاول تاني.' }),
  'CALL-R-EN': Object.freeze({ language: 'en' as const, text: SPOKEN_FAILURE_LINE.en }),
});
export type CallRecoveryLineId = keyof typeof CALL_RECOVERY_LINES;
const LINE_IDS = Object.keys(CALL_RECOVERY_LINES) as CallRecoveryLineId[];

/**
 * Why a call reply produced no speech: the generation's own failure kind (provider-failure.ts, after the router's bounded
 * retry), UNAVAILABLE (the reply could not be prepared: no brain bound, the context or the Safety could not be read or
 * stored), or SPEECH (the text was generated but none of its voice could be produced).
 */
export type CallRecoveryCause = 'TRANSIENT' | 'PERMANENT' | 'TIMEOUT' | 'INTERRUPTED' | 'REFUSAL' | 'UNKNOWN' | 'UNAVAILABLE' | 'SPEECH' | 'SPEECH_BUSY'
  | 'PROVIDER_NOT_COVERED';

export function callRecoveryLineId(cause: CallRecoveryCause, language: FailureLineLanguage): CallRecoveryLineId | null {
  if (cause === 'INTERRUPTED') return null;
  if (language === 'en') return 'CALL-R-EN';
  switch (cause) {
    case 'TRANSIENT': case 'TIMEOUT': case 'SPEECH_BUSY': return 'CALL-R-03';
    case 'SPEECH': case 'UNAVAILABLE': return 'CALL-R-01';
    default: return 'CALL-R-02';
  }
}

export const VOICE_CALL_RECOVERY_DIR = resolve(__dirname, '../../../fixtures/voice-call-recovery');

interface ManifestLine { readonly text: string; readonly file: string; readonly sha256: string; readonly contentType: 'audio/wav' }
interface CallRecoveryManifest {
  readonly set: 'CALL-RECOVERY';
  readonly state: 'NOT_INSTALLED' | 'INSTALLED';
  readonly lines: Readonly<Record<string, ManifestLine>> | null;
}

export type LoadedCallRecoveryLines =
  | { readonly state: 'NOT_INSTALLED' }
  | { readonly state: 'READY'; readonly audio: Readonly<Record<CallRecoveryLineId, Buffer>> };

/** Reads the manifest and, when installed, every line's file, each verified against its approved text and pinned sha256. */
export function loadCallRecoveryLines(dir: string = VOICE_CALL_RECOVERY_DIR): LoadedCallRecoveryLines {
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as CallRecoveryManifest;
  if (manifest.set !== 'CALL-RECOVERY') throw new Error('CALL_RECOVERY_MANIFEST_INVALID');
  if (manifest.state === 'NOT_INSTALLED') {
    if (manifest.lines !== null) throw new Error('CALL_RECOVERY_MANIFEST_INVALID');
    return { state: 'NOT_INSTALLED' };
  }
  const lines = manifest.lines;
  if (manifest.state !== 'INSTALLED' || !lines || Object.keys(lines).sort().join() !== [...LINE_IDS].sort().join()) {
    throw new Error('CALL_RECOVERY_MANIFEST_INVALID');
  }
  const audio = {} as Record<CallRecoveryLineId, Buffer>;
  for (const id of LINE_IDS) {
    const entry = lines[id]!;
    if (entry.text !== CALL_RECOVERY_LINES[id].text || entry.contentType !== 'audio/wav' || !/^[a-z0-9-]+\.wav$/u.test(entry.file)
      || !/^[0-9a-f]{64}$/u.test(entry.sha256)) throw new Error('CALL_RECOVERY_MANIFEST_INVALID');
    const bytes = readFileSync(join(dir, entry.file));
    if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) throw new Error('CALL_RECOVERY_DIGEST_MISMATCH');
    audio[id] = bytes;
  }
  return { state: 'READY', audio: Object.freeze(audio) };
}

/** Every line as REPLY_AUDIO packets: Opus 24 kHz in 20 ms frames (the last one completed with silence), encoded once. */
export type CallFailureLine = Readonly<Record<CallRecoveryLineId, readonly Buffer[]>>;

const FRAME_BYTES = (DOWNLINK_OPUS.rate * AUDIO_PACKET_MS * 2) / 1000;

export function callFailureLine(loaded: LoadedCallRecoveryLines): CallFailureLine | null {
  if (loaded.state !== 'READY') return null;
  const encode = (wav: Buffer): readonly Buffer[] => {
    const pcm = wavToPcm(wav, DOWNLINK_OPUS.rate);
    const encoder = new OpusPacketEncoder(DOWNLINK_OPUS.rate, DOWNLINK_OPUS.bitrate);
    try {
      const packets: Buffer[] = [];
      for (let offset = 0; offset < pcm.length; offset += FRAME_BYTES) {
        const frame = Buffer.alloc(FRAME_BYTES);
        pcm.copy(frame, 0, offset, Math.min(pcm.length, offset + FRAME_BYTES));
        packets.push(encoder.encode(frame));
      }
      return Object.freeze(packets);
    } finally {
      encoder.close();
    }
  };
  const packets = {} as Record<CallRecoveryLineId, readonly Buffer[]>;
  for (const id of LINE_IDS) packets[id] = encode(loaded.audio[id]);
  return Object.freeze(packets);
}

/** The line for this failure in the language of the exchange (the person's words: a reply that produced nothing has none). */
export function failureLineFor(
  line: CallFailureLine | null | undefined, cause: CallRecoveryCause, content: string,
): { readonly id: CallRecoveryLineId; readonly packets: readonly Buffer[] } | null {
  const id = callRecoveryLineId(cause, failureLineLanguage(content));
  return line && id ? { id, packets: line[id] } : null;
}
