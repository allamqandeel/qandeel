// INTEL-RECOVERY-01 (migration 0210): the exact edits 0210 makes to the functions it forward-replaces.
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

// C1 (the Product Owner's completion round, 2026-12-02): the name of a topic gains ONE source between the person's
// alias and their grounding wording - the name QANDEEL's establishing judgement gave it (0210 §4). The person's rename
// always wins; a Thread QANDEEL did not name keeps the grounding wording; nothing else of these readers changes.
SUBSTITUTIONS.push(
  {
    key: 'name-current-personal-world',
    origin: '0199_cosmos_e2_current_personal_world_v1.sql',
    header: 'FUNCTION public.get_user_current_personal_world_v1(',
    edits: [
      ["                       WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')\n",
       "                       WHEN qn.name_text IS NOT NULL THEN jsonb_build_object('text', qn.name_text, 'source', 'QANDEEL_NAME')\n                       WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')\n"],
      ["            ) al ON true\n",
       "            ) al ON true\n            -- " + TAG + "): QANDEEL's name for the topic (its establishing judgement), after the person's own alias.\n            LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = caller\n"],
    ],
  },
  {
    key: 'name-historical-projection',
    origin: '0200_cosmos_e2_reading_reliance_gate_v1.sql',
    header: 'FUNCTION public.get_session_historical_projection_v2(',
    edits: [
      ["                         WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')\n",
       "                         WHEN qn.name_text IS NOT NULL THEN jsonb_build_object('text', qn.name_text, 'source', 'QANDEEL_NAME')\n                         WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')\n"],
      ["            ) al ON true\n",
       "            ) al ON true\n            -- " + TAG + "): QANDEEL's name for the topic (its establishing judgement), after the person's own alias.\n            LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = caller\n"],
    ],
  },
  {
    // The evaluator's Threads are matched by meaning, so the name it sees is the one COSMOS shows.
    key: 'name-call-attention-threads',
    origin: '0204_intel_live_01_call_attention_v1.sql',
    header: 'FUNCTION public.server_read_call_attention_threads_v1(',
    edits: [
      ['  SELECT t.id, coalesce(al.alias, gw.wording)\n', '  SELECT t.id, coalesce(al.alias, qn.name_text, gw.wording)\n'],
      ['       WHERE a.thread_id = t.id AND a.user_id = p_user_id ORDER BY a.id DESC LIMIT 1) al ON true\n',
       '       WHERE a.thread_id = t.id AND a.user_id = p_user_id ORDER BY a.id DESC LIMIT 1) al ON true\n'
       + `    -- ${TAG}): QANDEEL's name for the topic, after the person's own alias.\n`
       + '    LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = p_user_id\n'],
      ['   WHERE coalesce(al.alias, gw.wording) IS NOT NULL\n', '   WHERE coalesce(al.alias, qn.name_text, gw.wording) IS NOT NULL\n'],
    ],
  },
  {
    // Replay: QANDEEL's name is known from the position its Thread was established at - the judgement that named it -
    // exactly as the grounding wording is; a known alias still wins, and before the Thread exists there is no name.
    key: 'name-replay-resolver',
    origin: '0208_s8b_07_replay_dist_01_v1.sql',
    header: 'FUNCTION replay_private.resolve_thread_name_at_v1(',
    edits: [
      ['  v_wording text;\n', '  v_wording text;\n  v_name text;\n'],
      ["  -- 2. The grounding wording (0198's own derivation, unchanged), once the Thread is established at p.\n",
       `  -- ${TAG}): 1b. QANDEEL's name (its establishing judgement), once the Thread is established at p.\n`
       + '  IF v_thread.established_session_id IS DISTINCT FROM p_session_id OR v_thread.established_sp <= p_sp THEN\n'
       + '    SELECT n.name_text INTO v_name FROM public.conversation_thread_semantic_names n\n'
       + '     WHERE n.thread_id = p_thread_id AND n.user_id = p_user_id;\n'
       + '    IF v_name IS NOT NULL THEN\n'
       + "      RETURN QUERY SELECT v_name, 'QANDEEL_NAME'::text, 'ESTABLISHMENT_JUDGEMENT'::text;\n"
       + '      RETURN;\n'
       + '    END IF;\n'
       + '  END IF;\n'
       + "  -- 2. The grounding wording (0198's own derivation, unchanged), once the Thread is established at p.\n"],
    ],
  },
);

export { substitutedBody, substitutedStatement };

/** Whether 0210 is applied to the database `rows` reaches (its deferral command exists). */
export async function intelRecoveryApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)') IS NOT NULL AS applied");
  return applied;
}
