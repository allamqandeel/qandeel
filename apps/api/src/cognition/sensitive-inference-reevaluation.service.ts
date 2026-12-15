import { Injectable } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { CognitionGateService } from './cognition-gate.service';
import type { CognitiveResponsibility } from './cognition.types';
import { checkSensitiveInference, SENSITIVE_INFERENCE_REASON, SENSITIVE_INFERENCE_RULE_VERSION } from './sensitive-inference';

/**
 * ISR-01 ARC 1 Final Corrective Round, B-4 (migration 0257): the RE-EVALUATION of what was stored before the formation check
 * existed. It runs the SAME deterministic check (sensitive-inference.ts) over one person's stored Readings and QANDEEL's topic
 * names, against the person's own words they rest on (a Reading: its supporting Memories; a name: the person's units of the
 * conversations that established the topic), and records each violation as a content-free exclusion. From that record on,
 * the item is barred on every reader through the one read fence (0257's counted edits of reading_barred_v1 / barred_ids_v1
 * and current_thread_names_v1): never retrieved, shown or spoken. Nothing is deleted or rewritten.
 *
 * It is a job run per person on demand (no timer: nothing is activated by this round). It calls no provider, logs nothing
 * and keeps no content: texts cross only from the server reader into the check. Each new exclusion gets one content-free
 * decision record (best effort; the exclusion itself is the binding).
 */
export const SENSITIVE_INFERENCE_REEVALUATION_KIND = 'SENSITIVE_INFERENCE_REEVALUATION';
export const SENSITIVE_INFERENCE_REEVALUATION_PAGE = 200;

export type SensitiveInferenceSubjectKind = 'READING' | 'THREAD_NAME';

export interface SensitiveInferenceReevaluationCounts {
  readonly examined: Readonly<Record<SensitiveInferenceSubjectKind, number>>;
  readonly excluded: Readonly<Record<SensitiveInferenceSubjectKind, number>>;
}

interface ReviewRow { subject_id: string; formed_texts: string[] | null; person_words: string[] | null }

const RESPONSIBILITY: Readonly<Record<SensitiveInferenceSubjectKind, CognitiveResponsibility>> = {
  READING: 'READING_FORMATION',
  THREAD_NAME: 'INTERPRETATION',
};

@Injectable()
export class SensitiveInferenceReevaluationService {
  constructor(
    private readonly serverApi: SupabaseServiceRoleApiService,
    private readonly cognition: CognitionGateService,
  ) {}

  async reevaluatePerson(userId: string): Promise<SensitiveInferenceReevaluationCounts> {
    const examined = { READING: 0, THREAD_NAME: 0 };
    const excluded = { READING: 0, THREAD_NAME: 0 };
    for (const kind of ['READING', 'THREAD_NAME'] as const) {
      let after: string | null = null;
      for (;;) {
        const page: ReviewRow[] = (await this.serverApi.rpc<ReviewRow[]>('server_read_sensitive_inference_review_v1', {
          p_user_id: userId, p_kind: kind, p_after: after, p_limit: SENSITIVE_INFERENCE_REEVALUATION_PAGE,
        })) ?? [];
        if (page.length === 0) break;
        examined[kind] += page.length;
        const items = page.flatMap((row) => {
          const verdict = checkSensitiveInference(row.formed_texts ?? [], row.person_words ?? []);
          return verdict.outcome === 'REJECTED' ? [{ kind, id: row.subject_id, categories: verdict.categories }] : [];
        });
        if (items.length > 0) {
          const recorded = (await this.serverApi.rpc<{ subject_kind: string; subject_id: string }[]>('server_record_sensitive_inference_exclusions_v1', {
            p_user_id: userId, p_items: items, p_rule_version: SENSITIVE_INFERENCE_RULE_VERSION,
          })) ?? [];
          excluded[kind] += recorded.length;
          await this.recordDecisions(userId, kind, recorded.map((r) => r.subject_id));
        }
        if (page.length < SENSITIVE_INFERENCE_REEVALUATION_PAGE) break;
        after = page[page.length - 1].subject_id;
      }
    }
    return { examined, excluded };
  }

  private async recordDecisions(userId: string, kind: SensitiveInferenceSubjectKind, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    const responsibility = RESPONSIBILITY[kind];
    try {
      const mode = await this.cognition.mode(userId, responsibility);
      for (const id of ids) {
        await this.cognition.recordDecision(userId, {
          responsibility, mode, decisionKind: SENSITIVE_INFERENCE_REEVALUATION_KIND, outcome: 'REJECTED',
          reasonCode: SENSITIVE_INFERENCE_REASON, subjectIds: [id], promptVersion: SENSITIVE_INFERENCE_RULE_VERSION,
        });
      }
    } catch {
      // Best effort: the exclusion is already recorded and binding; the audit row is content-free and never blocks it.
    }
  }
}
