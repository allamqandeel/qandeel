-- INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 2 - SEMANTIC COMPLETION (the Product Owner's "Stage 2 Semantic Completion",
-- 2026-12-18: P-4 continuity across conversations, P-5 topics recovered through consolidation).
--
-- ONE new server-channel READ. No table, no column, no trigger, no writer, no edit of an existing function.
--
--   public.server_read_interpretation_earlier_v1(p_user_id, p_session_id, p_memory_ids)
--
-- What an interpretation is shown of the person's EARLIER conversations, beside their topics:
--
--   OPEN_MATTER  a matter of the person's life that consolidation recognised in an open strand that is not a topic. It is
--                an ordinary evidence item (0238: responsibility CONSOLIDATION, class KNOWLEDGE, kind OPEN_MATTER, subject =
--                the strand's focus, references = the units it rests on) with an ordinary statement (0270), written by the
--                two existing writers: every fence, bar, pause and erasure they carry applies unchanged. It is answered
--                while it is still OPEN: its strand is bound to no topic and none of its units is attributed to a topic.
--                It establishes nothing. A topic is born only where it always was: the existing establishment authority,
--                at a unit the person says (FIX-01). ALL open matters are answered - no age cutoff and no count.
--   MEMORY       the content of the Memories the unified retrieval (0243) FOUND for the item's own words. Retrieval finds
--                candidates and decides relevance; this read only resolves the ids it is given, for this person, ACTIVE,
--                not barred. Nothing is found here.
--
-- Gates (the 0274 reader's, in the same order): the person's INTERPRETATION is ACTIVE; knowledge is usable for the person;
-- analysis is permitted now. Otherwise nothing is answered.

CREATE FUNCTION public.server_read_interpretation_earlier_v1(p_user_id uuid, p_session_id uuid, p_memory_ids uuid[])
RETURNS TABLE (kind text, item_id uuid, focus_id uuid, session_id uuid, in_session boolean, content text, item_at timestamptz, unit_ids uuid[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_memory_ids IS NULL OR cardinality(p_memory_ids) > 64 OR array_position(p_memory_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'INTERPRETATION') m;
  IF v_mode IS DISTINCT FROM 'ACTIVE' THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id
              AND NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(h))) THEN RETURN; END IF;
  RETURN QUERY
    SELECT o.kind, o.item_id, o.focus_id, o.session_id, o.in_session, o.content, o.item_at, o.unit_ids FROM (
      -- one open matter per strand: the latest statement of it
      SELECT DISTINCT ON (COALESCE(f.focus_id, i.id)) 'OPEN_MATTER'::text AS kind, i.id AS item_id, f.focus_id, i.session_id,
             (p_session_id IS NOT NULL AND i.session_id = p_session_id) AS in_session, s.statement AS content, i.recorded_at AS item_at,
             ARRAY(SELECT r.cu_id FROM cognition_private.evidence_references r WHERE r.item_id = i.id ORDER BY r.reference_ordinal) AS unit_ids
        FROM cognition_private.evidence_items i
        JOIN cognition_private.evidence_statements s ON s.item_id = i.id
        -- the strand it was recognised in: the focus its units attend
        LEFT JOIN LATERAL (SELECT a.emerging_focus_id AS focus_id
                             FROM cognition_private.evidence_references r
                             JOIN public.conversation_emerging_focus_attention_events a ON a.cu_id = r.cu_id AND a.user_id = p_user_id
                            WHERE r.item_id = i.id AND a.emerging_focus_id IS NOT NULL
                            ORDER BY r.reference_ordinal LIMIT 1) f ON true
       WHERE i.user_id = p_user_id AND i.responsibility = 'CONSOLIDATION' AND i.item_class = 'KNOWLEDGE' AND i.item_kind = 'OPEN_MATTER'
         AND cognition_private.evidence_statement_readable_v1(p_user_id, i.id)
         -- still open: no strand its units attend became a topic ...
         AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references r
                           JOIN public.conversation_emerging_focus_attention_events a ON a.cu_id = r.cu_id AND a.user_id = p_user_id
                           JOIN public.conversation_thread_focus_bindings b ON b.emerging_focus_id = a.emerging_focus_id AND b.user_id = p_user_id
                          WHERE r.item_id = i.id)
         -- ... and nothing it rests on has been placed in a topic since
         AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references r
                           JOIN cognition_private.projected_unit_results_v1(NULL, NULL) x ON x.cu_id = r.cu_id AND x.user_id = p_user_id
                          WHERE r.item_id = i.id AND x.thread_id IS NOT NULL)
       ORDER BY COALESCE(f.focus_id, i.id), i.recorded_at DESC, i.id) o
    UNION ALL
    SELECT 'MEMORY'::text, m.id, NULL::uuid, NULL::uuid, false, m.content, m.created_at, '{}'::uuid[]
      FROM public.memories m
     WHERE m.id = ANY (p_memory_ids) AND m.user_id = p_user_id AND m.status = 'ACTIVE' AND m.content IS NOT NULL AND btrim(m.content) <> ''
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'MEMORY', m.id)
    ORDER BY 7 DESC, 2;
  -- (the UNION's order: newest first, then by id)
END$$;

ALTER FUNCTION public.server_read_interpretation_earlier_v1(uuid, uuid, uuid[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_read_interpretation_earlier_v1(uuid, uuid, uuid[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_read_interpretation_earlier_v1(uuid, uuid, uuid[]) TO service_role;

DO $guard$
BEGIN
  IF has_function_privilege('anon', 'public.server_read_interpretation_earlier_v1(uuid, uuid, uuid[])', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.server_read_interpretation_earlier_v1(uuid, uuid, uuid[])', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.server_read_interpretation_earlier_v1(uuid, uuid, uuid[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0277: privileges are not the governed ones';
  END IF;
END
$guard$;
