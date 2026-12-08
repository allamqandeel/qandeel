// RECOVERY-01 Task 9.1 (R-2): «استمع» holds the instance's speech slot for one attempt at a time, never through a
// backoff. A fake repository and a fake speech adapter behind the REAL SpeechAdmissionGuard (one slot): no database, no
// network, no provider call.
import { ServiceUnavailableException } from '@nestjs/common';
import { SpeechAdmissionGuard } from '../speech-admission.guard';
import { SpeechSynthesisFailure, type SpeechSynthesisSession, type SynthesizedChunk } from '../speech-synthesis.adapter';
import type { ReplySpeechRepository } from '../../voice-media/reply-speech.repository';
import { fromStoredPerformance } from '../../speech-rendering/speech-performance';
import { SPEECH_RENDERER_VERSION } from '../../speech-rendering';
import type { ListenSynthesisRoute } from './listen-synthesis.route';
import { performedSegments, ReplyListenService } from './reply-listen.service';

const USER = '11111111-1111-4111-8111-111111111111';
const TURN = '44444444-4444-4444-8444-444444444444';
const LISTEN = '66666666-6666-4666-8666-666666666666';
const CONTENT = 'أهلًا بك، سعيد أنك كتبت لي اليوم.';
const LIMITS = { maxInFlight: 1, maxQueued: 0, maxQueueWaitMs: 0, breakerErrors: 100, breakerWindowMs: 60_000, breakerOpenMs: 30_000 };
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

/** One attempt: fails before any audio (retryable), or produces one PCM chunk. */
type Plan = 'FAIL_BEFORE_AUDIO' | 'PRODUCE';

function harness(backoffMs: number, plans: Plan[]) {
  const guard = new SpeechAdmissionGuard(LIMITS);
  const failures: { callId: string; final: boolean }[] = [];
  const retries: string[] = [];
  let inBackoff: () => void = () => undefined;
  const backoffStarted = new Promise<void>((resolve) => { inBackoff = resolve; });
  const segmentCount = (performedSegments(CONTENT, [], fromStoredPerformance(null, CONTENT.length)) as readonly unknown[]).length;
  const repository = {
    admitSynthesis: async () => ({ outcome: 'ADMITTED', assistant_turn_id: TURN, renderer_version: SPEECH_RENDERER_VERSION, content: CONTENT, hints: [], segment_count: segmentCount }),
    readPerformance: async () => ({ performance: null }),
    failSynthesis: async (_u: string, callId: string, _o: string, _c: string, _usage: object, final: boolean) => {
      failures.push({ callId, final });
      if (!final) inBackoff();
      return { outcome: final ? 'FAILED' : 'RETRYABLE' };
    },
    retrySynthesis: async (_u: string, _l: string, _i: number, _p: string, next: string) => { retries.push(next); return { outcome: 'RETRY_BEGUN' }; },
    completeSynthesis: async () => ({ outcome: 'READY' }),
  } as unknown as ReplySpeechRepository;
  const route = {
    admission: guard,
    model: 'gemini-3.8-flash-tts',
    voiceId: 'en-us-cruz',
    segmentTimeoutMs: () => 10_000,
    retryDelayMs: () => backoffMs,
    adapter: {
      provider: 'GEMINI',
      supportsHints: true,
      synthesize: (): SpeechSynthesisSession => {
        const plan = plans.shift() ?? 'PRODUCE';
        const failure = new SpeechSynthesisFailure('UNAVAILABLE', false, true);
        const result = plan === 'PRODUCE'
          ? Promise.resolve({ operation: 'GEMINI_SPEECH_GENERATION', voiceId: 'en-us-cruz', hintApplied: true, pcmSampleRate: 24000, usage: { completeness: 'COMPLETE', inputTokens: 10, audioOutputTokens: 20, source: 'PROVIDER_REPORTED' } })
          : Promise.reject(failure);
        result.catch(() => undefined);
        const chunks = (async function* (): AsyncGenerator<SynthesizedChunk> {
          await tick(2);
          if (plan === 'FAIL_BEFORE_AUDIO') throw failure;
          yield { sequence: 0, audio: Buffer.alloc(4800, 1), contentType: 'audio/pcm' };
        })();
        return { chunks, result } as unknown as SpeechSynthesisSession;
      },
    },
  } as unknown as ListenSynthesisRoute;
  const service = new ReplyListenService(repository, route);
  return { guard, service, failures, retries, backoffStarted };
}

describe('RECOVERY-01 Task 9.1 (R-2): «استمع» never holds the speech slot through a backoff', () => {
  it('during the backoff the only slot is free for another synthesis; the retry takes it back and succeeds', async () => {
    const h = harness(300, ['FAIL_BEFORE_AUDIO', 'PRODUCE']);
    const synthesis = h.service.synthesize(USER, TURN, LISTEN, '0');
    await h.backoffStarted;
    await tick(5);
    const other = await h.guard.enter(); // no head-of-line blocking: a call, a voice note or another Listen gets in now
    other();
    await expect(synthesis).resolves.toEqual({ segmentIndex: 0, state: 'READY' });
    expect(h.retries).toHaveLength(1);
    expect(h.failures.map((f) => f.final)).toEqual([false]);
    const free = await h.guard.enter(); // and the slot is given back at the end
    free();
  });

  it('a slot refused when the backoff ends: the settled attempt is made final, the segment FAILED, no retry ledger row', async () => {
    const h = harness(150, ['FAIL_BEFORE_AUDIO', 'PRODUCE']);
    const synthesis = h.service.synthesize(USER, TURN, LISTEN, '0');
    await h.backoffStarted;
    await tick(5);
    const held = await h.guard.enter();
    await expect(synthesis).resolves.toEqual({ segmentIndex: 0, state: 'FAILED' });
    held();
    expect(h.retries).toEqual([]);
    expect(h.failures.map((f) => f.final)).toEqual([false, true]);
    expect(h.failures[0]!.callId).toBe(h.failures[1]!.callId);
  });

  it('the first slot refused is still refused before the database is touched (503 OVERLOADED, nothing written)', async () => {
    const h = harness(150, ['PRODUCE']);
    const held = await h.guard.enter();
    await expect(h.service.synthesize(USER, TURN, LISTEN, '0')).rejects.toBeInstanceOf(ServiceUnavailableException);
    held();
    expect(h.failures).toEqual([]);
  });
});
