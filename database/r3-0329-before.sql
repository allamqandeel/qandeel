-- The seven definitions 0329 replaced, exactly as PostgreSQL held them before it (pg_get_functiondef at 0328). Read by r3-0329-anchor.mjs; never applied by itself.
--#### cognition_private.withheld_spans_but_v1(uuid,uuid)
CREATE OR REPLACE FUNCTION cognition_private.withheld_spans_but_v1(p_turn_id uuid, p_but uuid)
 RETURNS TABLE(span_start integer, span_end integer)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  WITH t AS (SELECT x.id, x.user_id, x.session_id, x.role, x.source_turn_id, x.created_at FROM public.conversation_turns x WHERE x.id = p_turn_id),
  s AS MATERIALIZED (SELECT f.* FROM cognition_private.forget_scopes f JOIN t ON t.user_id = f.user_id WHERE f.state = 'CONFIRMED' AND (p_but IS NULL OR f.id <> p_but))
  SELECT w.span_start, w.span_end FROM s JOIN cognition_private.withheld_words w ON w.scope_id = s.id WHERE w.turn_id = p_turn_id AND (p_but IS NULL OR NOT w.unread)
  UNION ALL
  SELECT NULL, NULL FROM t, s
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
$function$;
--#### public.get_conversation_focus_runtime_context_v1(uuid,uuid)
CREATE OR REPLACE FUNCTION public.get_conversation_focus_runtime_context_v1(p_session_id uuid, p_user_id uuid)
 RETURNS TABLE(base_current_sp integer, base_same_sp_event_sequence bigint, prior_cus jsonb, reference_handles jsonb, focus_candidates jsonb, current_focus_candidate_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  clock_row public.session_semantic_clocks;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023';
  END IF;
  SELECT * INTO clock_row FROM public.session_semantic_clocks c
    WHERE c.session_id = p_session_id AND c.user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;

  base_current_sp := clock_row.current_sp;
  base_same_sp_event_sequence := clock_row.same_sp_event_sequence;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'cu_id', cu.id,
           'source_turn_id', cu.source_turn_id,
           'source_role', cu.source_role,
           'committed_text', cognition_private.shown_unit_v1(p_user_id, cu.id, cu.committed_text),
           'ordinal_within_turn', cu.ordinal_within_turn,
           'session_position', cu.session_position,
           'functions', to_jsonb(s.functions),
           'sequence_position', s.sequence_position,
           'target_cu_id', s.target_cu_id) ORDER BY cu.session_position), '[]'::jsonb)
    INTO prior_cus
    FROM public.conversation_units cu
    LEFT JOIN public.conversation_unit_focus_semantics s ON s.cu_id = cu.id
   WHERE cu.session_id = p_session_id AND cu.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'handle_id', h.id,
           'grounding', (
             SELECT COALESCE(jsonb_agg(jsonb_build_object('cu_id', r.cu_id, 'exact_surface', cognition_private.shown_unit_v1(p_user_id, r.cu_id, r.anchor_text))
                                       ORDER BY r.session_position, r.reference_index), '[]'::jsonb)
               FROM public.conversation_reference_resolutions r
              WHERE r.resolved_handle_id = h.id AND r.state = 'RESOLVED'))
           ORDER BY h.first_sp, h.first_event_sequence, h.id), '[]'::jsonb)
    INTO reference_handles
    FROM public.conversation_reference_handles h
   WHERE h.session_id = p_session_id AND h.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'focus_candidate_id', f.id,
           'grounding_handle_ids', jsonb_build_array(f.grounding_handle_id),
           'prior_grounding_cu_ids', (
             SELECT COALESCE(jsonb_agg(e.cu_id ORDER BY e.session_position, e.same_sp_event_sequence), '[]'::jsonb)
               FROM public.conversation_emerging_focus_attention_events e
              WHERE e.emerging_focus_id = f.id
                AND e.attention_kind IN ('START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS')))
           ORDER BY f.started_sp, f.started_event_sequence, f.id), '[]'::jsonb)
    INTO focus_candidates
    FROM public.conversation_emerging_focuses f
   WHERE f.session_id = p_session_id AND f.user_id = p_user_id;

  SELECT e.emerging_focus_id INTO current_focus_candidate_id
    FROM public.conversation_emerging_focus_attention_events e
   WHERE e.session_id = p_session_id AND e.user_id = p_user_id
     AND e.attention_kind IN ('START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS')
   ORDER BY e.session_position DESC, e.same_sp_event_sequence DESC
   LIMIT 1;

  RETURN NEXT;
END;$function$;
--#### public.get_conversation_focus_thread_runtime_context_v1(uuid,uuid)
CREATE OR REPLACE FUNCTION public.get_conversation_focus_thread_runtime_context_v1(p_session_id uuid, p_user_id uuid)
 RETURNS TABLE(base_current_sp integer, base_same_sp_event_sequence bigint, prior_cus jsonb, reference_handles jsonb, focus_candidates jsonb, current_focus_candidate_id uuid, prior_focus_semantics jsonb, focus_attention_history jsonb, established_thread_bindings jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  committed_cu_count integer;
  semantic_bundle_count integer;
  attention_item_count integer;
  offending uuid;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023';
  END IF;

  -- The T-03B1b1 read is the authority for the token and the B1 prior context.
  SELECT c.base_current_sp, c.base_same_sp_event_sequence, c.prior_cus, c.reference_handles,
         c.focus_candidates, c.current_focus_candidate_id
    INTO base_current_sp, base_same_sp_event_sequence, prior_cus, reference_handles,
         focus_candidates, current_focus_candidate_id
    FROM public.get_conversation_focus_runtime_context_v1(p_session_id, p_user_id) c;

  -- Fail closed on incomplete prior capture BEFORE returning any context. A
  -- prior committed CU is usable by this runtime path only when its canonical
  -- B1 bundle and attention item exist and its whole commitment batch is
  -- structurally COMPLETE at all three layers by the ONE 0068 authority.
  SELECT count(*) INTO committed_cu_count
    FROM public.conversation_units cu WHERE cu.session_id = p_session_id AND cu.user_id = p_user_id;
  SELECT count(*) INTO semantic_bundle_count
    FROM public.conversation_units cu
    JOIN public.conversation_unit_focus_semantics s ON s.cu_id = cu.id
   WHERE cu.session_id = p_session_id AND cu.user_id = p_user_id
     AND s.session_id = cu.session_id AND s.user_id = cu.user_id AND s.session_position = cu.session_position;
  SELECT count(*) INTO attention_item_count
    FROM public.conversation_units cu
    JOIN public.conversation_emerging_focus_attention_events e ON e.cu_id = cu.id
   WHERE cu.session_id = p_session_id AND cu.user_id = p_user_id
     AND e.session_id = cu.session_id AND e.user_id = cu.user_id AND e.session_position = cu.session_position;
  IF semantic_bundle_count <> committed_cu_count OR attention_item_count <> committed_cu_count THEN
    RAISE EXCEPTION 'INCOMPLETE_PRIOR_THREAD_HISTORY' USING ERRCODE='55000',
      DETAIL='A committed prior CU without its canonical B1 semantic bundle or attention item is incomplete technical history; it is never cleaned, skipped or evaluated as unknown.';
  END IF;
  SELECT b.id INTO offending
    FROM public.conversation_unit_commit_batches b
   WHERE b.session_id = p_session_id AND b.user_id = p_user_id
     AND public.conversation_thread_batch_state_v1(b.session_id, b.user_id, b.source_turn_id, b.id) <> 'COMPLETE'
   ORDER BY b.id LIMIT 1;
  IF offending IS NOT NULL THEN
    RAISE EXCEPTION 'INCOMPLETE_PRIOR_THREAD_HISTORY' USING ERRCODE='55000',
      DETAIL=format('PRIOR_BATCH_NOT_B2_COMPLETE: %s', offending);
  END IF;

  -- One COMPLETE canonical B1 semantic bundle per prior committed CU, in SP
  -- order. `creates_handle` and `creates_focus` are DERIVED from the durable
  -- first-grounding / started-CU columns, never stored twice.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'unit_id', cu.id,
           'functions', to_jsonb(s.functions),
           'sequence_position', s.sequence_position,
           'target_cu_id', s.target_cu_id,
           'references', (
             SELECT COALESCE(jsonb_agg(jsonb_build_object(
                      'reference_index', r.reference_index,
                      'anchor_text', CASE WHEN cognition_private.unit_withheld_v1(p_user_id, r.cu_id) THEN pg_catalog.repeat('-', r.span_end - r.span_start) ELSE r.anchor_text END,
                      'anchor_occurrence', r.anchor_occurrence,
                      'span_start', r.span_start,
                      'span_end', r.span_end,
                      'state', r.state,
                      'resolved_handle_id', r.resolved_handle_id,
                      'creates_handle', (r.resolved_handle_id IS NOT NULL AND EXISTS (
                        SELECT 1 FROM public.conversation_reference_handles h
                         WHERE h.id = r.resolved_handle_id AND h.first_cu_id = r.cu_id)),
                      'candidate_handle_ids', (
                        SELECT COALESCE(jsonb_agg(to_jsonb(k.handle_id) ORDER BY k.handle_id::text COLLATE "C"), '[]'::jsonb)
                          FROM public.conversation_reference_resolution_candidates k
                         WHERE k.cu_id = r.cu_id AND k.reference_index = r.reference_index))
                      ORDER BY r.reference_index), '[]'::jsonb)
               FROM public.conversation_reference_resolutions r WHERE r.cu_id = cu.id),
           'claim_attributions', (
             SELECT COALESCE(jsonb_agg(jsonb_build_object(
                      'attribution_index', a.attribution_index,
                      'anchor_text', CASE WHEN cognition_private.unit_withheld_v1(p_user_id, a.cu_id) THEN pg_catalog.repeat('-', a.span_end - a.span_start) ELSE a.anchor_text END,
                      'anchor_occurrence', a.anchor_occurrence,
                      'span_start', a.span_start,
                      'span_end', a.span_end,
                      'claimant_kind', a.claimant_kind,
                      'claimant_handle_id', a.claimant_handle_id,
                      'claim_frame', a.claim_frame)
                      ORDER BY a.attribution_index), '[]'::jsonb)
               FROM public.conversation_claim_attributions a WHERE a.cu_id = cu.id),
           'attention', jsonb_build_object(
             'kind', e.attention_kind,
             'reason', e.attention_reason,
             'emerging_focus_id', e.emerging_focus_id,
             'creates_focus', (e.emerging_focus_id IS NOT NULL AND EXISTS (
               SELECT 1 FROM public.conversation_emerging_focuses f
                WHERE f.id = e.emerging_focus_id AND f.started_cu_id = e.cu_id)),
             'grounding_reference_index', e.grounding_reference_index))
           ORDER BY cu.session_position), '[]'::jsonb)
    INTO prior_focus_semantics
    FROM public.conversation_units cu
    JOIN public.conversation_unit_focus_semantics s ON s.cu_id = cu.id
    JOIN public.conversation_emerging_focus_attention_events e ON e.cu_id = cu.id
   WHERE cu.session_id = p_session_id AND cu.user_id = p_user_id;

  -- One append-preserved attention item per prior committed CU, in SP order:
  -- exactly the T-03B2a `ThreadEstablishmentPriorContext` history shape.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'cu_id', e.cu_id,
           'attention_kind', e.attention_kind,
           'attention_reason', e.attention_reason,
           'emerging_focus_id', e.emerging_focus_id)
           ORDER BY e.session_position), '[]'::jsonb)
    INTO focus_attention_history
    FROM public.conversation_emerging_focus_attention_events e
   WHERE e.session_id = p_session_id AND e.user_id = p_user_id;

  -- Canonical Thread truth already established in THIS Session, BEFORE the
  -- returned token. A Thread at a Session Position later than the base clock
  -- is structurally impossible; it is refused, never truncated.
  IF EXISTS (
    SELECT 1 FROM public.conversation_threads t
     WHERE t.user_id = p_user_id AND t.established_session_id = p_session_id
       AND (base_current_sp IS NULL OR t.established_sp > base_current_sp)) THEN
    RAISE EXCEPTION 'INVALID_THREAD_RUNTIME_CONTEXT' USING ERRCODE='55000',
      DETAIL='A canonical Thread cannot be established at a Session Position later than the base semantic-clock token.';
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'thread_id', t.id,
           'emerging_focus_id', t.grounding_emerging_focus_id,
           'established_cu_id', t.established_cu_id,
           'established_sp', t.established_sp)
           ORDER BY t.established_sp), '[]'::jsonb)
    INTO established_thread_bindings
    FROM public.conversation_threads t
   WHERE t.user_id = p_user_id AND t.established_session_id = p_session_id
     AND t.established_sp <= base_current_sp;

  RETURN NEXT;
END;$function$;
--#### public.get_conversation_thread_lifecycle_runtime_context_v1(uuid,uuid)
CREATE OR REPLACE FUNCTION public.get_conversation_thread_lifecycle_runtime_context_v1(p_session_id uuid, p_user_id uuid)
 RETURNS TABLE(base_current_sp integer, base_same_sp_event_sequence bigint, world_thread_identity_version bigint, prior_cus jsonb, reference_handles jsonb, focus_candidates jsonb, current_focus_candidate_id uuid, prior_focus_semantics jsonb, focus_attention_history jsonb, established_thread_bindings jsonb, session_focus_thread_bindings jsonb, session_thread_lifecycle_history jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  offending uuid;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023';
  END IF;

  -- The T-03B2b3 read is the authority for the token and the B1 / B2 context.
  SELECT c.base_current_sp, c.base_same_sp_event_sequence, c.prior_cus, c.reference_handles, c.focus_candidates,
         c.current_focus_candidate_id, c.prior_focus_semantics, c.focus_attention_history, c.established_thread_bindings
    INTO base_current_sp, base_same_sp_event_sequence, prior_cus, reference_handles, focus_candidates,
         current_focus_candidate_id, prior_focus_semantics, focus_attention_history, established_thread_bindings
    FROM public.get_conversation_focus_thread_runtime_context_v1(p_session_id, p_user_id) c;

  -- Fail closed on any prior batch that is not COMPLETE at the FINAL Thread
  -- layer, and on any Thread of this user world without an identity dossier.
  SELECT b.id INTO offending
    FROM public.conversation_unit_commit_batches b
   WHERE b.session_id = p_session_id AND b.user_id = p_user_id
     AND public.conversation_thread_semantic_batch_state_v1(b.session_id, b.user_id, b.source_turn_id, b.id) <> 'COMPLETE'
   ORDER BY b.id LIMIT 1;
  IF offending IS NOT NULL THEN
    RAISE EXCEPTION 'INCOMPLETE_PRIOR_THREAD_HISTORY' USING ERRCODE='55000',
      DETAIL=format('PRIOR_BATCH_NOT_B3_COMPLETE: %s', offending);
  END IF;
  SELECT t.id INTO offending FROM public.conversation_threads t
   WHERE t.user_id = p_user_id
     AND NOT EXISTS (SELECT 1 FROM public.conversation_thread_identity_evidence ie WHERE ie.thread_id = t.id)
   ORDER BY t.id LIMIT 1;
  IF offending IS NOT NULL THEN
    RAISE EXCEPTION 'INCOMPLETE_PRIOR_THREAD_HISTORY' USING ERRCODE='55000',
      DETAIL=format('THREAD_WITHOUT_IDENTITY_DOSSIER: %s', offending);
  END IF;

  world_thread_identity_version := COALESCE(
    (SELECT w.current_version FROM public.conversation_world_thread_identity_clocks w WHERE w.user_id = p_user_id), 0);

  -- A binding or lifecycle row at a Session Position later than the base
  -- token is structurally impossible; it is refused, never truncated.
  IF EXISTS (SELECT 1 FROM public.conversation_thread_focus_bindings b
              WHERE b.session_id = p_session_id AND (base_current_sp IS NULL OR b.bound_sp > base_current_sp))
     OR EXISTS (SELECT 1 FROM public.conversation_thread_lifecycle_events e
                 WHERE e.session_id = p_session_id AND (base_current_sp IS NULL OR e.session_position > base_current_sp)) THEN
    RAISE EXCEPTION 'INVALID_THREAD_RUNTIME_CONTEXT' USING ERRCODE='55000',
      DETAIL='A focus binding or lifecycle transition cannot lie at a Session Position later than the base semantic-clock token.';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'binding_id', b.binding_id,
           'thread_id', b.thread_id,
           'emerging_focus_id', b.emerging_focus_id,
           'bound_cu_id', b.bound_cu_id,
           'bound_sp', b.bound_sp,
           'binding_kind', b.binding_kind)
           || CASE WHEN m.id IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('current_thread_id', m.id) END
           ORDER BY b.bound_sp, b.thread_id::text COLLATE "C"), '[]'::jsonb)
    INTO session_focus_thread_bindings
    FROM public.conversation_thread_focus_bindings b
    CROSS JOIN LATERAL (SELECT cognition_private.moved_topic_v1(p_user_id, p_session_id, b.thread_id) AS id) m
   WHERE b.session_id = p_session_id AND b.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'event_id', e.event_id,
           'thread_id', e.thread_id,
           'cu_id', e.cu_id,
           'session_position', e.session_position,
           'transition_ordinal', e.transition_ordinal,
           'from_state', e.from_state,
           'to_state', e.to_state,
           'reason_code', e.reason_code)
           ORDER BY e.session_position, e.transition_ordinal), '[]'::jsonb)
    INTO session_thread_lifecycle_history
    FROM public.conversation_thread_lifecycle_events e
   WHERE e.session_id = p_session_id AND e.user_id = p_user_id;

  RETURN NEXT;
END;$function$;
--#### public.get_conversation_full_semantic_runtime_context_v1(uuid,uuid)
CREATE OR REPLACE FUNCTION public.get_conversation_full_semantic_runtime_context_v1(p_session_id uuid, p_user_id uuid)
 RETURNS TABLE(base_current_sp integer, base_same_sp_event_sequence bigint, world_thread_identity_version bigint, prior_cus jsonb, reference_handles jsonb, focus_candidates jsonb, current_focus_candidate_id uuid, prior_focus_semantics jsonb, focus_attention_history jsonb, established_thread_bindings jsonb, session_focus_thread_bindings jsonb, session_thread_lifecycle_history jsonb, current_live_focus_kind text, current_live_focus_ref uuid, current_live_focus_sp integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  offending uuid;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023';
  END IF;

  -- The T-03B3 read is the authority for everything up to the FINAL Thread layer.
  SELECT c.base_current_sp, c.base_same_sp_event_sequence, c.world_thread_identity_version, c.prior_cus, c.reference_handles,
         c.focus_candidates, c.current_focus_candidate_id, c.prior_focus_semantics, c.focus_attention_history,
         c.established_thread_bindings, c.session_focus_thread_bindings, c.session_thread_lifecycle_history
    INTO base_current_sp, base_same_sp_event_sequence, world_thread_identity_version, prior_cus, reference_handles,
         focus_candidates, current_focus_candidate_id, prior_focus_semantics, focus_attention_history,
         established_thread_bindings, session_focus_thread_bindings, session_thread_lifecycle_history
    FROM public.get_conversation_thread_lifecycle_runtime_context_v1(p_session_id, p_user_id) c;

  -- Fail closed on any prior batch that is not COMPLETE at the LF layer.
  SELECT b.id INTO offending
    FROM public.conversation_unit_commit_batches b
   WHERE b.session_id = p_session_id AND b.user_id = p_user_id
     AND public.conversation_full_semantic_batch_state_v1(b.session_id, b.user_id, b.source_turn_id, b.id) <> 'COMPLETE'
   ORDER BY b.id LIMIT 1;
  IF offending IS NOT NULL THEN
    RAISE EXCEPTION 'INCOMPLETE_PRIOR_SEMANTIC_HISTORY' USING ERRCODE='55000',
      DETAIL=format('PRIOR_BATCH_NOT_FULL_CHAIN_COMPLETE: %s', offending);
  END IF;

  -- An LF transition at a Session Position later than the base token is
  -- structurally impossible; it is refused, never truncated.
  IF EXISTS (SELECT 1 FROM public.conversation_live_focus_transitions t
              WHERE t.session_id = p_session_id AND (base_current_sp IS NULL OR t.session_position > base_current_sp)) THEN
    RAISE EXCEPTION 'INVALID_SEMANTIC_RUNTIME_CONTEXT' USING ERRCODE='55000',
      DETAIL='An LF transition cannot lie at a Session Position later than the base semantic-clock token.';
  END IF;

  SELECT f.live_focus_kind, f.live_focus_ref, f.live_focus_sp INTO current_live_focus_kind, current_live_focus_ref, current_live_focus_sp
    FROM public.conversation_session_current_live_focus_v1(p_session_id, p_user_id) f;
  RETURN NEXT;
END;$function$;
--#### public.server_read_interpretation_topics_v1(uuid,uuid)
CREATE OR REPLACE FUNCTION public.server_read_interpretation_topics_v1(p_user_id uuid, p_session_id uuid)
 RETURNS TABLE(thread_id uuid, name_text text, gist text, last_alive_at timestamp with time zone, in_session boolean, head_revision_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'INTERPRETATION') m;
  -- LEGACY (the default) and HELD: the interpretation does not run; nothing is supplied to it (0239's posture).
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
    WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b)
    SELECT t.id,
           -- 0255 B-4: a QANDEEL name excluded as an unstated sensitive inference is never supplied (the person's own alias is theirs).
           CASE WHEN (n.name_source <> 'USER_ALIAS' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', t.id)) OR cognition_private.topic_name_withheld_v1(p_user_id, t.id)
                THEN NULL ELSE n.name_text END,
           (SELECT es.statement FROM cognition_private.understanding_facets_at_v1(p_user_id, t.id, NULL, NULL) f
              JOIN cognition_private.evidence_statements es ON es.item_id = f.gist_evidence_item_id AND es.user_id = p_user_id
             WHERE cognition_private.evidence_statement_readable_v1(p_user_id, es.item_id)),
           (SELECT max(x.at) FROM (
              SELECT r.created_at AS at, r.session_id AS sid FROM public.conversation_thread_semantic_unit_results r
               WHERE r.thread_id = t.id AND r.user_id = p_user_id
              UNION ALL
              SELECT fb.created_at, fb.session_id FROM public.conversation_thread_focus_bindings fb
               WHERE fb.thread_id = t.id AND fb.user_id = p_user_id) x
             WHERE NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = x.sid)) AS alive,
           p_session_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.conversation_thread_focus_bindings fb
                                                 WHERE fb.thread_id = t.id AND fb.user_id = p_user_id AND fb.session_id = p_session_id),
           cognition_private.revision_head_v1(t.id)
      FROM public.conversation_threads t
      CROSS JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, t.id, NULL, NULL) n
      CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t.id, NULL, NULL) s
     WHERE t.user_id = p_user_id AND s.status = 'ACTIVE'
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = t.established_session_id)
     ORDER BY alive DESC NULLS LAST, t.id
     LIMIT 500;
END$function$;
--#### cognition_private.topic_name_withheld_v1(uuid,uuid)
CREATE OR REPLACE FUNCTION cognition_private.topic_name_withheld_v1(p_user_id uuid, p_thread_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT cognition_private.forgetting_confirmed_v1(p_user_id) AND (
    EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x JOIN public.conversation_units u ON u.id = x.cu_id AND u.user_id = p_user_id
             CROSS JOIN LATERAL cognition_private.withheld_spans_but_v1(u.source_turn_id, '00000000-0000-0000-0000-000000000000') w
             WHERE x.thread_id = p_thread_id AND x.user_id = p_user_id AND (w.span_start IS NULL OR (w.span_start < u.source_span_end AND w.span_end > u.source_span_start)))
    OR EXISTS (SELECT 1 FROM cognition_private.forget_examined e JOIN cognition_private.forget_scopes f ON f.id = e.scope_id
                WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND e.kind = 'TOPIC' AND e.item_id = p_thread_id AND e.named)
    OR EXISTS (SELECT 1 FROM cognition_private.forget_scopes f
                WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL
                  AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = f.id AND e.kind = 'TOPIC' AND e.item_id = p_thread_id AND e.read_at IS NOT NULL)
                  AND EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
                               WHERE x.thread_id = p_thread_id AND x.user_id = p_user_id AND cognition_private.unit_withheld_v1(p_user_id, x.cu_id))))
    AND NOT EXISTS (
    SELECT 1 FROM cognition_private.understanding_revisions r
     WHERE r.thread_id = p_thread_id AND r.user_id = p_user_id AND r.revision_kind = 'NAME'
       AND r.committed_at > (SELECT max(f.confirmed_at) FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED'))
    AND NOT EXISTS (
    SELECT 1 FROM public.conversation_thread_aliases a
     WHERE a.thread_id = p_thread_id AND a.user_id = p_user_id
       AND a.created_at > (SELECT max(f.confirmed_at) FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED'))
$function$;
