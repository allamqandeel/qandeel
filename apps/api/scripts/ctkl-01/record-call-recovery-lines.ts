/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-VOICE-10 / F-01 recovery; the Product Owner's Final Corrective Execution directive,
 * 2026-12-05, §6) — records the call's recovery lines ONCE, offline, through the repository's own Vertex speech adapter (the
 * one route: gemini-3.8-flash-tts and its voice, in a calm style), and writes them as 24 kHz 16-bit mono WAV files with
 * the manifest that pins each by its sha256. The call never synthesizes them at run time (call-failure-line.ts).
 *
 * RECOVERY-01 Task 8: the voice is now `en-us-cruz` and the style QANDEEL's identity for the line's language (Egyptian
 * Arabic, or English for CALL-R-EN) with one fixed calm direction; the six-expression S-01 sentence is retired. Re-recording
 * is a paid run, done only with the Product Owner's approval; until then the installed set stays the Achird recording.
 *
 * Authentication is Application Default Credentials only (no key in any file). Nothing is logged but the line ids, sizes,
 * durations, digests and the provider-reported usage. Usage: QANDEEL_VERTEX_TTS_PROJECT=<project> ts-node this-file <outDir>
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { composeSpeechStyle } from '../../src/speech-rendering/speech-performance';
import { collectSpeechPcm } from '../../src/voice/speech-synthesis.adapter';
import { pcmToWav } from '../../src/voice/listen/wav';
import { CALL_RECOVERY_LINES, type CallRecoveryLineId } from '../../src/voice/call-turn/call-failure-line';
import { VertexSpeechAdapter } from '../../src/voice/vertex-speech/vertex-speech.adapter';
import { AdcAccessTokenSource } from '../../src/voice/vertex-speech/vertex-speech.auth';
import { loadVertexSpeechConfig, VERTEX_SPEECH_VOICE } from '../../src/voice/vertex-speech/vertex-speech.config';

/** Google's published paid-tier prices (S8B-01 provider evidence record, read 2026-10-27): USD per 1M tokens. */
const USD_PER_M_INPUT = 0.5;
const USD_PER_M_AUDIO_OUTPUT = 9;
const MAX_AUDIO_BYTES = 3_145_728;
/** The one direction every recovery line is spoken with (RECOVERY-01 Task 8). */
const RECOVERY_DIRECTION = 'calm, steady and reassuring, brief and unhurried';

async function main(): Promise<void> {
  const outDir = resolve(process.argv[2] ?? '');
  if (!process.argv[2]) throw new Error('usage: record-call-recovery-lines.ts <outDir>');
  const config = loadVertexSpeechConfig();
  if (!config.projectId) throw new Error('NOT RUN: QANDEEL_VERTEX_TTS_PROJECT is required');
  const adapter = new VertexSpeechAdapter({ ...config, projectId: config.projectId }, new AdcAccessTokenSource(), { firstByteTimeoutMs: 10_000, maxAudioBytes: MAX_AUDIO_BYTES });
  mkdirSync(outDir, { recursive: true });
  const lines: Record<string, { text: string; file: string; sha256: string; contentType: 'audio/wav' }> = {};
  let usd = 0;
  for (const id of Object.keys(CALL_RECOVERY_LINES) as CallRecoveryLineId[]) {
    const { text, language } = CALL_RECOVERY_LINES[id];
    const session = adapter.synthesize({ text, voiceId: VERTEX_SPEECH_VOICE, hint: composeSpeechStyle(language === 'en' ? 'en' : 'ar-EG', RECOVERY_DIRECTION, false), signal: new AbortController().signal, timeoutMs: 30_000 });
    const { pcm, result } = await collectSpeechPcm(session, MAX_AUDIO_BYTES);
    const rate = result.pcmSampleRate ?? 24_000;
    if (rate !== 24_000) throw new Error(`unexpected sample rate ${rate}`);
    const wav = pcmToWav(pcm, rate);
    const file = `${id.toLowerCase()}.wav`;
    writeFileSync(join(outDir, file), wav);
    const sha256 = createHash('sha256').update(wav).digest('hex');
    lines[id] = { text, file, sha256, contentType: 'audio/wav' };
    const cost = result.usage.completeness === 'COMPLETE'
      ? (result.usage.inputTokens * USD_PER_M_INPUT + result.usage.audioOutputTokens * USD_PER_M_AUDIO_OUTPUT) / 1e6 : null;
    if (cost !== null) usd += cost;
    console.log(JSON.stringify({ id, bytes: wav.length, ms: Math.round((pcm.length / 2 / rate) * 1000), sha256, usage: result.usage, usd: cost }));
  }
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify({
    set: 'CALL-RECOVERY',
    purpose: 'CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-VOICE-10): the call recovery lines, pre-recorded once (gemini-3.8-flash-tts, en-us-cruz, the RECOVERY-01 Task 8 identity); never synthesized at run time',
    state: 'INSTALLED',
    lines,
  }, null, 2)}\n`);
  console.log(JSON.stringify({ totalUsd: Number(usd.toFixed(6)) }));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.name + ': ' + error.message : 'failed');
  process.exitCode = 1;
});
