// INTEL-SEMANTIC-REVIEW-01 (ISR-01) migration 0245, DEC-11 - the declared re-anchor shared by the earlier verifiers that pin
// the bodies of the two runtime FORGET entry points.
//
// 0245 keeps the live body of public.server_finalize_memory_control_turn_v2 and of public.complete_post_response_personal_
// capture_v6 byte for byte in two internal CORE functions (owner-only), each with exactly ONE added line marked
// '-- ISR-01 0245 DEC-11:' (the person's lock first), and turns v2 / v6 into the retrying entry points (same signatures,
// same grants) that run the core as a whole-retried subtransaction. An earlier verifier that pins the body of v2 / v6
// therefore reads it, once 0245 is applied, from the core, with that one marked line removed. 0245's own verifier
// (verify-migration-0245.mjs) proves the wrappers, the marked lines and the behaviour.
import assert from 'node:assert/strict';

export const FORGET_ATOMICITY_MARK = '-- ISR-01 0245 DEC-11:';
export const FINALIZE_V2 = 'public.server_finalize_memory_control_turn_v2(uuid,uuid,uuid,uuid,text,text,uuid,uuid,text,text,double precision,double precision,timestamp with time zone,uuid[],uuid,text,uuid,text,text,text,uuid,uuid,uuid)';
export const FINALIZE_CORE_V2 = FINALIZE_V2.replace('_turn_v2(', '_turn_core_v2(');
export const CAPTURE_V6 = 'public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer)';
export const CAPTURE_CORE_V6 = CAPTURE_V6.replace('_capture_v6(', '_capture_core_v6(');
const CORE_OF = new Map([[FINALIZE_V2, FINALIZE_CORE_V2], [CAPTURE_V6, CAPTURE_CORE_V6],
  ['public.server_finalize_memory_control_turn_v2', 'public.server_finalize_memory_control_turn_core_v2'],
  ['public.complete_post_response_personal_capture_v6', 'public.complete_post_response_personal_capture_core_v6']]);

/** Whether 0245 is applied (read from the catalogue: 0245 creates the core of v2). `query(sql)` resolves to pg's result. */
export async function forgetAtomicityApplied(query) {
  const result = await query(`SELECT to_regprocedure('${FINALIZE_CORE_V2}') IS NOT NULL AS present`);
  return (result.rows ?? result)[0].present === true;
}

/** Where the body of `fn` (a signature, or a qualified name) lives: its 0245 core once 0245 is applied, else itself. */
export const bodyHolderOf = (fn, applied) => (applied && CORE_OF.has(fn) ? CORE_OF.get(fn) : fn);

/** A core's source without its one 0245 marked line (asserted to be exactly one); CRLF normalised. */
export function withoutForgetAtomicityLine(src) {
  const lines = src.replace(/\r\n/gu, '\n').split('\n');
  assert.equal(lines.filter((line) => line.includes(FORGET_ATOMICITY_MARK)).length, 1, 'the 0245 core carries exactly one marked line');
  return lines.filter((line) => !line.includes(FORGET_ATOMICITY_MARK)).join('\n');
}
