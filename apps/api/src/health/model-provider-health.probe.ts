import { Injectable } from '@nestjs/common';
import { selectBrainProvider } from '../model-router/brain-provider';
import { loadDeepSeekModelRouterConfig } from '../model-router/providers/deepseek/deepseek-model-router.config';
import { loadOpenAIModelRouterConfig } from '../model-router/providers/openai/openai-model-router.config';
import type { DependencyStatus,HealthProbe } from './health.types';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the selected brain's reply configuration must load; an unselected or
// unloadable provider is not_configured (never a different provider's configuration standing in).
export function modelProviderConfigurationStatus(environment: NodeJS.ProcessEnv): DependencyStatus {
  try {
    switch (selectBrainProvider(environment)) {
      case 'OPENAI': loadOpenAIModelRouterConfig(environment); return 'configured';
      case 'DEEPSEEK': loadDeepSeekModelRouterConfig(environment); return 'configured';
    }
  } catch {
    return 'not_configured';
  }
}
@Injectable()
export class ModelProviderHealthProbe implements HealthProbe{check():DependencyStatus{return modelProviderConfigurationStatus(process.env);}}
