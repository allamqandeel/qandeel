-- ANDEEL R3 WP4-B (QAN-BL-ECON-02) - the analysis of a long conversation.
--
-- Before every analysis the whole conversation is read. That read asked, for EVERY unit and EVERY quoted reference, whether the person
-- had asked for it to be forgotten, and re-proved EVERY earlier batch at three layers, one by one: 200 exchanges took over 3 seconds and
-- 400 were past the server's limit, so a long conversation stopped being understood. What is read does not change here: the same
-- rows, in the same order, under the same refusals. How it is asked changes:
--   1. Forgetting is answered for a GROUP of messages by ONE rule (`withheld_spans_of_v1`), from the state of this very moment. The
--      single-message function is now that rule asked about one message, so there is no second rule that could drift from it.
--   2. Completeness: every batch, however old, is still checked to be there at every layer with every row it counted, all at once; the
--      newest twenty are re-proved rule by rule as before. Each batch was so proved by the analyses that followed it, and the
--      database refuses to change or delete any of these rows (the *_immutable triggers), so an older proof cannot stop being true.
--   3. The history has one body (`analysed_history_v1`); the four public reads of 0066 / 0069 / 0070 / 0071 give their part of it.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. FORGETTING: ONE RULE, FOR ONE MESSAGE OR FOR MANY
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION cognition_private.withheld_spans_of_v1(p_turn_ids uuid[], p_but uuid)
RETURNS TABLE(turn_id uuid, span_start integer, span_end integer) LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH t AS (SELECT x.id, x.user_id, x.session_id, x.role, x.source_turn_id, x.created_at FROM public.conversation_turns x WHERE x.id = ANY (p_turn_ids)),
  s AS MATERIALIZED (SELECT f.* FROM cognition_private.forget_scopes f WHERE f.user_id IN (SELECT t.user_id FROM t) AND f.state = 'CONFIRMED' AND (p_but IS NULL OR f.id <> p_but))
  SELECT t.id, w.span_start, w.span_end FROM s JOIN cognition_private.withheld_words w ON w.scope_id = s.id JOIN t ON t.id = w.turn_id AND t.user_id = s.user_id
   WHERE p_but IS NULL OR NOT w.unread
  UNION ALL
  SELECT t.id, NULL, NULL FROM t JOIN s ON s.user_id = t.user_id
   WHERE -- the reply that asked, and the one that answered
         (t.role = 'ASSISTANT' AND t.source_turn_id IN (s.request_turn_id, s.confirm_turn_id))
      -- the message that confirmed: a "yes" that may name the matter again
      OR t.id = s.confirm_turn_id
      -- the request itself, and the message a deleted Memory came from: whole, unless their words were named
      OR (s.named_at IS NOT NULL AND (t.id = s.request_turn_id OR t.id = ANY (s.origin_turn_ids))
          AND NOT EXISTS (SELECT 1 FROM cognition_private.withheld_words w WHERE w.scope_id = s.id AND w.turn_id = t.id))
      -- not named yet: everything of that conversation up to the confirmation, and everything elsewhere that is not learned
      OR (p_but IS NULL AND s.named_at IS NULL AND t.created_at <= s.confirmed_at
          AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined x WHERE x.scope_id = s.id AND x.kind = 'TURN' AND x.item_id = t.id AND x.read_at IS NOT NULL) /* ISR-01 (0310) */
          AND (EXISTS (SELECT 1 FROM cognition_private.unified_people p WHERE p.user_id = t.user_id) OR t.session_id = s.session_id OR t.id = ANY (s.origin_turn_ids)
               OR (t.created_at >= (SELECT p.since FROM cognition_private.unified_people p WHERE p.user_id = t.user_id)
                   AND NOT EXISTS (SELECT 1 FROM cognition_private.learned_turns l WHERE l.turn_id = coalesce(t.source_turn_id, t.id)))))
$$;

CREATE OR REPLACE FUNCTION cognition_private.withheld_spans_but_v1(p_turn_id uuid, p_but uuid)
RETURNS TABLE(span_start integer, span_end integer) LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT w.span_start, w.span_end FROM cognition_private.withheld_spans_of_v1(ARRAY[p_turn_id], p_but) w
$$;

-- The units of one conversation whose words are withheld now: `unit_withheld_v1` for all of them at once.
CREATE OR REPLACE FUNCTION cognition_private.withheld_units_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE(unit_id uuid) LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF NOT cognition_private.forgetting_confirmed_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
    SELECT DISTINCT u.id FROM public.conversation_units u
      JOIN cognition_private.withheld_spans_of_v1(ARRAY(SELECT t.id FROM public.conversation_turns t WHERE t.session_id = p_session_id AND t.user_id = p_user_id), NULL) w
        ON w.turn_id = u.source_turn_id AND (w.span_start IS NULL OR (w.span_start < u.source_span_end AND w.span_end > u.source_span_start))
     WHERE u.session_id = p_session_id AND u.user_id = p_user_id;
END $$;

-- Whether a topic's name came from what is withheld: the same rule (0297, 0310), its messages asked about together and not one by one.
CREATE OR REPLACE FUNCTION cognition_private.topic_name_withheld_v1(p_user_id uuid, p_thread_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path = ''
AS $$
  SELECT cognition_private.forgetting_confirmed_v1(p_user_id) AND (
    EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x JOIN public.conversation_units u ON u.id = x.cu_id AND u.user_id = p_user_id
             JOIN cognition_private.withheld_spans_of_v1(ARRAY(SELECT DISTINCT v.source_turn_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) y JOIN public.conversation_units v ON v.id = y.cu_id AND v.user_id = p_user_id
                                                                WHERE y.thread_id = p_thread_id AND y.user_id = p_user_id), '00000000-0000-0000-0000-000000000000') w ON w.turn_id = u.source_turn_id
             WHERE x.thread_id = p_thread_id AND x.user_id = p_user_id AND (w.span_start IS NULL OR (w.span_start < u.source_span_end AND w.span_end > u.source_span_start)))
    OR EXISTS (SELECT 1 FROM cognition_private.forget_examined e JOIN cognition_private.forget_scopes f ON f.id = e.scope_id
                WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND e.kind = 'TOPIC' AND e.item_id = p_thread_id AND e.named)
    OR EXISTS (SELECT 1 FROM cognition_private.forget_scopes f
                WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL
                  AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = f.id AND e.kind = 'TOPIC' AND e.item_id = p_thread_id AND e.read_at IS NOT NULL)
                  AND EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x JOIN public.conversation_units u ON u.id = x.cu_id AND u.user_id = p_user_id
                               JOIN cognition_private.withheld_spans_of_v1(ARRAY(SELECT DISTINCT v.source_turn_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) y JOIN public.conversation_units v ON v.id = y.cu_id AND v.user_id = p_user_id
                                                                                  WHERE y.thread_id = p_thread_id AND y.user_id = p_user_id), NULL) w ON w.turn_id = u.source_turn_id
                              WHERE x.thread_id = p_thread_id AND x.user_id = p_user_id AND (w.span_start IS NULL OR (w.span_start < u.source_span_end AND w.span_end > u.source_span_start)))))
    AND NOT EXISTS (
    SELECT 1 FROM cognition_private.understanding_revisions r
     WHERE r.thread_id = p_thread_id AND r.user_id = p_user_id AND r.revision_kind = 'NAME'
       AND r.committed_at > (SELECT max(f.confirmed_at) FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED'))
    AND NOT EXISTS (
    SELECT 1 FROM public.conversation_thread_aliases a
     WHERE a.thread_id = p_thread_id AND a.user_id = p_user_id
       AND a.created_at > (SELECT max(f.confirmed_at) FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED'))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. COMPLETENESS: THE FIRST BATCH THAT IS NOT COMPLETE AT A LAYER (1 = B2, 2 = FINAL THREAD, 3 = LIVE FOCUS), OR NULL
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION cognition_private.incomplete_batch_v1(p_session_id uuid, p_user_id uuid, p_layer integer)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  offending uuid;
BEGIN
  SELECT b.id INTO offending
    FROM public.conversation_unit_commit_batches b
    LEFT JOIN (SELECT u.commit_batch_id AS id, count(*) AS units, count(s.cu_id) AS semantics, count(e.cu_id) AS attention, count(r.cu_id) AS results
                 FROM public.conversation_units u
                 LEFT JOIN public.conversation_unit_focus_semantics s ON s.cu_id = u.id AND s.focus_commit_batch_id = u.commit_batch_id AND s.session_position = u.session_position
                 LEFT JOIN public.conversation_emerging_focus_attention_events e ON e.cu_id = u.id AND e.session_position = u.session_position
                 LEFT JOIN public.conversation_thread_semantic_unit_results r ON r.cu_id = u.id AND r.commit_batch_id = u.commit_batch_id AND r.session_position = u.session_position
                WHERE u.session_id = p_session_id AND u.user_id = p_user_id GROUP BY u.commit_batch_id) n ON n.id = b.id
    LEFT JOIN public.conversation_focus_commit_batches f ON f.commit_batch_id = b.id
    LEFT JOIN public.conversation_thread_commit_batches t ON t.commit_batch_id = b.id
    LEFT JOIN public.conversation_thread_semantic_commit_batches s ON s.commit_batch_id = b.id
    LEFT JOIN public.conversation_live_focus_commit_batches l ON l.commit_batch_id = b.id
   WHERE b.session_id = p_session_id AND b.user_id = p_user_id
     AND NOT coalesce((f.user_id, f.session_id, f.source_turn_id, f.unit_count) = (b.user_id, b.session_id, b.source_turn_id, b.unit_count)
       AND (t.user_id, t.session_id, t.source_turn_id, t.unit_count) = (b.user_id, b.session_id, b.source_turn_id, b.unit_count)
       AND coalesce(n.units, 0) = b.unit_count AND coalesce(n.semantics, 0) = b.unit_count AND coalesce(n.attention, 0) = b.unit_count
       AND (p_layer < 2 OR ((s.user_id, s.session_id, s.source_turn_id, s.unit_count) = (b.user_id, b.session_id, b.source_turn_id, b.unit_count) AND coalesce(n.results, 0) = b.unit_count))
       AND (p_layer < 3 OR (l.user_id, l.session_id, l.source_turn_id, l.unit_count) = (b.user_id, b.session_id, b.source_turn_id, b.unit_count)), false)
   ORDER BY b.id LIMIT 1;
  IF offending IS NOT NULL THEN RETURN offending; END IF;
  SELECT b.id INTO offending
    FROM (SELECT x.* FROM public.conversation_unit_commit_batches x WHERE x.session_id = p_session_id AND x.user_id = p_user_id ORDER BY x.committed_at DESC, x.id LIMIT 20) b
   WHERE CASE p_layer WHEN 1 THEN public.conversation_thread_batch_state_v1(b.session_id, b.user_id, b.source_turn_id, b.id)
                      WHEN 2 THEN public.conversation_thread_semantic_batch_state_v1(b.session_id, b.user_id, b.source_turn_id, b.id)
                      ELSE public.conversation_full_semantic_batch_state_v1(b.session_id, b.user_id, b.source_turn_id, b.id) END <> 'COMPLETE'
   ORDER BY b.id LIMIT 1;
  RETURN offending;
END $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE HISTORY: ONE BODY
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION cognition_private.analysed_history_v1(p_session_id uuid, p_user_id uuid)
RETURNS TABLE(base_current_sp integer, base_same_sp_event_sequence bigint, prior_cus jsonb, reference_handles jsonb, focus_candidates jsonb,
  current_focus_candidate_id uuid, prior_focus_semantics jsonb, focus_attention_history jsonb, established_thread_bindings jsonb,
  session_focus_thread_bindings jsonb, session_thread_lifecycle_history jsonb)
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  clock_row public.session_semantic_clocks;
  withheld uuid[];
BEGIN
  SELECT * INTO clock_row FROM public.session_semantic_clocks c WHERE c.session_id = p_session_id AND c.user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  base_current_sp := clock_row.current_sp;
  base_same_sp_event_sequence := clock_row.same_sp_event_sequence;
  withheld := ARRAY(SELECT w.unit_id FROM cognition_private.withheld_units_v1(p_user_id, p_session_id) w);

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'cu_id', cu.id, 'source_turn_id', cu.source_turn_id, 'source_role', cu.source_role,
           'committed_text', CASE WHEN w.id IS NOT NULL THEN cognition_private.withheld_mark_v1() ELSE cu.committed_text END,
           'ordinal_within_turn', cu.ordinal_within_turn, 'session_position', cu.session_position, 'functions', to_jsonb(s.functions),
           'sequence_position', s.sequence_position, 'target_cu_id', s.target_cu_id) ORDER BY cu.session_position), '[]'::jsonb)
    INTO prior_cus
    FROM public.conversation_units cu
    LEFT JOIN public.conversation_unit_focus_semantics s ON s.cu_id = cu.id
    LEFT JOIN unnest(withheld) w(id) ON w.id = cu.id
   WHERE cu.session_id = p_session_id AND cu.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('handle_id', h.id, 'grounding', COALESCE(g.grounding, '[]'::jsonb)) ORDER BY h.first_sp, h.first_event_sequence, h.id), '[]'::jsonb)
    INTO reference_handles
    FROM public.conversation_reference_handles h
    LEFT JOIN (SELECT r.resolved_handle_id AS id, jsonb_agg(jsonb_build_object('cu_id', r.cu_id,
                 'exact_surface', CASE WHEN w.id IS NOT NULL THEN cognition_private.withheld_mark_v1() ELSE r.anchor_text END) ORDER BY r.session_position, r.reference_index) AS grounding
                 FROM public.conversation_reference_resolutions r LEFT JOIN unnest(withheld) w(id) ON w.id = r.cu_id
                WHERE r.session_id = p_session_id AND r.state = 'RESOLVED' GROUP BY r.resolved_handle_id) g ON g.id = h.id
   WHERE h.session_id = p_session_id AND h.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('focus_candidate_id', f.id, 'grounding_handle_ids', jsonb_build_array(f.grounding_handle_id),
           'prior_grounding_cu_ids', COALESCE(g.units, '[]'::jsonb)) ORDER BY f.started_sp, f.started_event_sequence, f.id), '[]'::jsonb)
    INTO focus_candidates
    FROM public.conversation_emerging_focuses f
    LEFT JOIN (SELECT e.emerging_focus_id AS id, jsonb_agg(e.cu_id ORDER BY e.session_position, e.same_sp_event_sequence) AS units
                 FROM public.conversation_emerging_focus_attention_events e
                WHERE e.session_id = p_session_id AND e.attention_kind IN ('START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS') GROUP BY e.emerging_focus_id) g ON g.id = f.id
   WHERE f.session_id = p_session_id AND f.user_id = p_user_id;

  SELECT e.emerging_focus_id INTO current_focus_candidate_id
    FROM public.conversation_emerging_focus_attention_events e
   WHERE e.session_id = p_session_id AND e.user_id = p_user_id AND e.attention_kind IN ('START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS')
   ORDER BY e.session_position DESC, e.same_sp_event_sequence DESC LIMIT 1;

  -- One COMPLETE canonical B1 semantic bundle per prior committed CU, in SP order. `creates_handle` and `creates_focus` are DERIVED from
  -- the durable first-grounding / started-CU columns, never stored twice.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'unit_id', cu.id, 'functions', to_jsonb(s.functions), 'sequence_position', s.sequence_position, 'target_cu_id', s.target_cu_id,
           'references', COALESCE(r.items, '[]'::jsonb), 'claim_attributions', COALESCE(a.items, '[]'::jsonb),
           'attention', jsonb_build_object('kind', e.attention_kind, 'reason', e.attention_reason, 'emerging_focus_id', e.emerging_focus_id,
             'creates_focus', (e.emerging_focus_id IS NOT NULL AND f.id IS NOT NULL), 'grounding_reference_index', e.grounding_reference_index))
           ORDER BY cu.session_position), '[]'::jsonb)
    INTO prior_focus_semantics
    FROM public.conversation_units cu
    JOIN public.conversation_unit_focus_semantics s ON s.cu_id = cu.id
    JOIN public.conversation_emerging_focus_attention_events e ON e.cu_id = cu.id
    LEFT JOIN public.conversation_emerging_focuses f ON f.id = e.emerging_focus_id AND f.started_cu_id = e.cu_id
    LEFT JOIN (SELECT r.cu_id, jsonb_agg(jsonb_build_object(
                 'reference_index', r.reference_index,
                 'anchor_text', CASE WHEN w.id IS NOT NULL THEN pg_catalog.repeat('-', r.span_end - r.span_start) ELSE r.anchor_text END,
                 'anchor_occurrence', r.anchor_occurrence, 'span_start', r.span_start, 'span_end', r.span_end, 'state', r.state, 'resolved_handle_id', r.resolved_handle_id,
                 'creates_handle', (r.resolved_handle_id IS NOT NULL AND h.id IS NOT NULL), 'candidate_handle_ids', COALESCE(k.ids, '[]'::jsonb)) ORDER BY r.reference_index) AS items
                 FROM public.conversation_reference_resolutions r
                 LEFT JOIN unnest(withheld) w(id) ON w.id = r.cu_id
                 LEFT JOIN public.conversation_reference_handles h ON h.id = r.resolved_handle_id AND h.first_cu_id = r.cu_id
                 LEFT JOIN LATERAL (SELECT jsonb_agg(to_jsonb(c.handle_id) ORDER BY c.handle_id::text COLLATE "C") AS ids
                   FROM public.conversation_reference_resolution_candidates c WHERE c.cu_id = r.cu_id AND c.reference_index = r.reference_index) k ON true
                WHERE r.session_id = p_session_id GROUP BY r.cu_id) r ON r.cu_id = cu.id
    LEFT JOIN (SELECT a.cu_id, jsonb_agg(jsonb_build_object(
                 'attribution_index', a.attribution_index,
                 'anchor_text', CASE WHEN w.id IS NOT NULL THEN pg_catalog.repeat('-', a.span_end - a.span_start) ELSE a.anchor_text END,
                 'anchor_occurrence', a.anchor_occurrence, 'span_start', a.span_start, 'span_end', a.span_end, 'claimant_kind', a.claimant_kind,
                 'claimant_handle_id', a.claimant_handle_id, 'claim_frame', a.claim_frame) ORDER BY a.attribution_index) AS items
                 FROM public.conversation_claim_attributions a JOIN public.conversation_units u ON u.id = a.cu_id
                 LEFT JOIN unnest(withheld) w(id) ON w.id = a.cu_id
                WHERE u.session_id = p_session_id GROUP BY a.cu_id) a ON a.cu_id = cu.id
   WHERE cu.session_id = p_session_id AND cu.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('cu_id', e.cu_id, 'attention_kind', e.attention_kind, 'attention_reason', e.attention_reason,
           'emerging_focus_id', e.emerging_focus_id) ORDER BY e.session_position), '[]'::jsonb)
    INTO focus_attention_history
    FROM public.conversation_emerging_focus_attention_events e WHERE e.session_id = p_session_id AND e.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('thread_id', t.id, 'emerging_focus_id', t.grounding_emerging_focus_id,
           'established_cu_id', t.established_cu_id, 'established_sp', t.established_sp) ORDER BY t.established_sp), '[]'::jsonb)
    INTO established_thread_bindings
    FROM public.conversation_threads t
   WHERE t.user_id = p_user_id AND t.established_session_id = p_session_id AND t.established_sp <= base_current_sp;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('binding_id', b.binding_id, 'thread_id', b.thread_id, 'emerging_focus_id', b.emerging_focus_id,
           'bound_cu_id', b.bound_cu_id, 'bound_sp', b.bound_sp, 'binding_kind', b.binding_kind)
           || CASE WHEN m.id IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('current_thread_id', m.id) END
           ORDER BY b.bound_sp, b.thread_id::text COLLATE "C"), '[]'::jsonb)
    INTO session_focus_thread_bindings
    FROM public.conversation_thread_focus_bindings b
    CROSS JOIN LATERAL (SELECT cognition_private.moved_topic_v1(p_user_id, p_session_id, b.thread_id) AS id) m
   WHERE b.session_id = p_session_id AND b.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('event_id', e.event_id, 'thread_id', e.thread_id, 'cu_id', e.cu_id, 'session_position', e.session_position,
           'transition_ordinal', e.transition_ordinal, 'from_state', e.from_state, 'to_state', e.to_state, 'reason_code', e.reason_code)
           ORDER BY e.session_position, e.transition_ordinal), '[]'::jsonb)
    INTO session_thread_lifecycle_history
    FROM public.conversation_thread_lifecycle_events e WHERE e.session_id = p_session_id AND e.user_id = p_user_id;
  RETURN NEXT;
END $$;

REVOKE ALL ON FUNCTION cognition_private.withheld_spans_of_v1(uuid[], uuid), cognition_private.withheld_units_v1(uuid, uuid),
  cognition_private.incomplete_batch_v1(uuid, uuid, integer), cognition_private.analysed_history_v1(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- What the history must be before it is used: the refusals of 0069 (layer 1), 0070 (2) and 0071 (3), each under its own name, lowest
-- layer first. A batch complete at a layer is complete at the ones below it, so the rules are proved once, at the layer asked for.
CREATE OR REPLACE FUNCTION cognition_private.require_analysed_history_v1(p_session_id uuid, p_user_id uuid, p_base_current_sp integer, p_layer integer)
RETURNS void LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  offending uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM public.conversation_units cu
              LEFT JOIN public.conversation_unit_focus_semantics s ON s.cu_id = cu.id AND s.session_id = cu.session_id AND s.user_id = cu.user_id AND s.session_position = cu.session_position
              LEFT JOIN public.conversation_emerging_focus_attention_events e ON e.cu_id = cu.id AND e.session_id = cu.session_id AND e.user_id = cu.user_id AND e.session_position = cu.session_position
              WHERE cu.session_id = p_session_id AND cu.user_id = p_user_id AND (s.cu_id IS NULL OR e.cu_id IS NULL)) THEN
    RAISE EXCEPTION 'INCOMPLETE_PRIOR_THREAD_HISTORY' USING ERRCODE='55000',
      DETAIL='A committed prior CU without its canonical B1 semantic bundle or attention item is incomplete technical history; it is never cleaned, skipped or evaluated as unknown.';
  END IF;
  offending := cognition_private.incomplete_batch_v1(p_session_id, p_user_id, p_layer);
  IF offending IS NOT NULL THEN
    IF cognition_private.incomplete_batch_v1(p_session_id, p_user_id, 1) IS NOT NULL THEN
      RAISE EXCEPTION 'INCOMPLETE_PRIOR_THREAD_HISTORY' USING ERRCODE='55000',
        DETAIL=format('PRIOR_BATCH_NOT_B2_COMPLETE: %s', cognition_private.incomplete_batch_v1(p_session_id, p_user_id, 1));
    ELSIF cognition_private.incomplete_batch_v1(p_session_id, p_user_id, 2) IS NOT NULL THEN
      RAISE EXCEPTION 'INCOMPLETE_PRIOR_THREAD_HISTORY' USING ERRCODE='55000',
        DETAIL=format('PRIOR_BATCH_NOT_B3_COMPLETE: %s', cognition_private.incomplete_batch_v1(p_session_id, p_user_id, 2));
    END IF;
    RAISE EXCEPTION 'INCOMPLETE_PRIOR_SEMANTIC_HISTORY' USING ERRCODE='55000', DETAIL=format('PRIOR_BATCH_NOT_FULL_CHAIN_COMPLETE: %s', offending);
  END IF;
  -- Nothing may lie at a Session Position later than the base token: it is refused, never truncated.
  IF EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.user_id = p_user_id AND t.established_session_id = p_session_id
               AND (p_base_current_sp IS NULL OR t.established_sp > p_base_current_sp)) THEN
    RAISE EXCEPTION 'INVALID_THREAD_RUNTIME_CONTEXT' USING ERRCODE='55000',
      DETAIL='A canonical Thread cannot be established at a Session Position later than the base semantic-clock token.';
  END IF;
  IF p_layer >= 2 THEN
    SELECT t.id INTO offending FROM public.conversation_threads t
     WHERE t.user_id = p_user_id AND NOT EXISTS (SELECT 1 FROM public.conversation_thread_identity_evidence ie WHERE ie.thread_id = t.id) ORDER BY t.id LIMIT 1;
    IF offending IS NOT NULL THEN
      RAISE EXCEPTION 'INCOMPLETE_PRIOR_THREAD_HISTORY' USING ERRCODE='55000', DETAIL=format('THREAD_WITHOUT_IDENTITY_DOSSIER: %s', offending);
    END IF;
    IF EXISTS (SELECT 1 FROM public.conversation_thread_focus_bindings b WHERE b.session_id = p_session_id AND (p_base_current_sp IS NULL OR b.bound_sp > p_base_current_sp))
       OR EXISTS (SELECT 1 FROM public.conversation_thread_lifecycle_events e WHERE e.session_id = p_session_id AND (p_base_current_sp IS NULL OR e.session_position > p_base_current_sp)) THEN
      RAISE EXCEPTION 'INVALID_THREAD_RUNTIME_CONTEXT' USING ERRCODE='55000',
        DETAIL='A focus binding or lifecycle transition cannot lie at a Session Position later than the base semantic-clock token.';
    END IF;
  END IF;
  IF p_layer >= 3 AND EXISTS (SELECT 1 FROM public.conversation_live_focus_transitions t
                               WHERE t.session_id = p_session_id AND (p_base_current_sp IS NULL OR t.session_position > p_base_current_sp)) THEN
    RAISE EXCEPTION 'INVALID_SEMANTIC_RUNTIME_CONTEXT' USING ERRCODE='55000',
      DETAIL='An LF transition cannot lie at a Session Position later than the base semantic-clock token.';
  END IF;
END $$;
REVOKE ALL ON FUNCTION cognition_private.require_analysed_history_v1(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_conversation_focus_runtime_context_v1(p_session_id uuid, p_user_id uuid)
RETURNS TABLE(base_current_sp integer, base_same_sp_event_sequence bigint, prior_cus jsonb, reference_handles jsonb, focus_candidates jsonb, current_focus_candidate_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL THEN RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023'; END IF;
  RETURN QUERY SELECT h.base_current_sp, h.base_same_sp_event_sequence, h.prior_cus, h.reference_handles, h.focus_candidates, h.current_focus_candidate_id
    FROM cognition_private.analysed_history_v1(p_session_id, p_user_id) h;
END $$;

CREATE OR REPLACE FUNCTION public.get_conversation_focus_thread_runtime_context_v1(p_session_id uuid, p_user_id uuid)
RETURNS TABLE(base_current_sp integer, base_same_sp_event_sequence bigint, prior_cus jsonb, reference_handles jsonb, focus_candidates jsonb, current_focus_candidate_id uuid,
  prior_focus_semantics jsonb, focus_attention_history jsonb, established_thread_bindings jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  h record;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL THEN RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023'; END IF;
  SELECT * INTO h FROM cognition_private.analysed_history_v1(p_session_id, p_user_id);
  PERFORM cognition_private.require_analysed_history_v1(p_session_id, p_user_id, h.base_current_sp, 1);
  RETURN QUERY SELECT h.base_current_sp, h.base_same_sp_event_sequence, h.prior_cus, h.reference_handles, h.focus_candidates, h.current_focus_candidate_id,
    h.prior_focus_semantics, h.focus_attention_history, h.established_thread_bindings;
END $$;

CREATE OR REPLACE FUNCTION public.get_conversation_thread_lifecycle_runtime_context_v1(p_session_id uuid, p_user_id uuid)
RETURNS TABLE(base_current_sp integer, base_same_sp_event_sequence bigint, world_thread_identity_version bigint, prior_cus jsonb, reference_handles jsonb, focus_candidates jsonb,
  current_focus_candidate_id uuid, prior_focus_semantics jsonb, focus_attention_history jsonb, established_thread_bindings jsonb, session_focus_thread_bindings jsonb,
  session_thread_lifecycle_history jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  h record;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL THEN RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023'; END IF;
  SELECT * INTO h FROM cognition_private.analysed_history_v1(p_session_id, p_user_id);
  PERFORM cognition_private.require_analysed_history_v1(p_session_id, p_user_id, h.base_current_sp, 2);
  RETURN QUERY SELECT h.base_current_sp, h.base_same_sp_event_sequence,
    COALESCE((SELECT w.current_version FROM public.conversation_world_thread_identity_clocks w WHERE w.user_id = p_user_id), 0)::bigint,
    h.prior_cus, h.reference_handles, h.focus_candidates, h.current_focus_candidate_id, h.prior_focus_semantics, h.focus_attention_history, h.established_thread_bindings,
    h.session_focus_thread_bindings, h.session_thread_lifecycle_history;
END $$;

CREATE OR REPLACE FUNCTION public.get_conversation_full_semantic_runtime_context_v1(p_session_id uuid, p_user_id uuid)
RETURNS TABLE(base_current_sp integer, base_same_sp_event_sequence bigint, world_thread_identity_version bigint, prior_cus jsonb, reference_handles jsonb, focus_candidates jsonb,
  current_focus_candidate_id uuid, prior_focus_semantics jsonb, focus_attention_history jsonb, established_thread_bindings jsonb, session_focus_thread_bindings jsonb,
  session_thread_lifecycle_history jsonb, current_live_focus_kind text, current_live_focus_ref uuid, current_live_focus_sp integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  h record;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL THEN RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023'; END IF;
  SELECT * INTO h FROM cognition_private.analysed_history_v1(p_session_id, p_user_id);
  PERFORM cognition_private.require_analysed_history_v1(p_session_id, p_user_id, h.base_current_sp, 3);
  RETURN QUERY SELECT h.base_current_sp, h.base_same_sp_event_sequence,
    COALESCE((SELECT w.current_version FROM public.conversation_world_thread_identity_clocks w WHERE w.user_id = p_user_id), 0)::bigint,
    h.prior_cus, h.reference_handles, h.focus_candidates, h.current_focus_candidate_id, h.prior_focus_semantics, h.focus_attention_history, h.established_thread_bindings,
    h.session_focus_thread_bindings, h.session_thread_lifecycle_history, f.live_focus_kind, f.live_focus_ref, f.live_focus_sp
    FROM public.conversation_session_current_live_focus_v1(p_session_id, p_user_id) f;
END $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE TOPICS ONE READING IS SHOWN
-- ---------------------------------------------------------------------------------------------------------------------
-- A reading read the name and gist of EVERY topic of the person (up to 500, about 10 ms each) to show some forty of them: with years of
-- topics it would have passed the server's limit, and a read that fails shows none. Which topics are wanted is now said first: the ones
-- named (the conversation's own, and what the search found) and the `p_latest` latest alive. Only those are read in full, under the same
-- rules as before. What was LIMIT 500 over every topic is the same function asked for the 500 latest.
CREATE OR REPLACE FUNCTION public.server_read_interpretation_topics_v2(p_user_id uuid, p_session_id uuid, p_thread_ids uuid[], p_latest integer)
RETURNS TABLE(thread_id uuid, name_text text, gist text, last_alive_at timestamp with time zone, in_session boolean, head_revision_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL OR cardinality(p_thread_ids) > 500 OR p_latest IS NULL OR p_latest < 0 OR p_latest > 500 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'INTERPRETATION') m;
  -- LEGACY (the default) and HELD: the interpretation does not run; nothing is supplied to it (0239's posture).
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
    WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b),
    lived AS (
      SELECT x.id, max(x.at) FILTER (WHERE NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = x.sid)) AS at, bool_or(x.here) AS here FROM (
        SELECT r.thread_id AS id, r.created_at AS at, r.session_id AS sid, false AS here FROM public.conversation_thread_semantic_unit_results r
         WHERE r.user_id = p_user_id AND r.thread_id IS NOT NULL
        UNION ALL
        SELECT fb.thread_id, fb.created_at, fb.session_id, fb.session_id = p_session_id FROM public.conversation_thread_focus_bindings fb WHERE fb.user_id = p_user_id) x GROUP BY x.id),
    standing AS (
      SELECT t.id, l.at, coalesce(l.here, false) AS here, row_number() OVER (ORDER BY l.at DESC NULLS LAST, t.id) AS place
        FROM public.conversation_threads t LEFT JOIN lived l ON l.id = t.id
        CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t.id, NULL, NULL) s
       WHERE t.user_id = p_user_id AND s.status = 'ACTIVE'
         AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)
         AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = t.established_session_id)),
    wanted AS MATERIALIZED (SELECT w.* FROM standing w WHERE w.place <= p_latest OR w.id = ANY (p_thread_ids))
    SELECT w.id,
           -- 0255 B-4: an ANDEEL name excluded as an unstated sensitive inference is never supplied (the person's own alias is theirs).
           CASE WHEN (n.name_source <> 'USER_ALIAS' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', w.id)) OR cognition_private.topic_name_withheld_v1(p_user_id, w.id)
                THEN NULL ELSE n.name_text END,
           -- its one gist is named first and only then asked about: never every statement of the person for every topic
           CASE WHEN g.item_id IS NOT NULL AND cognition_private.evidence_statement_readable_v1(p_user_id, g.item_id)
                THEN (SELECT es.statement FROM cognition_private.evidence_statements es WHERE es.item_id = g.item_id AND es.user_id = p_user_id) END,
           w.at, w.here, cognition_private.revision_head_v1(w.id)
      FROM wanted w CROSS JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, w.id, NULL, NULL) n
      LEFT JOIN LATERAL (SELECT r.evidence_item_id AS item_id FROM cognition_private.understanding_revisions r
                          WHERE r.id = cognition_private.understanding_latest_at_v1(p_user_id, w.id, 'GIST', NULL, NULL) OFFSET 0) g ON true
     ORDER BY w.place;
END $$;

CREATE OR REPLACE FUNCTION public.server_read_interpretation_topics_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE(thread_id uuid, name_text text, gist text, last_alive_at timestamp with time zone, in_session boolean, head_revision_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT * FROM public.server_read_interpretation_topics_v2(p_user_id, p_session_id, '{}'::uuid[], 500)
$$;
REVOKE ALL ON FUNCTION public.server_read_interpretation_topics_v2(uuid, uuid, uuid[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_read_interpretation_topics_v2(uuid, uuid, uuid[], integer) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. WORDS OF THIS CONVERSATION OLDER THAN THE PAGE A REPLY READS
-- ---------------------------------------------------------------------------------------------------------------------
-- A written reply looks back in the words of its conversation, but it only ever read the newest 200 exchanges: what was said before them
-- and never became knowledge could not be found at all. The same search, by the same words, over the exchanges before that page: read in
-- the person's own name, with what they had forgotten withheld as in every history a model is given. It answers a few candidates; the
-- server ranks them and applies the recorded provenance of forgetting, as it does for the page. Nothing is stored and nothing is indexed.
CREATE FUNCTION public.conversation_exchanges_sharing_v1(p_session_id uuid, p_page integer, p_terms text[])
RETURNS TABLE(user_content text, reply_content text, matched integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH page AS (
    SELECT t.created_at, t.id FROM public.conversation_turns t
     WHERE t.session_id = p_session_id AND t.role = 'USER' AND t.status = 'COMPLETED'
       AND p_page BETWEEN 1 AND 1000 AND cardinality(p_terms) BETWEEN 1 AND 64
     ORDER BY t.created_at DESC, t.id DESC OFFSET p_page LIMIT 1),
  terms AS (SELECT DISTINCT translate(lower(x), 'أإآٱىة', 'اااايه') AS term FROM unnest(p_terms) x WHERE length(x) BETWEEN 2 AND 48),
  older AS MATERIALIZED (
    SELECT u.id, a.id AS reply_id, u.created_at, u.content, a.content AS reply,
           translate(lower(u.content || E'\n' || a.content), 'أإآٱىةًٌٍَُِّْـ', 'اااايه') AS words
      FROM page p
      JOIN public.conversation_turns u ON u.session_id = p_session_id AND u.role = 'USER' AND u.status = 'COMPLETED' AND (u.created_at, u.id) <= (p.created_at, p.id)
      JOIN public.conversation_turns a ON a.source_turn_id = u.id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED'),
  held AS MATERIALIZED (SELECT o.id, t.term FROM older o JOIN terms t ON strpos(o.words, t.term) > 0),
  -- A word weighs more the fewer exchanges hold it, so the one a message is about is not lost among its ordinary words.
  weight AS (SELECT h.term, ln(1 + (SELECT count(*) FROM older)::numeric / count(*)) AS w FROM held h GROUP BY h.term),
  best AS (SELECT h.id, sum(w.w) AS score, count(*)::integer AS matched FROM held h JOIN weight w USING (term) GROUP BY h.id)
  SELECT public.shown_words_v1(o.id, o.content), public.shown_words_v1(o.reply_id, o.reply), b.matched
    FROM (SELECT x.* FROM best x JOIN older y ON y.id = x.id ORDER BY x.score DESC, y.created_at DESC LIMIT 24) b JOIN older o ON o.id = b.id
   ORDER BY o.created_at, o.id
$$;
REVOKE ALL ON FUNCTION public.conversation_exchanges_sharing_v1(uuid, integer, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conversation_exchanges_sharing_v1(uuid, integer, text[]) TO authenticated;
