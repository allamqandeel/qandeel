import { selectBrainProvider } from '../../model-router/brain-provider';
import { DEEPSEEK_API_BASE_URL } from '../../model-router/providers/deepseek/deepseek-client';
import { OPENAI_API_BASE_URL } from '../../model-router/providers/openai/openai-client';
import { loadVertexSpeechConfig } from '../vertex-speech/vertex-speech.config';

/**
 * RECOVERY-01 Task 9.1, Directive v1.4 §5 — what a live call warms when it starts (see `liveCallWarmUp`): the selected
 * brain's origin (no provider change: the one MODEL_PROVIDER selects) and, when the call's speech is bound, the speech
 * origin. Bound only in the running application (VoiceModule); without it a connection warms nothing.
 */
export const LIVE_CALL_PROVIDER_WARM_UP = Symbol('LIVE_CALL_PROVIDER_WARM_UP');
export type LiveCallProviderWarmUp = () => void;

export function liveCallProviderOrigins(environment: NodeJS.ProcessEnv): string[] {
  const brain = selectBrainProvider(environment) === 'OPENAI' ? OPENAI_API_BASE_URL : DEEPSEEK_API_BASE_URL;
  const origins = [new URL(brain).origin];
  const speech = loadVertexSpeechConfig(environment);
  if (speech.projectId) origins.push(speech.baseUrl);
  return origins;
}
