import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { SupabaseAuthService } from '../auth/supabase-auth.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { ObservabilityModule } from '../observability/observability.module';
import { FAST_VOICE_PATH, type FastVoicePath } from '../voice-media/fast-voice-path.port';
import { VoiceMediaModule } from '../voice-media/voice-media.module';
import { LiveCallGateway } from './call/gateway/live-call.gateway';
import { LIVE_CALL_SPEECH_SINK } from './call/live-call-speech.port';
import { CallTurnRepository } from './call-turn/call-turn.repository';
import { callFailureLine, LIVE_CALL_FAILURE_LINE, loadCallRecoveryLines } from './call-turn/call-failure-line';
import { CALL_TURN_STORE } from './call-turn/call-turn.store';
import { LiveCallAnalysisSignal } from './call-turn/live-call-analysis.signal';
import { LiveCallConversationBinding } from './call-turn/live-call-conversation.port';
import { LiveCallAttentionBinding } from './call-turn/live-call-attention.port';
import { LIVE_CALL_HEARING_THRESHOLD, LIVE_CALL_RECOGNITION, LIVE_CALL_SYNTHESIS_ROUTE, LiveCallTurnEngine } from './call-turn/live-call-turn.engine';
import { liveCallFetch, liveCallWarmUp } from '../http-transport/live-call-keep-alive-fetch';
import { LIVE_CALL_PROVIDER_WARM_UP, type LiveCallProviderWarmUp } from './call/live-call-warm-up';
import { replyBrainOrigin } from '../model-router/reply-router.factory';
import { LiveCallTruthController } from './call/live-call-truth.controller';
import { LiveCallRepository } from './call/live-call.repository';
import { LiveCallService } from './call/live-call.service';
import { LIVE_CALL_STORE } from './call/live-call.store';
import { LiveVoiceNoteController } from './live-note/live-voice-note.controller';
import { LiveVoiceNoteRepository } from './live-note/live-voice-note.repository';
import {
  LIVE_VOICE_NOTE_SETTINGS, LIVE_VOICE_NOTE_STORE, LiveVoiceNoteService, REALTIME_RECOGNITION, type LiveVoiceNoteSettings, type RealtimeRecognition,
} from './live-note/live-voice-note.service';
import { LiveReplyController } from './live-reply/live-reply.controller';
import { LiveReplyRepository } from './live-reply/live-reply.repository';
import { LiveReplyService } from './live-reply/live-reply.service';
import { LiveReplyArchive, LiveReplyArchiveWorker } from '../voice-media/live-reply-archive';
import { LIVE_REPLY_STORE } from './live-reply/live-reply.store';
import { loadSpeechmaticsRealtimeConfig } from './speechmatics/speechmatics-realtime.config';
import { SpeechmaticsRealtimeAdapter } from './speechmatics/speechmatics-realtime.adapter';
import { MachineAsrConfidenceStartupCheck } from './asr-confidence/machine-asr-confidence.startup-check';
import { BATCH_TRANSCRIPTION_JOBS } from './batch-transcription-jobs.port';
import { SpeechmaticsBatchJobsAdapter } from './speechmatics/speechmatics-batch-jobs.adapter';
import { loadSpeechmaticsBatchConfig, loadVoiceTranscriptionWorkerConfig } from './speechmatics/speechmatics-batch.config';
import { VOICE_NOTE_TRANSCRIPTION_WORKER_SETTINGS, VoiceNoteTranscriptionWorker } from './voice-note-transcription.worker';
import { LISTEN_SYNTHESIS_ROUTE, type ListenSynthesisRoute } from './listen/listen-synthesis.route';
import { ReplyListenController } from './listen/reply-listen.controller';
import { ReplyListenService } from './listen/reply-listen.service';
import { SpeechAdmissionGuard } from './speech-admission.guard';
import { speechRetryDelayMs } from './speech-retry.policy';
import { AdcAccessTokenSource, liveCallSpeechTokens, warmAccessToken } from './vertex-speech/vertex-speech.auth';
import { VertexSpeechAdapter } from './vertex-speech/vertex-speech.adapter';
import {
  loadVertexSpeechConfig, segmentTimeoutMs, VERTEX_SPEECH_LIMITS, VERTEX_SPEECH_MODEL, VERTEX_SPEECH_VOICE,
} from './vertex-speech/vertex-speech.config';

/**
 * S8B-03 (CP1, §4.10.3) — the voice runtime module: the ONLY place that binds the batch transcription jobs port to its
 * provider adapter (`voice/speechmatics/`), and only when the server key is set (otherwise the port is null and the
 * worker stays off). The configuration is read and validated once here, at startup (rate limits × declared instances
 * within the provider's limits, the band thresholds' bounds, E13), and a misconfiguration refuses to start. No fake is
 * bound. It re-exports VoiceMediaModule so its composer (ConversationModule, which runs a committed note's turn) reaches
 * the owner's voice routes and the note repository through one import.
 *
 * S8B-04 (CP1): it also binds the ONE speech synthesis route - Google Cloud TTS (`vertex-speech/`, ADC only) - and only
 * when a project is configured (otherwise null: Listen refuses before anything is written or sent). No fake is bound and
 * no fallback exists. «استمع» (ReplyListenController / ReplyListenService) lives here, beside the route it pays for.
 *
 * S8B-04 (CP2, Fast Voice Path): the automatic voice reply (LiveReplyService, the same synthesis route, server-started)
 * and the live voice note (LiveVoiceNoteService). The realtime recognizer is bound ONLY when the server key is set AND
 * VOICE_NOTE_LIVE_TRANSCRIPT=ADOPT (realtime quality accepted first); otherwise null and no audio is ever streamed. The
 * voice media module reaches both through FAST_VOICE_PATH, resolved at call time (it still imports no provider).
 *
 * S8B-05 (CP1, 0189): the live call's server foundation - the call authority's store, the live call socket gateway (protocol
 * v1, `call/`), call-truth and the call sweep. The decoded uplink goes to the speech sink, and CP1 binds the NULL sink:
 * no recognizer, no orchestrator, no synthesis and no provider is reached by a live call.
 *
 * S8B-05 (CP2, 0190): the call turn engine replaces the NULL sink. Its recognizer is bound on the server key ALONE
 * (contract §3: independent of VOICE_NOTE_LIVE_TRANSCRIPT, which stays OFF; a call is admitted only behind the
 * PERSONAL_LIVE_CALL gate, 0189). Its synthesis is the Listen route over the call's own keep-alive transport (L1). The
 * conversation registers its REALTIME reply into LiveCallConversationBinding (exported) at start. Without any of the three
 * a call still runs and records, and its turns are not answered.
 */
@Module({
  imports: [ObservabilityModule, VoiceMediaModule],
  controllers: [ReplyListenController, LiveReplyController, LiveVoiceNoteController, LiveCallTruthController],
  providers: [
    SupabaseAuthService,
    SupabaseAuthGuard,
    SupabaseServiceRoleApiService,
    {
      provide: LISTEN_SYNTHESIS_ROUTE,
      useFactory: (): ListenSynthesisRoute | null => {
        const config = loadVertexSpeechConfig();
        if (!config.projectId) return null;
        const tokens = new AdcAccessTokenSource();
        return {
          adapter: new VertexSpeechAdapter({ ...config, projectId: config.projectId }, tokens),
          admission: new SpeechAdmissionGuard(VERTEX_SPEECH_LIMITS),
          model: VERTEX_SPEECH_MODEL,
          voiceId: VERTEX_SPEECH_VOICE,
          segmentTimeoutMs,
          retryDelayMs: (retry, retryAfterMs) => speechRetryDelayMs(VERTEX_SPEECH_LIMITS, retry, retryAfterMs),
          warm: () => void warmAccessToken(tokens),
        };
      },
    },
    ReplyListenService,
    { provide: LIVE_REPLY_STORE, useClass: LiveReplyRepository },
    LiveReplyService,
    // RECOVERY-01 Task 11 (0234): the reply audio archived with its permanent voice note, and the worker that moves it.
    LiveReplyArchive,
    LiveReplyArchiveWorker,
    { provide: LIVE_VOICE_NOTE_STORE, useClass: LiveVoiceNoteRepository },
    {
      provide: LIVE_VOICE_NOTE_SETTINGS,
      useFactory: (): LiveVoiceNoteSettings => {
        const config = loadSpeechmaticsRealtimeConfig();
        return { mode: config.liveTranscript, thresholds: config.thresholds };
      },
    },
    {
      provide: REALTIME_RECOGNITION,
      useFactory: (): RealtimeRecognition | null => {
        const config = loadSpeechmaticsRealtimeConfig();
        if (config.liveTranscript !== 'ADOPT' || !config.apiKey) return null;
        return new SpeechmaticsRealtimeAdapter({ ...config, apiKey: config.apiKey });
      },
    },
    LiveVoiceNoteService,
    {
      provide: FAST_VOICE_PATH,
      useFactory: (notes: LiveVoiceNoteService, replies: LiveReplyService): FastVoicePath => ({
        finishLiveNote: (userId, liveId, sentChunks, provenDurationMs) => notes.finish(userId, liveId, sentChunks, provenDurationMs),
        discardLiveNote: (userId, liveId) => notes.cancel(userId, liveId).catch(() => undefined),
        openReply: (userId, sessionId, sourceTurnId) => replies.open(userId, sessionId, sourceTurnId),
        attachExchange: (userId, replyId, exchange) => replies.attachExchange(userId, replyId, exchange),
      }),
      inject: [LiveVoiceNoteService, LiveReplyService],
    },
    { provide: VOICE_NOTE_TRANSCRIPTION_WORKER_SETTINGS, useFactory: () => loadVoiceTranscriptionWorkerConfig() },
    {
      provide: BATCH_TRANSCRIPTION_JOBS,
      useFactory: () => {
        const config = loadSpeechmaticsBatchConfig();
        return config.apiKey ? new SpeechmaticsBatchJobsAdapter({ ...config, apiKey: config.apiKey }) : null;
      },
    },
    VoiceNoteTranscriptionWorker,
    MachineAsrConfidenceStartupCheck,
    { provide: LIVE_CALL_STORE, useClass: LiveCallRepository },
    { provide: CALL_TURN_STORE, useClass: CallTurnRepository },
    LiveCallConversationBinding,
    // INTEL-LIVE-01 CP1: the provisional attention lane's binding; its owner (ConversationModule) registers into it at start.
    LiveCallAttentionBinding,
    // S8B-05 CP3: the call analysis worker's kick; the worker (ConversationModule) registers into it at start.
    LiveCallAnalysisSignal,
    {
      provide: LIVE_CALL_RECOGNITION,
      useFactory: (): RealtimeRecognition | null => {
        const config = loadSpeechmaticsRealtimeConfig();
        return config.apiKey ? new SpeechmaticsRealtimeAdapter({ ...config, apiKey: config.apiKey }) : null;
      },
    },
    {
      provide: LIVE_CALL_SYNTHESIS_ROUTE,
      useFactory: (listen: ListenSynthesisRoute | null): ListenSynthesisRoute | null => {
        const config = loadVertexSpeechConfig();
        if (!listen || !config.projectId) return null;
        return { ...listen, adapter: new VertexSpeechAdapter({ ...config, projectId: config.projectId }, liveCallSpeechTokens(), undefined, liveCallFetch()) };
      },
      inject: [LISTEN_SYNTHESIS_ROUTE],
    },
    // CTKL-01 (QAN-BL-VOICE-10, supersedes S8B-05 CP4's single F-01 in calls): the call's recovery lines, from the pinned
    // files; null while they are NOT_INSTALLED.
    { provide: LIVE_CALL_FAILURE_LINE, useFactory: () => callFailureLine(loadCallRecoveryLines()) },
    // RECOVERY-01 Task 9.1 v1.4 §5: the call's provider connections are opened when a call starts (no paid request).
    // Task 9.1 v1.4 §5: a call that begins or resumes warms the selected brain's origin and, when bound, the speech origin
    // (read when the call begins, like the router: composing it reads nothing; a failure is the warm-up's alone).
    {
      provide: LIVE_CALL_PROVIDER_WARM_UP,
      useFactory: (): LiveCallProviderWarmUp => () => {
        const speech = loadVertexSpeechConfig();
        void liveCallWarmUp([replyBrainOrigin(), ...(speech.projectId ? [speech.baseUrl] : [])]);
        // Task 10 (QRE-02): the speech credential too, so the call's first reply does not wait for a cold token.
        if (speech.projectId) void warmAccessToken(liveCallSpeechTokens());
      },
    },
    // ISR-01 WP1.4 (0239): T_HIGH of the call's recognizer, for a committed turn's hearing map (bookkeeping only).
    { provide: LIVE_CALL_HEARING_THRESHOLD, useFactory: (): number => loadSpeechmaticsRealtimeConfig().thresholds.high },
    LiveCallTurnEngine,
    { provide: LIVE_CALL_SPEECH_SINK, useExisting: LiveCallTurnEngine },
    LiveCallService,
    LiveCallGateway,
  ],
  exports: [VoiceMediaModule, LiveCallConversationBinding, LiveCallAttentionBinding, LiveCallAnalysisSignal, LiveCallTurnEngine],
})
export class VoiceModule {}
