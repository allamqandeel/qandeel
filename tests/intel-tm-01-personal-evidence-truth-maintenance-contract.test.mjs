// Static contract for INTEL-TM-01 — Personal Evidence Truth Maintenance (PG-02, QAN-BL-INTEL-01).
//
// What it pins (file reads only; no database, no network, no `.env`):
//   * migration 0151: forward-only, raises no retryable or PROD-RETRY-01-tracked SQLSTATE, writes no lifecycle status,
//     the selector carries exactly the three marked reliance lines, the bind-time guard fires only on SELECTED -> BOUND,
//     the link-removal guard fires only on a removal, and the L1 standing / L3 reliance predicates are referenced by no
//     other migration;
//   * every provider-facing consumer reads reliance (reasoning context, generation, association; background and
//     authenticated), and the raw active list is read only by the owner view and the reliable list itself;
//   * Understanding: the withheld shape (`summary: null` exactly when withheld), its audit, Needs more for a withheld item,
//     no discussion focus on a withheld item; mobile decodes the same shape strictly, shows and announces the approved line
//     instead of the statement, and offers no talk;
//   * the dispatcher's one fail-soft step and its bounded telemetry relation;
//   * the verifier, the CI steps, the record, the backlog and the locators; the CI-01 F1 re-run recorded on the
//     implementation SHA.
// Each detector returns a list of violations; planted defects prove the detectors are not vacuous.
import assert from 'node:assert/strict';
import { rebrandHistoricalCopy, rebrandApproved } from './brand-identity-migration.mjs';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/gu, '\n');
const MIGRATIONS = 'database/migrations';
const M0151 = '0151_personal_evidence_truth_maintenance_v1.sql';
const M0152 = '0152_memory_subject_identity_atomicity_v1.sql';
const M0186 = '0186_s8b_03_personal_voice_notes_v1.sql';
const M0328 = '0328_r3_wp2_cosmos_scalability_v1.sql';
const M0200 = '0200_cosmos_e2_reading_reliance_gate_v1.sql';
const M0210 = '0210_intel_recovery_01_v1.sql';
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-1 (0213; the Product Owner's Final Decisions, 2026-12-03, D-CTKL-03): the topic knowledge
// read (E-C) withholds a Reading's words through the L3 core exactly as projection v2 does and states each evidence link's
// present standing through L1; it is admitted to CALL each once and to redefine neither (held to exactly that below).
const M0213 = '0213_cross_topic_knowledge_links_01_v1.sql';
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 D-CTKL-14 (0219, 2026-12-05; the Product Owner's decision of 2026-12-04),
// declared: 0219 states the topic knowledge read as get_my_thread_knowledge_v2 - 0213's E-C body with the formation keyset
// cursor - so it carries 0213's two consumer calls exactly: the L3 core once (the words withheld as projection v2 withholds
// them) and L1 once (each evidence link's present standing). Admitted on exactly those terms and held to them below: it
// redefines neither predicate.
const M0219 = '0219_cross_topic_knowledge_links_01_thread_knowledge_keyset_v1.sql';
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0220, the Analysis Execution Architecture correction, 2026-12-05), declared:
// 0220 forward-replaces background_reevaluate_withdrawn_hypothesis_evidence_v2 so that the capture opens only when the 0151
// core is about to write. To know that, it locks the very hypotheses the core will select - the core's own selection, through
// L1 - so it CALLS L1 exactly once and the L3 core never, and redefines neither (held to exactly that below; the core itself
// is still the only writer, and database/verify-migration-0220.mjs E0b pins the body as 0213's with that one block).
const M0220 = '0220_cross_topic_knowledge_links_01_analysis_execution_v1.sql';
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 C-16 (0224, the fenced effect recovery; declared): the recovery of an
// interrupted MEMORY_WRITE completes it from the Memory's CANONICAL standing - one call of L1 (one engine, review F6), never
// the L3 core, and neither is redefined.
const M0224 = '0224_cross_topic_knowledge_links_01_fenced_effect_recovery_v1.sql';
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 Task 6, FINAL PRODUCT OUTCOME CORRECTION (0229, PO-D7; declared): a Controlled
// Change of the frozen L1 predicate. 0228 makes a covered compound follow its corrected atomic fact (SUPERSEDED), so L1 read
// it CORRECTED and L3 tainted, for ever, every Reading that cited it - also the Readings about the clauses the person never
// touched. 0229 re-creates L1 ONCE: 0213 §7c's body plus exactly ONE line marked '-- CTKL-01 0229 PO-D7', placed before the
// SUPERSEDED line, under which a compound SUPERSEDED with a memory_compound_dispositions CORRECTED row reads OTHER (neutral:
// never support, never taint), so a Reading's reliance is decided by its own atomic links. Every other standing, condition
// and order is 0213's; the L3 core is never named; outside the re-creation L1 is named only as the quoted catalogue signature
// of its pre-guard and deploy guard (never called). Held to exactly that below; verify-migration-0229 proves the behaviour.
const M0229 = '0229_cross_topic_knowledge_links_01_memory_integrity_residuals_v1.sql';
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migration 0247, DEC-05 person deletion routes, 2026-12-15; a declared
// re-anchor): 0247's header explains, in ONE comment line, that a kept Reading's reliance (the 0151 L3 core) reads the erased
// links as not current, unchanged. It is admitted for that comment alone: its executable SQL (comments stripped) never
// names, calls or redefines L1 or L3, and the comment names L3 exactly once. Held to exactly that below.
const M0247 = '0247_intel_semantic_review_01_person_deletion_routes_v1.sql';
// RE-ANCHORED by ISR-01, the final focused package (0315; Product Owner, 2026-12-27; a declared Controlled Change on L1): what the person tells of someone in
// their life stands as evidence like what they tell of themselves; NOT_SELF is no longer given. Two counted edits of L1, L3 is not named. Held to that below.
const M0315 = '0315_intel_semantic_review_01_shared_corrections_v1.sql';
const M0311 = '0311_intel_semantic_review_01_growth_v1.sql';
const L1_SIGNATURE = "'public.personal_evidence_standing_v1(uuid,text,timestamp with time zone)'";
const PO_D7 = '-- CTKL-01 0229 PO-D7';
const RECORD = 'docs/e2e/QANDEEL_INTEL_TM_01_PERSONAL_EVIDENCE_TRUTH_MAINTENANCE_IMPLEMENTATION_RECORD_v1.md';
const MARK = ' -- INTEL-TM-01 (0151)';
const AR_HISTORICAL = Object.freeze({
  REVIEW_PENDING: 'هذا الاستنتاج يحتاج إلى مراجعة بعد تغيير معلومات كان يعتمد عليها.',
  NO_REMAINING_SUPPORT: 'لا توجد حاليًا معلومات مؤهلة تدعم هذا الاستنتاج، ولذلك لن يعتمد عليه قنديل.',
});
const EN_HISTORICAL = Object.freeze({
  REVIEW_PENDING: 'This conclusion needs review after a change to information it relied on.',
  NO_REMAINING_SUPPORT: "No eligible information currently supports this conclusion, so QANDEEL won't rely on it.",
});

const AR = rebrandApproved(AR_HISTORICAL); // ANDEEL brand migration (2026-12-19): the record keeps the historical wording
const EN = rebrandApproved(EN_HISTORICAL);

/** Every non-spec TypeScript file under apps/api/src, by path. */
function apiSources() {
  const out = {};
  const walk = (dir) => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) out[path] = read(path);
    }
  };
  walk('apps/api/src');
  return out;
}

const shipped = Object.freeze({
  migrations: readdirSync(join(root, MIGRATIONS)).filter((name) => name.endsWith('.sql')).sort(),
  m0151: read(`${MIGRATIONS}/${M0151}`),
  m0063: read(`${MIGRATIONS}/0063_question_information_gap_closed_loop_v1.sql`),
  // MEM-AR-01C (K-2): 0152 is the one later migration admitted to redefine the L1 / L3 predicates (CC-M2', CC-M3');
  // it is held to exactly that below, and every other migration still may not reference them.
  m0152: read(`${MIGRATIONS}/${M0152}`),
  // S8B-03 CP1 (2026-10-31, E2): 0186 is admitted to re-create L1 (`personal_evidence_standing_v1`) once, for MACHINE_ASR
  // Evidence, and nothing else of L1 / L3; it is held to exactly that below.
  m0186: read(`${MIGRATIONS}/${M0186}`),
  // COSMOS E-2 Reading correction (PO directive 2026-11-21; contract §31.10): 0200 is admitted to CALL the L3 core — the
  // Personal projection V2 withholds a Reading's own words exactly as every other surface does — and nothing else of L1 /
  // L3; it is held to exactly that below.
  m0328: read(`${MIGRATIONS}/${M0328}`),
  m0200: read(`${MIGRATIONS}/${M0200}`),
  // INTEL-RECOVERY-01 completion round (C1, amendment R-8): 0210 re-states 0200's projection with one declared name edit
  // (ANDEEL's name, database/verify-migration-0210.mjs T0d), so it carries 0200's ONE call of the L3 core and nothing
  // else of L1 / L3; it is held to exactly what 0200 is held to below.
  m0210: read(`${MIGRATIONS}/${M0210}`),
  m0213: read(`${MIGRATIONS}/${M0213}`),
  m0219: read(`${MIGRATIONS}/${M0219}`),
  m0220: read(`${MIGRATIONS}/${M0220}`),
  m0224: read(`${MIGRATIONS}/${M0224}`),
  m0229: read(`${MIGRATIONS}/${M0229}`),
  m0292: read(`${MIGRATIONS}/0292_intel_semantic_review_01_personal_reply_knowledge_v1.sql`).replace(/\r\n/gu, "\n"),
  m0247: read(`${MIGRATIONS}/${M0247}`),
  m0315: read(`${MIGRATIONS}/${M0315}`),
  m0311: read(`${MIGRATIONS}/${M0311}`),
  otherMigrationTexts: readdirSync(join(root, MIGRATIONS)).filter((name) => name.endsWith('.sql') && name !== M0151 && name !== M0152 && name !== M0186 && name !== M0200 && name !== M0210 && name !== M0213 && name !== M0219 && name !== M0220 && name !== M0224 && name !== M0229 && name !== M0247 && name !== M0315 && name !== M0311 && name !== M0328).map((name) => read(`${MIGRATIONS}/${name}`)).join('\n'),
  api: apiSources(),
  mobileApi: read('apps/mobile/src/runtime-entry/understanding-api.ts'),
  mobileCopy: read('apps/mobile/src/understanding/copy.ts'),
  mobileSurface: read('apps/mobile/src/understanding/UnderstandingSurface.tsx'),
  mobileController: read('apps/mobile/src/understanding/understanding-controller.ts'),
  verifier: read('database/verify-migration-0151.mjs'),
  packageJson: read('package.json'),
  apiCi: read('.github/workflows/api-ci.yml'),
  record: read(RECORD),
  backlog: read('docs/archive/2026-12-reconciliation/BACKLOG_UNTIL_2026-12-29.md'),
});
const api = (world, file) => world.api[`apps/api/src/${file}`] ?? '';
const code = (text) => text.replace(/--[^\n]*/gu, '');

// ---------------------------------------------------------------------------------------------------------------
// Detectors.

function migrationViolations(world) {
  const out = [];
  if (!world.migrations.includes(M0151)) out.push('migration 0151 is missing');
  const m = code(world.m0151);
  if (/ERRCODE\s*=\s*'(?:40001|40P01|PT409)'/u.test(m)) out.push('0151 raises a retryable or PROD-RETRY-01-tracked SQLSTATE');
  if (/'(?:REJECTED|RETIRED)'/u.test(m)) out.push('0151 writes a lifecycle status');
  if (/\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.finalize_conversation_turn_v2\b/u.test(m)) out.push('finalize v2 is redefined');
  if (/\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.canonical_eligible_memory_ids_v1\b/u.test(m)) out.push('the canonical Evidence projection (L2) is redefined');
  if (!/^CREATE FUNCTION public\.select_formal_question_opportunity_v1\(/mu.test(world.m0063)) out.push('0063 no longer defines the selector (historical migration edited)');
  if (world.m0151.split('\n').filter((line) => line.endsWith(MARK)).length !== 3) out.push('the selector does not carry exactly three marked reliance lines');
  if (!/CREATE TRIGGER formal_question_turn_binding_reliance_guard\s+BEFORE UPDATE ON public\.formal_question_turn_bindings\s+FOR EACH ROW WHEN \(OLD\.state = 'SELECTED' AND NEW\.state = 'BOUND'\)/u.test(world.m0151)) out.push('the bind-time guard is not exactly SELECTED -> BOUND');
  if (!/RAISE EXCEPTION 'QUESTION_BINDING_RELIANCE_WITHHELD' USING ERRCODE='42501'/u.test(world.m0151)) out.push('the bind refusal is not the 42501 family');
  if (!/WHEN \(NOT \(OLD\.supporting_evidence_ids <@ NEW\.supporting_evidence_ids AND OLD\.contradicting_evidence_ids <@ NEW\.contradicting_evidence_ids\)\)/u.test(world.m0151)) out.push('the link-removal guard does not fire on every removal');
  if (!/GRANT EXECUTE ON FUNCTION public\.hypothesis_evidence_reliance_v1\(uuid\[\]\) TO authenticated;/u.test(world.m0151)) out.push('the authenticated reliance read is not granted');
  if ((world.m0151.match(/^GRANT EXECUTE ON FUNCTION /gmu) ?? []).length !== 4) out.push('0151 grants EXECUTE on something beyond the three entry points and the unchanged selector');
  if ((code(world.m0315).match(/personal_evidence_standing_v1/gu) ?? []).length !== 1 || /hypothesis_evidence_change_core_v1/u.test(world.m0315)) out.push('0315 does more to L1 / L3 than its one declared edit');
  if (/personal_evidence_standing_v1|hypothesis_evidence_change_core_v1/u.test(world.otherMigrationTexts)) out.push('another migration references the L1 / L3 predicates');
  if (/personal_evidence_standing_v1|hypothesis_evidence_change_core_v1/u.test(code(world.m0247))
    || (world.m0247.match(/personal_evidence_standing_v1/gu) ?? []).length !== 0
    || (world.m0247.match(/^--[^\n]*\(0151 hypothesis_evidence_change_core_v1\)/gmu) ?? []).length !== 1
    || (world.m0247.match(/hypothesis_evidence_change_core_v1/gu) ?? []).length !== 1) out.push('0247 references the L1 / L3 predicates beyond its one comment');
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 7 (0311, CA-S7-12, 2026-12-26; declared): evidence whose time went by still supports. 0311 changes
  // that one condition of the L3 core in place, and names neither predicate anywhere else.
  if (/personal_evidence_standing_v1/u.test(world.m0311) || (world.m0311.match(/hypothesis_evidence_change_core_v1/gu) ?? []).length !== 1
    || !world.m0311.includes("'from', $e$l.standing = 'CURRENT') AS current_support$e$, 'to', $e$l.standing IN ('CURRENT', 'LAPSED')) AS current_support$e$)));")) {
    out.push('0311 does more than let evidence whose time went by still support');
  }
  // 0200 calls the L3 core once, as a consumer: it never names L1, and it defines or replaces neither predicate.
  // RE-ANCHORED by R3 WP2 (0328, the Product Owner's approval of 2026-12-31; declared): V2's text moved whole into its core, so the one call 0200 made is written there; neither predicate is redefined.
  if (/personal_evidence_standing_v1/u.test(world.m0328) || (code(world.m0328).match(/public\.hypothesis_evidence_change_core_v1\(/gu) ?? []).length !== 1
    || /\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(?:hypothesis_evidence_change_core_v1|personal_evidence_standing_v1)\b/u.test(world.m0328)) out.push('0328 does more than call the L3 core once');
  if (/personal_evidence_standing_v1/u.test(world.m0200) || (code(world.m0200).match(/public\.hypothesis_evidence_change_core_v1\(/gu) ?? []).length !== 1
    || /\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(?:hypothesis_evidence_change_core_v1|personal_evidence_standing_v1)\b/u.test(world.m0200)) {
    out.push('0200 does more than call the L3 core once');
  }
  if (/personal_evidence_standing_v1/u.test(world.m0210) || (code(world.m0210).match(/public\.hypothesis_evidence_change_core_v1\(/gu) ?? []).length !== 1
    || /\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(?:hypothesis_evidence_change_core_v1|personal_evidence_standing_v1)\b/u.test(world.m0210)) {
    out.push('0210 does more than re-state the one call of the L3 core 0200 makes');
  }
  // MEM-AR-01C (K-2): in 0152 the predicates appear only inside their own two CREATE OR REPLACE bodies (the Controlled
  // Changes CC-M2' and CC-M3'), and nowhere else in that migration.
  const m0152 = code(world.m0152);
  const bodyOf = (name) => { const start = m0152.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`); return start < 0 ? '' : m0152.slice(start, m0152.indexOf('$$;', start) + 3); };
  const standing = bodyOf('personal_evidence_standing_v1'), core = bodyOf('hypothesis_evidence_change_core_v1');
  if (!standing || !core) out.push('0152 does not redefine both L1 and L3 as its Controlled Changes');
  if (/personal_evidence_standing_v1|hypothesis_evidence_change_core_v1/u.test(m0152.replace(standing, '').replace(core, ''))) out.push('0152 references the L1 / L3 predicates outside its two Controlled Changes');
  if (/\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(?:reevaluate_withdrawn_hypothesis_evidence_core_v1|guard_hypothesis_evidence_link_removal_v1|guard_formal_question_binding_reliance_v1|select_formal_question_opportunity_v1)\b/u.test(m0152)) out.push('0152 redefines the housekeeping, the link guard, the bind guard or the selector');
  // S8B-03 CP1 (E2): in 0186 L1 appears only inside its own one CREATE OR REPLACE body; L3 is not referenced at all.
  const m0186 = code(world.m0186);
  const l1Start = m0186.indexOf('CREATE OR REPLACE FUNCTION public.personal_evidence_standing_v1(');
  const l1 = l1Start < 0 ? '' : m0186.slice(l1Start, m0186.indexOf('$$;', l1Start) + 3);
  if (!l1) out.push('0186 does not re-create L1 as its E2');
  if (/personal_evidence_standing_v1|hypothesis_evidence_change_core_v1/u.test(m0186.replace(l1, ''))) out.push('0186 references the L1 / L3 predicates outside its one E2 body');
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-1 (0213, E-C): exactly one call of the L3 core (the reliance gate of the topic knowledge
  // read) and exactly one call of L1 (each evidence link's present standing); L3 is never redefined.
  // CTKL-01 Step B, Controlled Change §7c (the Product Owner's Final Decisions, 2026-12-04; D-CTKL-13 / §10): 0213 re-creates
  // L1 ONCE, parse-once (plpgsql) - the 0186 E2 CASE verbatim, the lookup keyed by the memory id parsed once per call instead
  // of once per row of the person's memories; the leaf's answer is proven identical (reliance-leaf-task6-0213.json). Outside
  // that one body 0213 still calls L1 exactly once and L3 exactly once and redefines neither.
  const m0213 = code(world.m0213);
  const l1At0213 = m0213.indexOf('CREATE OR REPLACE FUNCTION public.personal_evidence_standing_v1(');
  const l1Body0213 = l1At0213 < 0 ? '' : m0213.slice(l1At0213, m0213.indexOf('$$;', l1At0213) + 3);
  if (!l1Body0213) out.push('0213 does not carry its one §7c re-creation of L1');
  const rest0213 = m0213.replace(l1Body0213, '');
  if ((rest0213.match(/public\.hypothesis_evidence_change_core_v1\(/gu) ?? []).length !== 1
    || (rest0213.match(/public\.personal_evidence_standing_v1\(/gu) ?? []).length !== 1
    || /\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(?:hypothesis_evidence_change_core_v1|personal_evidence_standing_v1)\b/u.test(rest0213)) {
    out.push('0213 does more than call the L3 core once and L1 once beside its one §7c re-creation of L1');
  }
  // The §7c body keeps the 0186 law: the same CASE, standing for standing, condition for condition.
  const caseOf = (body) => body.slice(body.indexOf('CASE'), body.indexOf(' END', body.indexOf('CASE')) + 4).replace(/\s+/gu, ' ');
  if (l1 && l1Body0213 && caseOf(l1Body0213) !== caseOf(l1)) out.push('0213 §7c changes the standing law of 0186 E2');
  if (l1Body0213 && !/LANGUAGE plpgsql STABLE SET search_path=''/u.test(l1Body0213)) out.push('0213 §7c is not the parse-once plpgsql leaf');
  // 0219 (D-CTKL-14): the read v2 calls the L3 core once and L1 once, as 0213's E-C does, and redefines neither.
  const m0219 = code(world.m0219);
  if ((m0219.match(/public\.hypothesis_evidence_change_core_v1\(/gu) ?? []).length !== 1
    || (m0219.match(/public\.personal_evidence_standing_v1\(/gu) ?? []).length !== 1
    || /\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(?:hypothesis_evidence_change_core_v1|personal_evidence_standing_v1)\b/u.test(m0219)) {
    out.push('0219 does more than call the L3 core once and L1 once');
  }
  // 0220 (CTKL-01 AEA): the housekeeping's pre-lock calls L1 once, never the L3 core, and redefines neither.
  const m0220 = code(world.m0220);
  if ((m0220.match(/public\.hypothesis_evidence_change_core_v1\(/gu) ?? []).length !== 0
    || (m0220.match(/public\.personal_evidence_standing_v1\(/gu) ?? []).length !== 1
    || /\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(?:hypothesis_evidence_change_core_v1|personal_evidence_standing_v1)\b/u.test(m0220)) {
    out.push('0220 does more than call L1 once');
  }
  // 0224 (CTKL-01 C-16): the MEMORY_WRITE recovery derives its disposition from L1 once, never the L3 core, and redefines neither.
  const m0224 = code(world.m0224);
  if ((m0224.match(/public\.hypothesis_evidence_change_core_v1\(/gu) ?? []).length !== 0
    || (m0224.match(/public\.personal_evidence_standing_v1\(/gu) ?? []).length !== 1
    || /\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(?:hypothesis_evidence_change_core_v1|personal_evidence_standing_v1)\b/u.test(m0224)) {
    out.push('0224 does more than call L1 once');
  }
  // 0229 (CTKL-01 Task 6, PO-D7): one re-creation of L1 = 0213 §7c's body plus exactly one marked line; nothing else.
  const m0229 = world.m0229.replace(/\r\n/gu, '\n');
  const l1At0229 = m0229.indexOf('CREATE OR REPLACE FUNCTION public.personal_evidence_standing_v1(');
  const l1Body0229 = l1At0229 < 0 ? '' : m0229.slice(l1At0229, m0229.indexOf('$$;', l1At0229) + 3);
  const marked0229 = l1Body0229.split('\n').filter((line) => line.includes(PO_D7));
  if (!l1Body0229 || m0229.indexOf('CREATE OR REPLACE FUNCTION public.personal_evidence_standing_v1(', l1At0229 + 1) >= 0) out.push('0229 does not carry exactly one re-creation of L1');
  if (marked0229.length !== 1
    || !/^\s*WHEN m\.status = 'SUPERSEDED' AND EXISTS \(SELECT 1 FROM public\.memory_compound_dispositions d WHERE d\.compound_memory_id = m\.id AND d\.user_id = m\.user_id AND d\.disposition = 'CORRECTED'\) THEN 'OTHER' -- CTKL-01 0229 PO-D7$/u.test(marked0229[0] ?? '')
    || code(l1Body0229.split('\n').filter((line) => !line.includes(PO_D7)).join('\n')) !== l1Body0213.replace(/\r\n/gu, '\n')) {
    out.push('0229 changes L1 beyond its one marked PO-D7 line');
  }
  const l1Lines = l1Body0229.split('\n');
  const markedAt = l1Lines.findIndex((line) => line.includes(PO_D7));
  if (markedAt < 0 || !/WHEN m\.status = 'SUPERSEDED' THEN 'CORRECTED'/u.test(l1Lines[markedAt + 1] ?? '')) out.push('0229 PO-D7 is not placed right before the SUPERSEDED line');
  const rest0229 = code(m0229.replace(l1Body0229, '')).split(L1_SIGNATURE).join('');
  if (/personal_evidence_standing_v1|hypothesis_evidence_change_core_v1/u.test(rest0229)) out.push('0229 references the L1 / L3 predicates outside its one Controlled Change');
  return out;
}

function consumerViolations(world) {
  const out = [];
  // RE-PINNED by ISR-01 Stage 5 (CA-S5-07, 2026-12-23): the reasoning context is retired. The one knowledge read (0292) answers only
  // Readings whose reliance is NONE — found, held or opened alike — and nothing on the reply's path reads Readings another way.
  const knowledgeRead = code(world.m0292);
  const usable = knowledgeRead.slice(knowledgeRead.indexOf('CREATE FUNCTION cognition_private.reply_reading_ids_v1('), knowledgeRead.indexOf('$$;', knowledgeRead.indexOf('CREATE FUNCTION cognition_private.reply_reading_ids_v1(')));
  if (!usable.includes('AND public.hypothesis_reliance_usable_v1(p_user_id, h.id)')) out.push('the knowledge read does not keep only reliable items');
  if (!/v_readings := ARRAY\(SELECT cognition_private\.reply_reading_ids_v1\(p_user_id,\s+pg_catalog\.array_remove\(v_found_readings \|\| p_retained_reading_ids \|\| v_opened, NULL\)\)\);/u.test(knowledgeRead)) out.push('a withheld item can still be found, held or the discussed item');
  if (!/INTO v_reading_rows FROM public\.hypotheses h WHERE h\.user_id = p_user_id AND h\.id = ANY \(v_readings\);/u.test(knowledgeRead)) out.push('the knowledge read answers items outside the reliable list');
  if (world.api['apps/api/src/hypothesis/hypothesis-reasoning-context.service.ts'] !== undefined) out.push('the retired reasoning context is back beside the knowledge read');
  if (/HypothesisService|HypothesisRepository|listActiveForUser/u.test(api(world, 'memory/personal-reply-knowledge.service.ts'))) out.push('the supply reads Readings outside the knowledge read');
  const generation = api(world, 'hypothesis/hypothesis-generation.service.ts');
  if (!generation.includes('this.hypotheses.listReliableActiveForUser(userId, accessToken)') || generation.includes('listActiveForUser(')) out.push('authenticated generation sees withheld items');
  const authority = api(world, 'hypothesis/hypothesis-evidence-association-authority.service.ts');
  if ((authority.match(/listReliableActiveForUser\(/gu) ?? []).length !== 2 || authority.includes('listActiveForUser(')) out.push('authenticated association sees withheld items');
  const enrichment = api(world, 'background-intelligence/background-intelligence-enrichment.service.ts');
  if (!enrichment.includes('existingActiveHypotheses:await this.listReliableActiveHypotheses(context)')) out.push('background generation sees withheld items');
  if ((enrichment.match(/this\.data\.listActiveHypotheses\(/gu) ?? []).length !== 1 || /\basync listActiveHypotheses\(/u.test(enrichment)) out.push('the background raw list is read outside the reliable list');
  const association = api(world, 'post-response-intelligence/model-assisted-hypothesis-association.service.ts');
  if ((association.match(/listReliableActiveHypotheses\(/gu) ?? []).length !== 2 || association.includes('listActiveHypotheses(')) out.push('background association sees withheld items');
  const rawReaders = Object.entries(world.api).filter(([, text]) => text.includes('.listActiveForUser(')).map(([path]) => path.replace('apps/api/src/', '')).sort();
  if (JSON.stringify(rawReaders) !== JSON.stringify(['hypothesis/hypothesis.service.ts', 'understanding/understanding.service.ts', 'memory/evidence.service.ts', 'memory/memory-runtime.service.ts'].sort())) { // MEM-AR-01C: MemoryWriteService removed
    out.push(`unexpected raw active-list readers: ${rawReaders}`);
  }
  return out;
}

function understandingViolations(world) {
  const out = [];
  const service = api(world, 'understanding/understanding.service.ts');
  const projection = api(world, 'understanding/understanding-projection.ts');
  if (!service.includes("summary: change === 'NONE' ? hypothesis.statement : null,")) out.push('a withheld statement can be shown');
  if (!service.includes('withheld: change !== \'NONE\',')) out.push('the confidence projection does not know the item is withheld');
  if (!/const alternatives = withheld \? \[\] : hypothesis\.competing_hypothesis_ids\s+\.flatMap\(\(id\) => context\.surfaced\.filter\(\(value\) => value\.id === id && this\.evidenceChange\(value, context\) === 'NONE'\)/u.test(service)) out.push('alternatives can name a withheld item');
  const open = service.indexOf('async openDiscussion(');
  const guard = service.indexOf("(await this.hypotheses.readEvidenceReliance(token, [hypothesis])).get(hypothesis.id) !== 'NONE'", open);
  const write = service.indexOf('this.repository.openDiscussion(', open);
  if (open < 0 || guard < 0 || write < 0 || guard > write) out.push('a withheld item can become the discussion focus');
  const mixed = projection.indexOf("if (facts.status === 'MIXED') return 'MIXED';");
  const withheld = projection.indexOf("if (facts.withheld) return 'NEEDS_MORE';");
  const rule3 = projection.indexOf("if (facts.eligibleSupporting > 0 && facts.eligibleContradicting > 0) return 'MIXED';");
  if (mixed < 0 || withheld < mixed || rule3 < withheld) out.push('a withheld item can be projected as Clear, Taking shape or rule-3 Mixed');
  if (!projection.includes("} else if (value.summary !== null || (value.confidence !== 'MIXED' && value.confidence !== 'NEEDS_MORE')) reject();")) out.push('the outbound audit admits a withheld statement or an optimistic state');
  if (!projection.includes("if (value.evidenceChange !== 'NONE' && [value.evidence, value.contradictions, value.alternatives, value.unresolved]")) out.push('the outbound audit admits withheld detail text');
  return out;
}

function mobileViolations(world) {
  const out = [];
  if (!world.mobileApi.includes("const EVIDENCE_CHANGES: readonly string[] = Object.freeze(['NONE', 'REVIEW_PENDING', 'NO_REMAINING_SUPPORT']);")) out.push('the decoder does not know the three evidence changes');
  if (!world.mobileApi.includes("if (evidenceChange === 'NONE' ? !isText(summary) : summary !== null || (confidence !== 'MIXED' && confidence !== 'NEEDS_MORE')) return null;")) out.push('the decoder admits a withheld statement or an optimistic state');
  if (!world.mobileApi.includes("if (summary.evidenceChange !== 'NONE' && [evidence, contradictions, alternatives, unresolved].some((list) => list.length > 0)) return null;")) out.push('the decoder admits withheld detail text');
  for (const [key, text] of Object.entries(AR)) if (!world.mobileCopy.includes(`${key}: '${text}'`)) out.push(`the approved Arabic ${key} line drifted`);
  for (const [key, text] of Object.entries(EN)) if (!world.mobileCopy.includes(`${key}: ${JSON.stringify(text)}`) && !world.mobileCopy.includes(`${key}: '${text}'`)) out.push(`the English ${key} line drifted`);
  if (world.mobileSurface.split('\n').some((line) => line.includes('accessibilityLabel=') && /\b(?:item|view|discussion)\.summary\b/u.test(line))) {
    out.push('a screen reader can be given the statement field directly');
  }
  if (!world.mobileSurface.includes('{withheld ? null : <View style={{ paddingTop: 24 }}>')) out.push('a withheld item offers talk');
  if (!world.mobileController.includes("if (view.evidenceChange !== 'NONE' || view.summary === null) return null;")) out.push('the controller can open a discussion of a withheld item');
  return out;
}

function dispatcherViolations(world) {
  const out = [];
  const dispatcher = api(world, 'post-response-intelligence/post-response-intelligence-dispatcher.service.ts');
  const reread = "if(turn.processing_path!==execution.processing_path)return this.terminal(execution,'QUARANTINED','CANONICAL_MISMATCH','CANONICAL_REREAD');";
  const at = dispatcher.indexOf(reread);
  const step = dispatcher.indexOf('await this.maintainWithdrawnEvidence(context);');
  if (at < 0 || step < at || dispatcher.slice(at + reread.length, step).replace(/\/\/[^\n]*/gu, '').trim() !== '') out.push('the housekeeping is not the step right after the canonical reread');
  const body = dispatcher.match(/private async maintainWithdrawnEvidence\([^)]*\):Promise<void>\{([\s\S]*?)\n \}/u)?.[1] ?? null;
  if (body === null) out.push('the housekeeping step is missing');
  else {
    if (!/try\{await this\.enrichment\.reevaluateWithdrawnHypothesisEvidence\(context\);\}catch/u.test(body)) out.push('a housekeeping failure is not caught');
    if (/return false|this\.terminal\(|throw /u.test(body)) out.push('a housekeeping failure can quarantine, redeliver or end the execution');
  }
  if (!api(world, 'observability/telemetry.service.ts').includes("['PERSONAL_EVIDENCE_TRUTH_MAINTENANCE',new Map([['withdrawal_reevaluate',new Set(['success',...OPERATION_FAILURES])]])],")) out.push('the housekeeping telemetry relation drifted');
  return out;
}

function registrationViolations(world) {
  const out = [];
  const pkg = JSON.parse(world.packageJson);
  if (pkg.scripts['verify:personal-evidence-truth-maintenance:integration'] !== 'node --env-file-if-exists=.env database/verify-migration-0151.mjs') out.push('the verifier script is not registered');
  if (pkg.scripts['test:intel-tm-01-personal-evidence-truth-maintenance-contract'] !== 'node --test tests/intel-tm-01-personal-evidence-truth-maintenance-contract.test.mjs') out.push('this contract is not registered');
  if (world.apiCi.split('run: npm run verify:personal-evidence-truth-maintenance:integration\n').length !== 2) out.push('API CI does not run the verifier exactly once');
  const contractStep = 'run: npm run test:intel-tm-01-personal-evidence-truth-maintenance-contract}';
  if (world.apiCi.split(contractStep).length !== 2 || world.apiCi.indexOf(contractStep) > world.apiCi.indexOf('run: npm run test:forward-safety-contract}')) out.push('API CI does not run this contract once, before the forward-safety gate');
  for (const proof of ['T12 race: a forget in flight during the bind', 'T13 race: the bind commits first', 'T15: the governed erasure removes the records', 'catalog: the selector is 0063 plus exactly the three marked lines']) {
    if (!world.verifier.includes(proof)) out.push(`the verifier lost: ${proof}`);
  }
  return out;
}

function recordViolations(world) {
  const out = [];
  if (!/^\*\*Status:\*\* `INTEL-TM-01` — \*\*(?:IMPLEMENTED|CLOSED|MERGED)/mu.test(world.record)) out.push('the record carries no lifecycle banner');
  for (const section of ['**CC-1 — Evidence withdrawal and provenance**', '**CC-2 — Understanding**', '**CC-3 — Question safety**', '**CC-4 — Background housekeeping**', '- **L-1:**', '- **L-2:**', '**R3-G — general question-finalization version recheck']) {
    if (!world.record.includes(section)) out.push(`the record lost: ${section}`);
  }
  if (!/\| `QAN-BL-INTEL-01` \| Personal Evidence Invalidation/u.test(world.backlog)) out.push('QAN-BL-INTEL-01 left the backlog index');
  if (!world.backlog.includes('- **Current truth (INTEL-TM-01, 2026-10-10;')) out.push('the backlog does not record the repository resolution of QAN-BL-INTEL-01');
  if (!world.backlog.includes('- **Triggered check (INTEL-TM-01, 2026-10-10):**')) out.push('the backlog does not record the QAN-BL-INTEL-02 triggered check');
  return out;
}

function rerunViolations(world) {
  const out = [];
  const line = world.record.match(/^- \*\*CI-01 F1 re-run:\*\* `scripts\/ci-01\/results\/([0-9a-f]{40})\.json`/mu);
  if (!line) return ['the record names no CI-01 F1 re-run on the implementation SHA'];
  const path = `scripts/ci-01/results/${line[1]}.json`;
  if (!existsSync(join(root, path))) return [`${path} is missing`];
  const results = JSON.parse(read(path));
  if (results.repository?.head !== line[1]) out.push('the re-run is not named after the SHA it measured');
  const f1 = results.scenarios?.F1?.yields;
  if (!f1?.pg02 || f1.pg02.reliedOnAfterWithdrawal !== 0) out.push('a Hypothesis depending on forgotten or disabled Memory was still relied on');
  if (!(f1?.pg02?.dependedOnWithdrawnOrCorrected > 0)) out.push('the F1 re-run is vacuous: no Hypothesis depended on withdrawn Memory');
  if (f1?.forget?.hypothesisInjectedAfterForget !== 0) out.push('a withheld Hypothesis was injected after forget');
  if (!existsSync(join(root, 'scripts/ci-01/results/6a5fa42186c880d8c8cb2eee88f7b2b97cf44b24.json'))) out.push('the CI-01 baseline results were removed');
  return out;
}

const DETECTORS = { migrationViolations, consumerViolations, understandingViolations, mobileViolations, dispatcherViolations, registrationViolations, recordViolations, rerunViolations };

for (const [name, detector] of Object.entries(DETECTORS)) {
  test(`the shipped repository is clean: ${name}`, () => {
    assert.deepEqual(detector(shipped), [], name);
  });
}

const plant = (key, from, to) => {
  const text = key.startsWith('api:') ? shipped.api[`apps/api/src/${key.slice(4)}`] : shipped[key];
  assert.ok(text.includes(from), `planting anchor missing in ${key}: ${from.slice(0, 80)}`);
  const replaced = text.replace(from, to);
  return key.startsWith('api:') ? { ...shipped, api: { ...shipped.api, [`apps/api/src/${key.slice(4)}`]: replaced } } : { ...shipped, [key]: replaced };
};

const PLANTED = [
  // CTKL-01 Task 6 (0229, PO-D7): the one marked line, and nothing else of L1 / L3.
  ['0229 changes another L1 line', 'migrationViolations', () => plant('m0229', "WHEN m.status = 'SUPERSEDED' THEN 'CORRECTED'", "WHEN m.status = 'SUPERSEDED' THEN 'OTHER'")],
  ['0229 marks a second L1 line', 'migrationViolations', () => plant('m0229', "WHEN m.status IN ('DELETED','DISABLED') THEN 'WITHDRAWN'", "WHEN m.status IN ('DELETED','DISABLED') THEN 'WITHDRAWN' -- CTKL-01 0229 PO-D7")],
  ['0229 calls the L3 core', 'migrationViolations', () => plant('m0229', 'COMMIT;', 'SELECT public.hypothesis_evidence_change_core_v1(NULL, NULL, NULL, NULL, NULL);\nCOMMIT;')],
  ['0229 calls L1 outside its re-creation', 'migrationViolations', () => plant('m0229', 'COMMIT;', 'SELECT public.personal_evidence_standing_v1(NULL, NULL, NULL);\nCOMMIT;')],
  ['the bind refusal becomes PT409', 'migrationViolations', () => plant('m0151', "RAISE EXCEPTION 'QUESTION_BINDING_RELIANCE_WITHHELD' USING ERRCODE='42501',", "RAISE EXCEPTION 'QUESTION_BINDING_RELIANCE_WITHHELD' USING ERRCODE='PT409',")],
  ['the bind guard fires on every update', 'migrationViolations', () => plant('m0151', "FOR EACH ROW WHEN (OLD.state = 'SELECTED' AND NEW.state = 'BOUND')", 'FOR EACH ROW')],
  ['a selector reliance line is dropped', 'migrationViolations', () => plant('m0151', MARK, '')],
  // COSMOS E-2 Reading correction: 0200 may only CALL the L3 core.
  ['0200 names the L1 predicate', 'migrationViolations', () => plant('m0200', 'BEGIN;', 'BEGIN;\nSELECT public.personal_evidence_standing_v1(NULL, NULL, NULL);')],
  ['0200 replaces the L3 core', 'migrationViolations', () => plant('m0200', 'BEGIN;', "BEGIN;\nCREATE OR REPLACE FUNCTION public.hypothesis_evidence_change_core_v1() RETURNS text LANGUAGE sql AS 'SELECT 1';")],
  ['0328 calls the L3 core twice', 'migrationViolations', () => ({ ...shipped, m0328: `${shipped.m0328}\nSELECT public.hypothesis_evidence_change_core_v1(NULL, NULL, NULL, NULL, NULL);` })],
  // MEM-AR-01C (K-2): 0152 may touch the predicates only through its two Controlled Changes.
  ['0152 uses the L1 predicate outside its Controlled Changes', 'migrationViolations', () => plant('m0152', 'CREATE FUNCTION public.memory_subject_v1(', 'SELECT public.personal_evidence_standing_v1(NULL, NULL, NULL);\nCREATE FUNCTION public.memory_subject_v1(')],
  ['0152 redefines the bind guard', 'migrationViolations', () => plant('m0152', 'COMMIT;', 'CREATE OR REPLACE FUNCTION public.guard_formal_question_binding_reliance_v1() RETURNS trigger AS $$ BEGIN RETURN NEW; END; $$ LANGUAGE plpgsql;\nCOMMIT;')],
  ['the knowledge read stops asking reliance', 'consumerViolations', () => plant('m0292', '     AND public.hypothesis_reliance_usable_v1(p_user_id, h.id)\n', '')],
  ['the opened item skips the reliance check', 'consumerViolations', () => plant('m0292', 'pg_catalog.array_remove(v_found_readings || p_retained_reading_ids || v_opened, NULL)))', 'pg_catalog.array_remove(v_found_readings || p_retained_reading_ids, NULL))) || v_opened')],
  ['the retired reasoning context comes back', 'consumerViolations', () => ({ ...shipped, api: { ...shipped.api, 'apps/api/src/hypothesis/hypothesis-reasoning-context.service.ts': 'export class HypothesisReasoningContextService {}' } })],
  ['generation reads the raw list', 'consumerViolations', () => plant('api:hypothesis/hypothesis-generation.service.ts', 'listReliableActiveForUser(userId, accessToken)', 'listActiveForUser(userId, accessToken)')],
  ['background association reads the raw list', 'consumerViolations', () => plant('api:post-response-intelligence/model-assisted-hypothesis-association.service.ts', 'this.enrichment.listReliableActiveHypotheses(context)', 'this.enrichment.listActiveHypotheses(context)')],
  ['a withheld statement is shown', 'understandingViolations', () => plant('api:understanding/understanding.service.ts', "summary: change === 'NONE' ? hypothesis.statement : null,", 'summary: hypothesis.statement,')],
  ['a withheld item may be Clear', 'understandingViolations', () => plant('api:understanding/understanding-projection.ts', "  if (facts.withheld) return 'NEEDS_MORE';\n", '')],
  ['the mobile decoder accepts a withheld statement', 'mobileViolations', () => plant('mobileApi', "summary !== null || (confidence !== 'MIXED' && confidence !== 'NEEDS_MORE')", "(confidence !== 'MIXED' && confidence !== 'NEEDS_MORE')")],
  ['the Arabic line is reworded', 'mobileViolations', () => plant('mobileCopy', AR.REVIEW_PENDING, 'جاري إعادة تقييم الاستنتاج.')],
  ['the screen reader reads the statement field', 'mobileViolations', () => plant('mobileSurface', 'accessibilityLabel={item.underReview ? `${title}, ${line}', 'accessibilityLabel={item.underReview ? `${title}, ${item.summary}')],
  ['a housekeeping failure redelivers', 'dispatcherViolations', () => plant('api:post-response-intelligence/post-response-intelligence-dispatcher.service.ts', "outcome=classifyOperationalFailure(error)==='TRANSPORT'?'transport_failure':'integrity_failure';", 'return false;')],
  ['the record drops CC-3', 'recordViolations', () => plant('record', '**CC-3 — Question safety**', '**CC-3 — retired**')],
];

for (const [name, detector, world] of PLANTED) {
  test(`planted defect is rejected: ${name}`, () => {
    assert.notDeepEqual(DETECTORS[detector](world()), [], `${detector} missed: ${name}`);
  });
}
