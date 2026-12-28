// INTEL-SEMANTIC-REVIEW-01 (ISR-01) migration 0249, DEC-11 - the declared re-anchor shared by the earlier verifiers that pin
// the bodies of the two runtime FORGET entry points.
//
// 0249 keeps the live body of public.server_finalize_memory_control_turn_v2 and of public.complete_post_response_personal_
// capture_v6 byte for byte in two internal CORE functions (owner-only), each with exactly ONE added line marked
// '-- ISR-01 0249 DEC-11:' (the person's lock first), and turns v2 / v6 into the retrying entry points (same signatures,
// same grants) that run the core as a whole-retried subtransaction. An earlier verifier that pins the body of v2 / v6
// therefore reads it, once 0249 is applied, from the core, with that one marked line removed. 0249's own verifier
// (verify-migration-0249.mjs) proves the wrappers, the marked lines and the behaviour.
import assert from 'node:assert/strict';
import { before0311Finalize } from './isr-01-0311-successor.mjs';
import { before0320 } from './pmc-0320-anchor.mjs';
import { before0321Finalize } from './pmc-0321-anchor.mjs';

export const FORGET_ATOMICITY_MARK = '-- ISR-01 0249 DEC-11:';
export const FINALIZE_V2 = 'public.server_finalize_memory_control_turn_v2(uuid,uuid,uuid,uuid,text,text,uuid,uuid,text,text,double precision,double precision,timestamp with time zone,uuid[],uuid,text,uuid,text,text,text,uuid,uuid,uuid)';
export const FINALIZE_CORE_V2 = FINALIZE_V2.replace('_turn_v2(', '_turn_core_v2(');
export const CAPTURE_V6 = 'public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer)';
export const CAPTURE_CORE_V6 = CAPTURE_V6.replace('_capture_v6(', '_capture_core_v6(');
const CORE_OF = new Map([[FINALIZE_V2, FINALIZE_CORE_V2], [CAPTURE_V6, CAPTURE_CORE_V6],
  ['public.server_finalize_memory_control_turn_v2', 'public.server_finalize_memory_control_turn_core_v2'],
  ['public.complete_post_response_personal_capture_v6', 'public.complete_post_response_personal_capture_core_v6']]);

/** Whether 0249 is applied (read from the catalogue: 0249 creates the core of v2). `query(sql)` resolves to pg's result. */
export async function forgetAtomicityApplied(query) {
  const result = await query(`SELECT to_regprocedure('${FINALIZE_CORE_V2}') IS NOT NULL AS present`);
  return (result.rows ?? result)[0].present === true;
}

/** Where the body of `fn` (a signature, or a qualified name) lives: its 0249 core once 0249 is applied, else itself. */
export const bodyHolderOf = (fn, applied) => (applied && CORE_OF.has(fn) ? CORE_OF.get(fn) : fn);

/** INTEL-SEMANTIC-REVIEW-01 Stage 5 (0293): the one block it adds to the Memory-control finalize core, exactly as declared there
 *  (a live call closes its own exchange). verify-migration-0293 proves its behaviour. */
export const CALL_EXCHANGE_BLOCK_0293 = [
  '  -- ISR-01 0293: a live call closes its own exchange (0190); the command is committed and its reply is spoken by the call.',
  "  IF EXISTS (SELECT 1 FROM public.conversation_call_turns ct WHERE ct.turn_id = p_source_turn_id AND ct.user_id = p_user_id AND ct.turn_role = 'USER') THEN",
  "    RETURN QUERY SELECT applied, pg_catalog.to_jsonb(source_row), pg_catalog.jsonb_build_object('content', reply);",
  '    RETURN;', '  END IF;', '', ''].join('\n');
function withoutCallExchangeBlock(src) {
  if (!src.includes('ISR-01 0293')) return src;
  assert.equal(src.split(CALL_EXCHANGE_BLOCK_0293).length - 1, 1, 'the 0293 block stands exactly once, as declared');
  const rest = src.replace(CALL_EXCHANGE_BLOCK_0293, () => '');
  assert.ok(!rest.includes('ISR-01 0293'), 'nothing else of 0293 stands in the core');
  return rest;
}

/** A core's source without its one 0249 marked line (asserted to be exactly one) and 0293's one declared block; CRLF normalised.
 *  0320 (Protection & Memory Control, declared): the finalize core with its counted edits undone (they stand after all the others, so they are undone first).
 *  0321 (Protection & Memory Control, declared): the correction moved out of the core into one function, put back word for word before that. */
export function withoutForgetAtomicityLine(src) {
  const lines = before0311Finalize(withoutCallExchangeBlock(before0320(FINALIZE_CORE_V2, before0321Finalize(src.replace(/\r\n/gu, '\n'))))).split('\n');
  assert.equal(lines.filter((line) => line.includes(FORGET_ATOMICITY_MARK)).length, 1, 'the 0249 core carries exactly one marked line');
  return lines.filter((line) => !line.includes(FORGET_ATOMICITY_MARK)).join('\n');
}
