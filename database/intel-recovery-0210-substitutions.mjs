// INTEL-RECOVERY-01 (migration 0210): the exact edit 0210 makes to the one function it forward-replaces.
//
// The 0209 convention, reused through its own helpers (one derivation, not a second one): 0210 re-creates the origin
// migration's statement verbatim with only the edits listed here, `CREATE FUNCTION` becoming `CREATE OR REPLACE
// FUNCTION`, so the signature, owner and ACL are kept. verify-migration-0210 re-derives the statement from its origin
// file and these edits, requires the result to be written in 0210, and requires the live `prosrc` to be its body.
import { substitutedBody, substitutedStatement } from './replay-recovery-0209-substitutions.mjs';

// Every comment line an edit adds starts with this tag, so a reader of the live body can find it.
export const TAG = 'INTEL-RECOVERY-01 (0210';

export const SUBSTITUTIONS = [
  {
    // QRE-01 P1 / INTEL-LIVE-01 H-3, reviewed by the Product Owner's "intelligence freedom" principle (2026-12-02): an
    // identity-free continuation of a focus - «المكان ده», an omitted subject, an answer, a return to an earlier subject -
    // is the interpretation's judgement and is stored. What stays refused is CONTRADICTORY grounding: a resolved link to a
    // different identity than the one that grounds the attended focus. The attended focus must still exist in this
    // Session before this CU (UNKNOWN_FOCUS_CANDIDATE, above the edit, unchanged).
    key: 'focus-continuity',
    origin: '0066_durable_reference_emerging_focus_sp_substrate_v1.sql',
    header: 'FUNCTION public.persist_conversation_unit_focus_semantics_v1(',
    edits: [
      ["    ELSE\n"
       + "      -- The accepted T-03B1a local-continuation rule, re-established here:\n"
       + "      -- the attended focus is the CURRENT focus (latest START/ATTEND by\n"
       + "      -- (SP, same-SP sequence)) and this CU asserts no AMBIGUOUS or\n"
       + "      -- UNRESOLVED reference at all.\n"
       + "      SELECT e.emerging_focus_id INTO current_focus\n"
       + "        FROM public.conversation_emerging_focus_attention_events e\n"
       + "       WHERE e.session_id = p_cu.session_id\n"
       + "         AND e.attention_kind IN ('START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS')\n"
       + "       ORDER BY e.session_position DESC, e.same_sp_event_sequence DESC\n"
       + "       LIMIT 1;\n"
       + "      IF current_focus IS DISTINCT FROM focus_id\n"
       + "         OR EXISTS (SELECT 1 FROM unnest(ref_states) AS s(state) WHERE s.state <> 'RESOLVED') THEN\n"
       + "        RAISE EXCEPTION 'UNGROUNDED_FOCUS_CONTINUITY' USING ERRCODE='22023',\n"
       + "          DETAIL='Identity-free continuation is legitimate only for the current focus and only when every reference of the CU is RESOLVED.';\n"
       + "      END IF;\n"
       + "    END IF;\n",
       "    END IF;\n"
       + `    -- ${TAG}): an identity-free continuation of ANY focus of this Session is accepted - the current one or an\n`
       + '    -- earlier one returned to, with or without unresolved mentions in the CU. The rule that refused it (the current\n'
       + '    -- focus only, and only with every reference RESOLVED) is withdrawn; contradictory grounding stays refused above.\n'],
    ],
  },
];

export { substitutedBody, substitutedStatement };

/** Whether 0210 is applied to the database `rows` reaches (its deferral command exists). */
export async function intelRecoveryApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)') IS NOT NULL AS applied");
  return applied;
}
