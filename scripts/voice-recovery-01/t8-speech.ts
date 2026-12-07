/**
 * RECOVERY-01 Task 8 (Final Completion directive, 2026-12-07, §4 C) — the TASK8 replies of the brain stage spoken through
 * the production-compatible Cruz path (operator-only; never a CI step). No OpenAI request is made here.
 *
 * Path: each released piece (and the tail) of a TASK8 reply → `releasedSegments` (the ONE composition the voice-note
 * reply and the live call use) → the repository's VertexSpeechAdapter (gemini-3.8-flash-tts, `en-us-cruz`, ADC, the
 * production first-byte bound), sequentially. Measured per segment: time to the first audio chunk, total time, the audio
 * length, the provider-reported tokens and the list-price cost. For the latency comparison only, each reply's FIRST
 * segment is also spoken once with the retired S-0x style the BASELINE reply chose (the same text, the same voice), so the
 * one difference is the style. This is not a listening exercise and selects nothing.
 *
 * Spend: list price (input USD 1 / 1M, audio USD 18 / 1M). Before each request the stage reserves the request's worst
 * case (its input at 4 tokens a character; audio at a generous chars / 6 + 5 seconds, never above the adapter's byte bound)
 * and refuses it unless settled + reservation stays within T8_SPEECH_CAP_USD; a request that returns no usage (a failure)
 * is settled at its reservation, an upper bound. Like production (§9.3), an OVERLOADED / UNAVAILABLE / NETWORK failure
 * before any audio is attempted once more after a short wait, and requests are paced (T8_SPEECH_PACE_MS) so the run does
 * not make its own overload. T8_SPEECH_ONLY (comma-separated case ids) resumes a run; T8_SPEECH_RUN names its result file. Nothing but ids, timings, sizes and usage numbers is logged; the
 * WAVs are written outside the repository for the Product Owner.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { composeSpeechStyle } from '../../apps/api/src/speech-rendering/speech-performance';
import { slicePerformance } from '../../apps/api/src/speech-rendering/speech-performance';
import { releasedSegments } from '../../apps/api/src/voice/listen/reply-listen.service';
import { pcmToWav } from '../../apps/api/src/voice/listen/wav';
import { SpeechSynthesisFailure, type SpeechSynthesisResult } from '../../apps/api/src/voice/speech-synthesis.adapter';
import { VertexSpeechAdapter } from '../../apps/api/src/voice/vertex-speech/vertex-speech.adapter';
import { AdcAccessTokenSource } from '../../apps/api/src/voice/vertex-speech/vertex-speech.auth';
import { loadVertexSpeechConfig, VERTEX_SPEECH_LIMITS, VERTEX_SPEECH_VOICE } from '../../apps/api/src/voice/vertex-speech/vertex-speech.config';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const BRAIN = process.env.T8_BRAIN_RESULT ?? '';
const OUT = process.env.T8_SPEECH_DIR ?? '';
const CAP = Number(process.env.T8_SPEECH_CAP_USD ?? '');
if (!BRAIN || !OUT || !(CAP > 0 && CAP <= 0.2)) throw new Error('NOT RUN: T8_BRAIN_RESULT, T8_SPEECH_DIR and T8_SPEECH_CAP_USD (0 < cap <= 0.20) are required');
const USD_IN = 1 / 1e6; const USD_AUDIO = 18 / 1e6;
const MAX_AUDIO_BYTES = 3_145_728;
const WORST_AUDIO_TOKENS = Math.ceil((MAX_AUDIO_BYTES / 2 / 24_000) * 25);
const PACE_MS = Number(process.env.T8_SPEECH_PACE_MS ?? '1500');
const ONLY = (process.env.T8_SPEECH_ONLY ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const RUN = process.env.T8_SPEECH_RUN ?? 'speech-result';
const RETRYABLE = new Set(['OVERLOADED', 'UNAVAILABLE', 'NETWORK']);
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The retired S-01 … S-06 sentences, read verbatim from 0232's one conversion (the BASELINE style only). */
const RETIRED = (() => {
  const sql = readFileSync(join(__dirname, '..', '..', 'database', 'migrations', '0232_voice_recovery_01_task_08_dynamic_vocal_performance_v1.sql'), 'utf8');
  const out: Record<string, string> = {};
  for (const m of sql.matchAll(/WHEN '(CALM|JOY|PLAYFUL|SURPRISE|EMPATHY|SERIOUS)' THEN '((?:[^']|'')*)'/gu)) out[m[1]] = m[2].replace(/''/gu, "'");
  if (Object.keys(out).length !== 6) throw new Error('the six retired sentences were not found in 0232');
  return out;
})();

let settled = 0;
const ledger: Json[] = [];

async function speak(adapter: VertexSpeechAdapter, text: string, style: string, label: string): Promise<Json> {
  const first = await speakOnce(adapter, text, style, label, 1);
  if (first.refused || first.outcome === 'OK' || !RETRYABLE.has(first.outcome) || first.firstAudioMs !== null) return first;
  await pause(4_000);
  return speakOnce(adapter, text, style, label, 2);
}

async function speakOnce(adapter: VertexSpeechAdapter, text: string, style: string, label: string, attempt: number): Promise<Json> {
  await pause(PACE_MS);
  const audioTokens = Math.min(WORST_AUDIO_TOKENS, Math.ceil((text.length / 6 + 5) * 25));
  const reservation = Math.ceil(text.length * 4 + style.length / 2) * USD_IN + audioTokens * USD_AUDIO;
  if (settled + reservation > CAP) return { label, refused: 'CAP' };
  const t0 = performance.now();
  let firstAudioMs: number | null = null; const parts: Buffer[] = [];
  const session = adapter.synthesize({ text, voiceId: VERTEX_SPEECH_VOICE, hint: style, signal: new AbortController().signal, timeoutMs: 30_000 });
  let result: SpeechSynthesisResult | null = null; let failure: string | null = null;
  try {
    for await (const chunk of session.chunks) { if (firstAudioMs === null) firstAudioMs = performance.now() - t0; parts.push(chunk.audio); }
    result = await session.result;
  } catch (error) {
    failure = error instanceof SpeechSynthesisFailure ? error.kind : (error instanceof Error ? error.name : 'FAILED');
    await session.result.catch(() => undefined);
  }
  const usage = result?.usage;
  const cost = usage?.completeness === 'COMPLETE' ? usage.inputTokens * USD_IN + usage.audioOutputTokens * USD_AUDIO : reservation;
  settled += cost;
  const pcm = Buffer.concat(parts);
  const row = { label, attempt, chars: text.length, styleChars: style.length, outcome: failure ?? 'OK', firstAudioMs: firstAudioMs === null ? null : Math.round(firstAudioMs),
    totalMs: Math.round(performance.now() - t0), audioSeconds: Number((pcm.length / 2 / 24_000).toFixed(2)), voice: result?.voiceId ?? null,
    usage: usage ?? null, listUsd: Number(cost.toFixed(6)) };
  ledger.push(row);
  console.log(`[t8 speech] ${label}: ${row.outcome}; first audio ${row.firstAudioMs} ms; ${row.audioSeconds} s; USD ${row.listUsd}`);
  return { ...row, pcm };
}

async function main(): Promise<void> {
  const brain = JSON.parse(readFileSync(BRAIN, 'utf8'));
  const config = loadVertexSpeechConfig();
  if (!config.projectId) throw new Error('NOT RUN: QANDEEL_VERTEX_TTS_PROJECT is required');
  const adapter = new VertexSpeechAdapter({ ...config, projectId: config.projectId }, new AdcAccessTokenSource(), { firstByteTimeoutMs: VERTEX_SPEECH_LIMITS.firstByteTimeoutMs, maxAudioBytes: MAX_AUDIO_BYTES });
  mkdirSync(OUT, { recursive: true });
  const replies: Json[] = [];
  for (const row of brain.rows.filter((r: Json) => r.variant === 'TASK8' && (r.outcome === 'COMPLETE' || r.pieces.length > 0) && (ONLY.length === 0 || ONLY.includes(r.id)))) {
    // The pieces exactly as released, then the tail with the performance in effect over it (the orchestrator's own rule).
    const units: { piece: string; speech: Json }[] = row.pieces.map((p: Json) => ({ piece: p.piece, speech: p.speech }));
    if (row.outcome === 'COMPLETE' && row.tail.trim() !== '') {
      const start = row.text.length - row.tail.length;
      units.push({ piece: row.tail, speech: { performance: slicePerformance(row.performance, start, row.text.length), hints: [] } });
    }
    const segments: { text: string; style: string }[] = [];
    for (const u of units) {
      const s = releasedSegments(u.piece, u.speech);
      if (typeof s === 'string') { if (s !== 'NOTHING_TO_SPEAK') segments.push({ text: `!${s}`, style: '' }); continue; }
      segments.push(...s);
    }
    const spoken: Json[] = []; const pcm: Buffer[] = [];
    for (const [i, seg] of segments.entries()) {
      if (seg.text.startsWith('!')) { spoken.push({ label: `${row.id}#${i}`, composition: seg.text.slice(1) }); continue; }
      const r = await speak(adapter, seg.text, seg.style, `${row.id}#${i}`);
      if (r.pcm) pcm.push(r.pcm);
      spoken.push({ ...r, pcm: undefined, direction: seg.style.split('Delivery for this part of the reply: ')[1]?.split('\n')[0] ?? null,
        styleLeakInText: /\[\[|Delivery for|speech:/u.test(seg.text) });
      if (r.refused) break;
    }
    if (pcm.length) writeFileSync(join(OUT, `${row.id}.wav`), pcmToWav(Buffer.concat(pcm), 24_000));
    // The latency comparison: the first segment again with the retired S-0x style of the BASELINE reply (same text, same voice).
    const base = brain.rows.find((r: Json) => r.id === row.id && r.variant === 'BASELINE');
    const expression = String(base?.performance?.directions?.[0]?.text ?? 'CALM').toUpperCase();
    const first = segments.find((s) => !s.text.startsWith('!'));
    let retired: Json = null;
    if (first) {
      const r = await speak(adapter, first.text, RETIRED[expression] ?? RETIRED.CALM, `${row.id}#0-retired-${RETIRED[expression] ? expression : 'CALM'}`);
      retired = { ...r, pcm: undefined };
    }
    replies.push({ id: row.id, surface: row.surface, language: row.performance?.language ?? null, segments: spoken, retiredFirst: retired });
    writeFileSync(join(OUT, `${RUN}.json`), JSON.stringify({ schema: 'T8_SPEECH_RESULT_V1', capUsd: CAP, settledUsd: Number(settled.toFixed(6)), replies, ledger }, null, 2));
  }
  writeFileSync(join(OUT, `${RUN}.json`), JSON.stringify({ schema: 'T8_SPEECH_RESULT_V1', capUsd: CAP, settledUsd: Number(settled.toFixed(6)), replies, ledger }, null, 2));
  console.log(`[t8 speech] settled USD ${settled.toFixed(6)} of ${CAP}`);
}

main().catch((error: unknown) => { console.error(error instanceof Error ? `${error.name}: ${error.message}` : 'failed'); process.exitCode = 1; });
