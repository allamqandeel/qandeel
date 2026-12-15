import { Injectable, Logger } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import type { ActivationMode } from './cognition.types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * ISR-01 WP1.4 (migration 0239): one committed USER voice unit's hearing confidence - the summary of the provider's
 * per-word confidences over the unit's span (UNIT_HEARING_V1) and its doubtful positions as code-point offsets into the
 * unit's own committed text. Numbers and offsets only: never a word. Whether a doubtful word bears on an item's meaning is
 * not here: it is decided per item in ARC 2 formation (CA-04, WP4.4).
 */
export interface UnitHearingConfidence {
  readonly unitId: string;
  readonly sessionId: string;
  readonly sourceTurnId: string;
  readonly sourceModality: 'VOICE_NOTE' | 'LIVE_CALL_SPEECH';
  readonly ruleVersion: 'UNIT_HEARING_V1';
  readonly thresholdHigh: number;
  readonly wordCount: number;
  readonly scoredWordCount: number;
  readonly minConfidence: number | null;
  readonly doubtfulCount: number;
  readonly highImpactDoubtfulCount: number;
  readonly boundaryWordCount: number;
  readonly doubtfulStarts: readonly number[];
  readonly doubtfulEnds: readonly number[];
  readonly doubtfulConfidences: readonly (number | null)[];
  readonly doubtfulHighImpact: readonly boolean[];
  /** The INTERPRETATION mode the database answered under: SHADOW or ACTIVE (it answers nothing otherwise). */
  readonly interpretationMode: Extract<ActivationMode, 'SHADOW' | 'ACTIVE'>;
}

interface Row {
  unit_id: string; session_id: string; source_turn_id: string; source_modality: string; rule_version: string; threshold_high: number | string;
  word_count: number; scored_word_count: number; min_confidence: number | string | null; doubtful_count: number; high_impact_doubtful_count: number;
  boundary_word_count: number; doubtful_starts: number[]; doubtful_ends: number[]; doubtful_confidences: (number | string | null)[];
  doubtful_high_impact: boolean[]; interpretation_mode: string;
}

const num = (value: number | string | null): number | null => (value === null ? null : Number(value));

/**
 * ISR-01 WP1.4 — the ONE reader of per-unit hearing confidence (contract §6 WP1.4: "used for attribution now"; §9.3).
 * The database (server_read_unit_hearing_v1) answers only when the person's INTERPRETATION responsibility is SHADOW or
 * ACTIVE, only while their knowledge is usable (not withdrawn: a pause stops new analysis only, 0236), and never for a deleted unit or conversation.
 * Under LEGACY (the default) and HELD it answers nothing, so today's behaviour is unchanged. FAIL-CLOSED: nothing when the
 * database cannot answer; a reader without a summary keeps the turn's band (contract §9.2), as today.
 */
@Injectable()
export class UnitHearingConfidenceReader {
  private readonly logger = new Logger('UnitHearingConfidence');

  constructor(private readonly serverApi: SupabaseServiceRoleApiService) {}

  async read(userId: string, unitIds: readonly string[]): Promise<UnitHearingConfidence[]> {
    const unique = [...new Set(unitIds)].filter((id) => UUID.test(id));
    if (!UUID.test(userId) || unique.length === 0) return [];
    if (unique.length > 2000) throw new Error('UNIT_HEARING_READ_TOO_MANY');
    try {
      const rows = await this.serverApi.rpc<Row[]>('server_read_unit_hearing_v1', { p_user_id: userId, p_unit_ids: unique });
      return (Array.isArray(rows) ? rows : [])
        .filter((r) => (r.interpretation_mode === 'SHADOW' || r.interpretation_mode === 'ACTIVE') && unique.includes(r.unit_id))
        .map((r) => ({
          unitId: r.unit_id, sessionId: r.session_id, sourceTurnId: r.source_turn_id, sourceModality: r.source_modality as UnitHearingConfidence['sourceModality'],
          ruleVersion: 'UNIT_HEARING_V1', thresholdHigh: Number(r.threshold_high), wordCount: r.word_count, scoredWordCount: r.scored_word_count,
          minConfidence: num(r.min_confidence), doubtfulCount: r.doubtful_count, highImpactDoubtfulCount: r.high_impact_doubtful_count,
          boundaryWordCount: r.boundary_word_count, doubtfulStarts: r.doubtful_starts, doubtfulEnds: r.doubtful_ends,
          doubtfulConfidences: r.doubtful_confidences.map(num), doubtfulHighImpact: r.doubtful_high_impact,
          interpretationMode: r.interpretation_mode as UnitHearingConfidence['interpretationMode'],
        }));
    } catch {
      this.logger.warn('unit hearing confidence unavailable: nothing is supplied');
      return [];
    }
  }
}
