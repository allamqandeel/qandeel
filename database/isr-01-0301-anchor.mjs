// INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (migrations 0297 and 0301): the declared edits by which what was forgotten is withheld,
// read from the migration text itself, for the earlier verifiers that pin a body those migrations edit (a declared re-anchor:
// the pinned body plus exactly these counted edits, nothing else).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`./migrations/${file}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const LITERAL = String.raw`(?:\$([a-z])\$([\s\S]*?)\$[a-z]\$|'((?:[^']|'')*)')`;
const PAIR = new RegExp(`jsonb_build_object\\('from', ${LITERAL},\\s*'to', ${LITERAL}\\)`, 'gu');
const editsOf = (text) => [...text.matchAll(PAIR)].map((m) => ({ from: m[2] ?? m[3].replaceAll("''", "'"), to: m[5] ?? m[6].replaceAll("''", "'") }));

const TEXT_0297 = read('0297_intel_semantic_review_01_withheld_words_v1.sql');
const TEXT_0301 = read('0301_intel_semantic_review_01_forgotten_evidence_v1.sql');

/** Whether 0301 is applied on the database `rows(sql)` reads. */
export async function forgottenEvidence0301Applied(rows) {
  const [r] = await rows("SELECT to_regprocedure('cognition_private.withheld_memories_v1(uuid)') IS NOT NULL AS applied");
  return r.applied === true;
}

/** The edits of one function, by its bare name, in the statement that names it. */
function declared(text, name) {
  const statements = text.split(/\n(?=SELECT pg_temp\.)/u).filter((s) => new RegExp(`(?:'${name}'|\\.${name}\\()`, 'u').test(s.split(';\n')[0]) && s.includes('jsonb_build_object('));
  return statements.flatMap((s) => editsOf(s.slice(0, s.indexOf(';\n') < 0 ? undefined : s.indexOf(';\n'))));
}

/** `body` of the function `name` (schema-qualified or bare) with exactly the declared withholding edits applied; unchanged when it has none. */
export function withholding(body, name) {
  const bare = name.slice(name.lastIndexOf('.') + 1);
  const edits = [...declared(TEXT_0297, bare), ...declared(TEXT_0301, bare)];
  let out = body;
  for (const e of edits) {
    assert.equal(out.split(e.from).length - 1, 1, `${name}: the withholding edit's anchor stands once`);
    out = out.split(e.from).join(e.to);
  }
  return out;
}

/** The reverse: a live body of the function `name` with exactly those edits undone (each must stand once). */
export function withoutWithholding(live, name) {
  const bare = name.slice(name.lastIndexOf('.') + 1);
  let out = askedOneByOneIn(live);
  for (const e of [...declared(TEXT_0297, bare), ...declared(TEXT_0301, bare)].reverse()) {
    assert.equal(out.split(e.to).length - 1, 1, `${name}: the live body carries the withholding edit once`);
    out = out.split(e.to).join(e.from);
  }
  return out;
}

/** 0314 (declared, 2026-12-26) asks the question for all Readings at once: the same line as it was asked, one by one. */
export const askedOneByOneIn = (live) => live.replace(/\(([a-z_0-9.]+) = ANY \(\(SELECT cognition_private\.withheld_readings_v1\((p_user_id|v_row\.user_id)\)\)::uuid\[\]\)\)/gu, 'cognition_private.reading_withheld_v1($2, $1)');

/** A live definition with 0301's own edits undone (each `to` stands once); one that carries none is returned unchanged. */
export function before0301(live) {
  let out = askedOneByOneIn(live);
  for (const e of editsOf(TEXT_0301).filter((x) => x.to.includes('withheld'))) if (out.split(e.to).length === 2) out = out.split(e.to).join(e.from);
  return out;
}

/** The two lines 0301 adds to the one read filter, for a negative control that weakens the filter itself. */
export const READ_FILTER_LINES_0301 = Object.freeze(TEXT_0301.split('\n').filter((l) => /^\s+AND NOT \(p_subject_kind = '(?:MEMORY|READING)'/u.test(l)).map((l) => l.replace(/\$e\$\)+;?$/u, '')));
assert.equal(READ_FILTER_LINES_0301.length, 2, '0301 adds two lines to the read filter');
/** The same line as the live filter carries it: since 0314 the question about a Reading is asked for all of them at once. */
export const readFilterLineLive = (live, line) => (live.includes(line) ? line
  : line.replace('cognition_private.reading_withheld_v1(p_user_id, s)', '(s = ANY ((SELECT cognition_private.withheld_readings_v1(p_user_id))::uuid[]))'));

/** 0307 (QAN-BL-INTEL-47): one forgotten support is enough. (Since 0314 the same rule stands in lost_readings_v1, which reading_withheld_v1 asks.) */
export const forgottenSupport0307Applied = async (rows) =>
  (await rows("SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'reading_withheld_v1' AND (prosrc LIKE '%hypothesis_evidence_withdrawal_reevaluations%' OR prosrc LIKE '%withheld_readings_v1%')) AS yes"))[0].yes;

/** Puts 0301's own rule for a Reading back, for a verifier that proves something else (inside its rolled-back scenario only). */
export async function supplyRuleOf0301(rows) {
  if (!(await forgottenEvidence0301Applied(rows))) return;
  const [, rule] = TEXT_0301.match(/CREATE FUNCTION (cognition_private\.reading_withheld_v1[\s\S]*?\n\$\$;)/u);
  await rows(`CREATE OR REPLACE FUNCTION ${rule}`);
  await askedOneByOne(rows);
}

/** 0314 answers the question for all of them at once: a control that weakens the one-by-one question makes the readers ask that one (no effect before 0314). */
export async function askedOneByOne(rows) {
  if (!(await rows("SELECT to_regprocedure('cognition_private.withheld_readings_v1(uuid)') IS NOT NULL AS yes"))[0].yes) return;
  await rows(`CREATE OR REPLACE FUNCTION cognition_private.withheld_readings_v1(p_user_id uuid) RETURNS uuid[] LANGUAGE plpgsql STABLE SET search_path = '' AS $$
    BEGIN RETURN ARRAY(SELECT h.id FROM public.hypotheses h WHERE h.user_id = p_user_id AND cognition_private.reading_withheld_v1(p_user_id, h.id)); END $$`);
}
