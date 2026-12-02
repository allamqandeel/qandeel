// INTEL-RECOVERY-01 — before/after efficiency evidence (synthetic, free: no provider is called, no database is read).
//
// Measures what the change does to the requests QANDEEL would send, from the production request builders themselves:
//   1. P10 — the cacheable prefix of consecutive live-attention requests (the provider's context cache serves only the
//      longest identical prefix). "Before" rebuilds v5's per-evaluation schema; "after" is the production builder.
//   2. P1  — paid attempts spent on one deterministically rejected call item (before: retried every 300 s forever).
//   3. P9  — Intent provider calls per eligible turn (before: unlisted phrasings were refused before any model saw them).
//
// The synthetic call text is invented for this script; no conversation content is read or printed. Prefix lengths are in
// characters of the serialized request; the provider bills cache in its own token units, so this is a layout measure,
// not a bill. Real cache-hit tokens need a funded proof call (not authorized here).
//
// Run: node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.scripts.json apps/api/scripts/intel-recovery-01-efficiency-evidence.ts

import { ATTENTION_SCHEMA, attentionData, ATTENTION_INSTRUCTIONS, ATTENTION_MAX_OUTPUT_TOKENS, MAX_DEVELOPMENTS_PER_EVALUATION, MAX_LABEL_CHARS } from '../src/live-attention/deepseek-attention-evaluator';
import { ATTENTION_CONFIDENCES, ATTENTION_KINDS, type AttentionEvaluationInput } from '../src/live-attention/provisional-attention.types';
import { CALL_ANALYSIS_POLICY } from '../src/live-analysis/call-analysis.worker';
import { deepSeekJsonRequest } from '../src/model-router/providers/deepseek/deepseek-client';

/** v5's schema, as it was: the offered thread ids and the evidence seq range inside the system message. */
function v5Schema(input: AttentionEvaluationInput): object {
  const seqs = input.newEvidence.map((e) => e.seq);
  return {
    type: 'object', additionalProperties: false, required: ['developments', 'contextCarry'],
    properties: {
      developments: {
        type: 'array', maxItems: MAX_DEVELOPMENTS_PER_EVALUATION,
        items: {
          type: 'object', additionalProperties: false,
          required: ['op', 'subjectKey', 'label', 'kind', 'confidence', 'threadRef', 'dependsOnSeq'],
          properties: {
            op: { enum: ['SET', 'WITHDRAW'] },
            subjectKey: { type: 'string', pattern: '^[a-z0-9][a-z0-9_-]{0,63}$' },
            label: { type: 'string', minLength: 1, maxLength: MAX_LABEL_CHARS },
            kind: { enum: [...ATTENTION_KINDS] },
            confidence: { enum: [...ATTENTION_CONFIDENCES] },
            threadRef: { anyOf: [{ type: 'null' }, { enum: input.threads.map((t) => t.id) }] },
            dependsOnSeq: { type: 'integer', minimum: Math.min(...seqs), maximum: Math.max(...seqs) },
          },
        },
      },
      contextCarry: { anyOf: [{ type: 'null' }, { type: 'string', maxLength: 1_200 }] },
    },
  };
}

/** A synthetic call: 150 admissions (about the measured 27.9 / min for five minutes), priorText growing append-only. */
function evaluations(): AttentionEvaluationInput[] {
  const words = 'بفكر أفتح مكان صغير قريب من البيت والمكان ده محتاج شغل كتير بس أنا متحمس'.split(' ');
  const out: AttentionEvaluationInput[] = [];
  let prior = '';
  for (let i = 0; i < 150; i += 1) {
    const seq = 10 + i * 2;
    out.push({
      track: 'USER', priorText: prior, carryRequired: false, contextCarry: null,
      openSubjects: i > 3 ? [{ subjectKey: 'small-place', label: 'مكان صغير', kind: 'PLAN' }] as never : [], foldedSubjects: [],
      threads: [{ id: 'a1b2c3d4-0000-4000-8000-000000000001', name: 'الشغل' }, { id: 'a1b2c3d4-0000-4000-8000-000000000002', name: 'العيلة' }],
      newEvidence: [{ seq, text: words[i % words.length]! }, { seq: seq + 1, text: words[(i + 3) % words.length]! }],
    });
    prior = `${prior} ${words[i % words.length]} ${words[(i + 3) % words.length]}`.trim();
  }
  return out;
}

const serialized = (schema: object, input: AttentionEvaluationInput) => {
  const request = deepSeekJsonRequest({ instructions: ATTENTION_INSTRUCTIONS, schema, data: attentionData(input), maxTokens: ATTENTION_MAX_OUTPUT_TOKENS });
  return request.messages.map((m) => `${m.role}\n${m.content}`).join('\n');
};
const commonPrefix = (a: string, b: string) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i += 1; return i; };

function prefixReport(build: (input: AttentionEvaluationInput) => string) {
  const requests = evaluations().map(build);
  const prefixes = requests.slice(1).map((request, i) => commonPrefix(requests[i]!, request));
  const mean = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) / xs.length);
  return {
    meanStablePrefixChars: mean(prefixes),
    meanUnstableTailChars: mean(requests.slice(1).map((r, i) => r.length - prefixes[i]!)),
    meanRequestChars: mean(requests.slice(1).map((r) => r.length)),
    meanStableShare: Number((prefixes.reduce((s, p, i) => s + p / requests[i + 1]!.length, 0) / prefixes.length).toFixed(3)),
  };
}

const before = prefixReport((input) => serialized(v5Schema(input), input));
const after = prefixReport((input) => serialized(ATTENTION_SCHEMA, input));
const secondsPerDay = 86_400;
const report = {
  task: 'INTEL-RECOVERY-01', kind: 'synthetic layout evidence (no provider, no database, no conversation content)',
  P10_attentionPrefix: {
    before, after,
    note: 'Before, the cacheable prefix ended inside the schema (per-evaluation thread ids / seq range). After, the whole system message and the append-only start of the data envelope are stable.',
  },
  P1_refusalLoop: {
    before: { paidAttemptsPerRejectedItemPerDay: secondsPerDay / 300, terminal: 'never (PARKED, retried every 300 s)' },
    after: { paidAttemptsPerRejectedItem: CALL_ANALYSIS_POLICY.paidAttempts, terminal: 'PROVIDER_FREE completion (uncertain, whole turn, no provider call)' },
    unreachableProvider: 'waited for, unpaid (the provider was not reached)',
  },
  P9_intentCalls: {
    before: 'unlisted phrasings (Egyptian Arabic among them) were refused before any model: 0 calls, and no understanding',
    after: 'every structurally eligible turn (Safety ALLOW, bounded, Evidence present, not a Memory command turn) costs at most 1 Intent call, under the existing post-response provider budget',
  },
};
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
