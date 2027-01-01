-- The seven definitions 0328 replaced, exactly as PostgreSQL held them before it (pg_get_functiondef at 0327). Read by r3-0328-anchor.mjs; never applied by itself.

--#### public.get_session_historical_projection_v1(uuid,integer)
CREATE OR REPLACE FUNCTION public.get_session_historical_projection_v1(p_session_id uuid, p_tc integer)
 RETURNS TABLE(session_id uuid, live_head integer, tc integer, sealed boolean, revision jsonb, moments jsonb, emerging_focuses jsonb, live_focus jsonb, threads jsonb, thread_reading_appearances jsonb, readings jsonb, reading_relations jsonb, evidence_participations jsonb, materials jsonb, gaps jsonb, questions jsonb, question_appearances jsonb, confidences jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  caller uuid;
  lh integer;
  clock_sequence bigint;
  baseline bigint;
  coverage text;
  world_now bigint;
  pending_expiries integer;
  lf record;
BEGIN
  caller := (SELECT auth.uid());
  IF caller IS NULL OR p_session_id IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = caller) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  -- Z66-05: a technical coverage gap fails closed; it is never UNKNOWN_AT_TC.
  SELECT c.coverage_state INTO coverage FROM public.session_historical_coverage c
   WHERE c.session_id = p_session_id AND c.user_id = caller;
  IF NOT FOUND OR coverage <> 'COVERED' THEN
    RAISE EXCEPTION 'HISTORICAL_COVERAGE_UNAVAILABLE' USING ERRCODE='55000',
      DETAIL='This Session is a LEGACY UNCOVERED SESSION or carries no coverage decision: no Stage-6 historical semantics exist for it.';
  END IF;
  SELECT c.current_sp, c.same_sp_event_sequence INTO lh, clock_sequence
    FROM public.session_semantic_clocks c WHERE c.session_id = p_session_id AND c.user_id = caller;
  IF NOT FOUND OR lh IS NULL THEN
    RAISE EXCEPTION 'LIVE_HEAD_NOT_ESTABLISHED' USING ERRCODE='55000',
      DETAIL='No user-addressable committed Session Position exists yet in this Session.';
  END IF;
  IF p_tc IS NULL OR p_tc < 1 OR p_tc > lh THEN
    RAISE EXCEPTION 'SESSION_POSITION_NOT_ADDRESSABLE' USING ERRCODE='22023',
      DETAIL='TC must be an addressable committed Session Position between SP(1) and the Live Head.';
  END IF;
  SELECT b.baseline_world_version INTO baseline FROM public.session_historical_baselines b
   WHERE b.session_id = p_session_id AND b.user_id = caller;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'HISTORICAL_BASELINE_MISSING' USING ERRCODE='55000',
      DETAIL='A covered Session with a Live Head carries no historical baseline: technical corruption, never epistemic absence.';
  END IF;
  SELECT COALESCE((SELECT w.current_version FROM public.historical_world_semantic_clocks w WHERE w.user_id = caller), 0) INTO world_now;

  session_id := p_session_id;
  live_head := lh;
  tc := p_tc;
  sealed := p_tc < lh;

  -- Moments (C1-C3): every committed CU with SP <= TC, in Session order.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', u.id, 'sp', u.session_position, 'sourceRole', u.source_role, 'sourceTurnId', u.source_turn_id,
      'ordinalWithinTurn', u.ordinal_within_turn, 'committedText', u.committed_text,
      'spanStart', u.source_span_start, 'spanEnd', u.source_span_end) ORDER BY u.session_position), '[]'::jsonb)
    INTO moments
    FROM public.conversation_units u
   WHERE u.session_id = p_session_id AND u.user_id = caller AND u.session_position <= p_tc;

  -- Emerging Focus (E1-E4): Session-scoped, pre-geographic; promotion
  -- lineage only once the establishing Moment is itself known.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', f.id, 'startedSp', f.started_sp,
      'lastAttentionSp', (SELECT max(a.session_position) FROM public.conversation_emerging_focus_attention_events a
                           WHERE a.emerging_focus_id = f.id AND a.session_id = p_session_id AND a.session_position <= p_tc),
      'promotedThreadId', (SELECT t.id FROM public.conversation_threads t
                            WHERE t.grounding_emerging_focus_id = f.id AND t.established_session_id = p_session_id AND t.established_sp <= p_tc)
      ) ORDER BY f.started_sp, f.id), '[]'::jsonb)
    INTO emerging_focuses
    FROM public.conversation_emerging_focuses f
   WHERE f.session_id = p_session_id AND f.user_id = caller AND f.started_sp <= p_tc;

  -- Live Focus at TC (L1-L2): the durable transition with the greatest SP <= TC.
  SELECT b.live_focus_kind, b.live_focus_ref, b.live_focus_sp INTO lf
    FROM public.conversation_session_live_focus_before_v1(p_session_id, p_tc + 1) b;
  live_focus := jsonb_build_object(
    'kind', lf.live_focus_kind, 'ref', lf.live_focus_ref, 'atSp', lf.live_focus_sp,
    'reasonCode', (SELECT t.reason_code FROM public.conversation_live_focus_transitions t
                    WHERE t.session_id = p_session_id AND t.session_position = lf.live_focus_sp));

  -- Threads (T1-T3): known through this Session's establishment, the
  -- baseline, or an explicit continuity binding; ONE Home, assigned at
  -- establishment; Session-local lifecycle from the durable 0070 history.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', t.id, 'establishmentPath', t.establishment_path,
      'establishedInSession', coalesce(t.established_session_id = p_session_id, false) /* ISR-01 (0256) DEC-14 */,
      'establishedSp', CASE WHEN t.established_session_id = p_session_id THEN t.established_sp ELSE NULL END,
      'groundingEmergingFocusId', CASE WHEN t.established_session_id = p_session_id THEN t.grounding_emerging_focus_id ELSE NULL END,
      'home', jsonb_build_object('x', h.placement_x::text, 'y', h.placement_y::text),
      'sessionLifecycle', public.conversation_thread_session_lifecycle_state_v1(t.id, p_session_id, p_tc + 1)
      ) ORDER BY t.id), '[]'::jsonb)
    INTO threads
    FROM public.conversation_threads t
    JOIN public.historical_thread_availability a ON a.thread_id = t.id
    JOIN public.conversation_thread_homes h ON h.thread_id = t.id
   WHERE t.user_id = caller
     AND ((t.established_session_id = p_session_id AND t.established_sp <= p_tc)
          OR a.world_version <= baseline
          OR EXISTS (SELECT 1 FROM cognition_private.projected_focus_bindings_v1(p_session_id, p_tc) fb /* ISR-01 (0253) as-of */
                      WHERE fb.thread_id = t.id AND fb.session_id = p_session_id AND fb.bound_sp <= p_tc));
  IF EXISTS (SELECT 1 FROM public.conversation_threads t
              WHERE t.user_id = caller AND NOT EXISTS (SELECT 1 FROM public.historical_thread_availability a WHERE a.thread_id = t.id)) THEN
    RAISE EXCEPTION 'HISTORICAL_PROJECTION_INTEGRITY' USING ERRCODE='55000',
      DETAIL='A canonical Thread carries no world availability: technical corruption, never epistemic absence.';
  END IF;

  -- Readings (R1-R5, R8): identity by creation event; then-current status and
  -- version from the latest known event; immutable fields reused under the
  -- preservation guard; a known Reading never shows an unknown later version.
  -- The v1 Hypothesis-backed Reading projection bridge (Stage 1.9: Reading <->
  -- Hypothesis is PARTIAL) carries the Reading's canonical subject groundings
  -- of THIS Session known at TC (own anchor <= TC), so a consumer can tell an
  -- ungrounded legacy Hypothesis from a grounded Reading whose focus is still
  -- Emerging from one that also appears in a Thread; grounding is never
  -- inferred from statement, scope, Evidence or the Thread appearance itself.
  WITH known AS (
    SELECT e.* FROM public.historical_reading_events e
     WHERE e.user_id = caller
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  created AS (SELECT DISTINCT k.hypothesis_id FROM known k WHERE k.event_kind IN ('LEGACY_BASELINE', 'CREATED')),
  latest AS (
    SELECT DISTINCT ON (k.hypothesis_id) k.hypothesis_id, k.to_status, k.to_version
      FROM known k ORDER BY k.hypothesis_id, k.world_version DESC, k.to_version DESC),
  lineage AS (
    SELECT k.hypothesis_id, jsonb_agg(jsonb_build_object('kind', k.event_kind, 'fromStatus', k.from_status, 'toStatus', k.to_status,
             'fromVersion', k.from_version, 'toVersion', k.to_version) ORDER BY k.world_version, k.to_version) AS steps
      FROM known k GROUP BY k.hypothesis_id)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', h.id, 'statement', h.statement, 'type', h.type, 'domain', h.domain, 'scope', h.scope, 'origin', h.origin,
      'assumptions', to_jsonb(h.assumptions), 'disconfirmingConditions', to_jsonb(h.disconfirming_conditions),
      'statusAtTc', l.to_status, 'versionAtTc', l.to_version, 'lineage', g.steps,
      'subjectGroundings', COALESCE((SELECT jsonb_agg(jsonb_build_object('emergingFocusId', sg.emerging_focus_id, 'groundedAtSp', sg.session_position)
                                              ORDER BY sg.session_position, sg.grounding_id)
                                       FROM public.hypothesis_subject_groundings sg
                                      WHERE sg.hypothesis_id = h.id AND sg.user_id = caller AND sg.session_id = p_session_id
                                        AND sg.session_position <= p_tc), '[]'::jsonb)) ORDER BY h.id), '[]'::jsonb)
    INTO readings
    FROM created c
    JOIN public.hypotheses h ON h.id = c.hypothesis_id AND h.user_id = caller
    JOIN latest l ON l.hypothesis_id = h.id
    JOIN lineage g ON g.hypothesis_id = h.id;

  -- Peer relations (R7): unranked pairs whose LINKED event is known and whose
  -- both endpoints are known at TC.
  WITH known AS (
    SELECT e.* FROM public.historical_reading_relation_events e
     WHERE e.user_id = caller
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  latest AS (
    SELECT DISTINCT ON (k.hypothesis_a, k.hypothesis_b) k.hypothesis_a, k.hypothesis_b, k.event_kind
      FROM known k ORDER BY k.hypothesis_a, k.hypothesis_b, k.world_version DESC),
  known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline))
  SELECT COALESCE(jsonb_agg(jsonb_build_object('a', l.hypothesis_a, 'b', l.hypothesis_b) ORDER BY l.hypothesis_a, l.hypothesis_b), '[]'::jsonb)
    INTO reading_relations
    FROM latest l
   WHERE l.event_kind IN ('LEGACY_BASELINE', 'LINKED')
     AND l.hypothesis_a IN (SELECT hypothesis_id FROM known_readings)
     AND l.hypothesis_b IN (SELECT hypothesis_id FROM known_readings);

  -- Materials (M1-M4): identity by creation event, status from the latest
  -- known status event, expiry through the R-C5 mapping, lineage only when
  -- the predecessor / successor is itself known.
  WITH known AS (
    SELECT e.* FROM public.historical_material_events e
     WHERE e.user_id = caller
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  created AS (SELECT DISTINCT k.memory_id FROM known k WHERE k.event_kind IN ('LEGACY_BASELINE', 'CREATED')),
  latest AS (
    SELECT DISTINCT ON (k.memory_id) k.memory_id, k.to_status
      FROM known k ORDER BY k.memory_id, k.world_version DESC)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', m.id, 'type', m.type, 'content', m.content, 'source', m.source, 'confidence', m.confidence, 'importance', m.importance,
      'version', m.version,
      'supersedesMemoryId', CASE WHEN m.supersedes_memory_id IN (SELECT memory_id FROM created) THEN m.supersedes_memory_id ELSE NULL END,
      'supersededByMemoryId', (SELECT s.id FROM public.memories s WHERE s.supersedes_memory_id = m.id AND s.id IN (SELECT memory_id FROM created)),
      'statusAtTc', CASE
        WHEN l.to_status = 'ACTIVE' AND x.mapping = 'PRE_FIRST_SP' THEN 'EXPIRED'
        WHEN l.to_status = 'ACTIVE' AND x.mapping = 'SP' AND x.session_position <= p_tc THEN 'EXPIRED'
        ELSE l.to_status END,
      'expiry', jsonb_build_object('mapping', x.mapping, 'sp', x.session_position)) ORDER BY m.id), '[]'::jsonb)
    INTO materials
    FROM created c
    JOIN public.memories m ON m.id = c.memory_id AND m.user_id = caller
    JOIN latest l ON l.memory_id = m.id
    CROSS JOIN LATERAL public.historical_memory_expiry_at_sp_v1(p_session_id, m.expires_at) x;

  -- Evidence participations (R6 / A-2): the Material <-> Reading appearance,
  -- own attach event known, both endpoints known, latest kind present.
  WITH known AS (
    SELECT e.* FROM public.historical_evidence_participation_events e
     WHERE e.user_id = caller
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  latest AS (
    SELECT DISTINCT ON (k.hypothesis_id, k.evidence_id, k.evidence_role) k.hypothesis_id, k.evidence_id, k.evidence_role, k.event_kind
      FROM known k ORDER BY k.hypothesis_id, k.evidence_id, k.evidence_role, k.world_version DESC, k.reading_version DESC),
  known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  known_materials AS (
    SELECT DISTINCT e.memory_id FROM public.historical_material_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline))
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'hypothesisId', l.hypothesis_id, 'evidenceId', l.evidence_id, 'memoryId', substring(l.evidence_id from 8)::uuid, 'role', l.evidence_role)
      ORDER BY l.hypothesis_id, l.evidence_role, l.evidence_id), '[]'::jsonb)
    INTO evidence_participations
    FROM latest l
   WHERE l.event_kind IN ('LEGACY_BASELINE', 'ATTACHED')
     AND l.hypothesis_id IN (SELECT hypothesis_id FROM known_readings)
     AND substring(l.evidence_id from 8)::uuid IN (SELECT memory_id FROM known_materials);

  -- Information Gaps (U1-U2, A-3): identity by creation event; then-current
  -- status / epoch from the latest known lifecycle event; related Readings
  -- (the Unknown <-> Reading appearance, same-transaction anchor) filtered to
  -- the Readings known at TC.
  WITH known AS (
    SELECT e.* FROM public.historical_gap_events e
     WHERE e.user_id = caller
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  created AS (SELECT DISTINCT k.information_gap_id FROM known k WHERE k.event_kind IN ('LEGACY_BASELINE', 'CREATED')),
  latest AS (
    SELECT DISTINCT ON (k.information_gap_id) k.information_gap_id, k.to_status, k.open_epoch, k.closure_reason
      FROM known k ORDER BY k.information_gap_id, k.world_version DESC, k.open_epoch DESC),
  known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline))
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', g.id, 'informationNeeded', g.information_needed, 'whyItMatters', g.why_it_matters,
      'userAnswerability', g.user_answerability, 'preferredQuestionType', g.preferred_question_type,
      'readingIds', COALESCE((SELECT jsonb_agg(r ORDER BY r) FROM unnest(g.related_hypothesis_ids) AS r WHERE r IN (SELECT hypothesis_id FROM known_readings)), '[]'::jsonb),
      'statusAtTc', l.to_status, 'openEpochAtTc', l.open_epoch, 'closureReasonAtTc', l.closure_reason) ORDER BY g.id), '[]'::jsonb)
    INTO gaps
    FROM created c
    JOIN public.information_gaps g ON g.id = c.information_gap_id AND g.user_id = caller
    JOIN latest l ON l.information_gap_id = g.id;

  -- Question candidates (Q1): identity by creation event; the Gap must be known.
  WITH known AS (
    SELECT e.* FROM public.historical_question_events e
     WHERE e.user_id = caller
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  known_gaps AS (
    SELECT DISTINCT e.information_gap_id FROM public.historical_gap_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline))
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', q.id, 'informationGapId', q.information_gap_id, 'questionText', q.question_text, 'questionType', q.question_type,
      'answerFormat', q.answer_format, 'informationNeeded', q.information_needed,
      'targetReadingIds', COALESCE((SELECT jsonb_agg(r ORDER BY r) FROM unnest(q.target_hypothesis_ids) AS r WHERE r IN (SELECT hypothesis_id FROM known_readings)), '[]'::jsonb)
      ) ORDER BY q.id), '[]'::jsonb)
    INTO questions
    FROM known k
    JOIN public.question_candidates q ON q.id = k.question_candidate_id AND q.user_id = caller
   WHERE q.information_gap_id IN (SELECT information_gap_id FROM known_gaps);

  -- Formal Question <-> Turn appearances (A-4): Session-anchored at the SP of
  -- the exchange's first committed Moment; Gap and Reading must be known.
  WITH known_gaps AS (
    SELECT DISTINCT e.information_gap_id FROM public.historical_gap_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline))
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'bindingId', b.id, 'informationGapId', b.information_gap_id, 'gapOpenEpoch', b.gap_open_epoch,
      'hypothesisId', b.hypothesis_id, 'hypothesisVersion', b.hypothesis_version, 'questionType', b.question_type,
      'sourceTurnId', b.source_turn_id, 'assistantTurnId', b.assistant_turn_id, 'appearedAtSp', a.session_position) ORDER BY a.session_position, b.id), '[]'::jsonb)
    INTO question_appearances
    FROM public.historical_question_appearance_events a
    JOIN public.formal_question_turn_bindings b ON b.id = a.binding_id
   WHERE a.session_id = p_session_id AND a.user_id = caller AND a.session_position <= p_tc
     AND b.information_gap_id IN (SELECT information_gap_id FROM known_gaps)
     AND b.hypothesis_id IN (SELECT hypothesis_id FROM known_readings);

  -- Confidence (F1): own creation event; target Reading known; resolution
  -- against the Reading's then-current version: CURRENT (targets the version
  -- known at TC and is the latest known evaluation of it), SUPERSEDED (an
  -- earlier version, or a later known evaluation of the same version exists),
  -- PREVALID (targets a version this Session does not yet know - reachable
  -- only through an unassociated version advance).
  WITH known AS (
    SELECT e.* FROM public.historical_confidence_events e
     WHERE e.user_id = caller
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  reading_events AS (
    SELECT e.* FROM public.historical_reading_events e
     WHERE e.user_id = caller
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  known_readings AS (SELECT DISTINCT r.hypothesis_id FROM reading_events r WHERE r.event_kind IN ('LEGACY_BASELINE', 'CREATED')),
  reading_version AS (
    SELECT DISTINCT ON (r.hypothesis_id) r.hypothesis_id, r.to_version
      FROM reading_events r ORDER BY r.hypothesis_id, r.world_version DESC, r.to_version DESC),
  ordered AS (
    SELECT k.*, row_number() OVER (PARTITION BY k.hypothesis_id, k.target_version ORDER BY k.world_version DESC, k.confidence_evaluation_id DESC) AS recency
      FROM known k)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', c.id, 'targetReadingId', c.target_id, 'targetVersion', c.target_version,
      'missingInformationCodes', to_jsonb(c.missing_information_codes),
      'supportingEvidenceIds', to_jsonb(c.supporting_evidence_ids), 'contradictingEvidenceIds', to_jsonb(c.contradicting_evidence_ids),
      'assumptions', to_jsonb(c.assumptions),
      'alternativeReadingIds', COALESCE((SELECT jsonb_agg(r ORDER BY r) FROM unnest(c.alternative_hypothesis_ids) AS r WHERE r IN (SELECT hypothesis_id FROM known_readings)), '[]'::jsonb),
      'resolution', CASE
        WHEN c.target_version > v.to_version THEN 'PREVALID'
        WHEN c.target_version < v.to_version OR k.recency > 1 THEN 'SUPERSEDED'
        ELSE 'CURRENT' END) ORDER BY c.id), '[]'::jsonb)
    INTO confidences
    FROM ordered k
    JOIN public.confidence_evaluations c ON c.id = k.confidence_evaluation_id AND c.user_id = caller
    JOIN reading_version v ON v.hypothesis_id = c.target_id
   WHERE c.target_id IN (SELECT hypothesis_id FROM known_readings);

  -- Thread <-> Reading appearances (A-1): own bound_sp, validity by ordinal,
  -- both endpoints known.
  WITH known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline)),
  known_threads AS (
    SELECT t.id FROM public.conversation_threads t
    JOIN public.historical_thread_availability a ON a.thread_id = t.id
   WHERE t.user_id = caller
     AND ((t.established_session_id = p_session_id AND t.established_sp <= p_tc)
          OR a.world_version <= baseline
          OR EXISTS (SELECT 1 FROM cognition_private.projected_focus_bindings_v1(p_session_id, p_tc) fb /* ISR-01 (0253) as-of */
                      WHERE fb.thread_id = t.id AND fb.session_id = p_session_id AND fb.bound_sp <= p_tc)))
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'bindingId', b.binding_id, 'threadId', b.thread_id, 'hypothesisId', b.hypothesis_id, 'boundSp', b.bound_sp,
      'current', b.unbound_sp IS NULL OR b.unbound_sp > p_tc) ORDER BY b.bound_sp, b.binding_id), '[]'::jsonb)
    INTO thread_reading_appearances
    FROM public.thread_reading_bindings b
   WHERE b.session_id = p_session_id AND b.user_id = caller AND b.bound_sp <= p_tc
     AND b.thread_id IN (SELECT id FROM known_threads)
     AND b.hypothesis_id IN (SELECT hypothesis_id FROM known_readings);

  -- The projection revision: authoritative inputs only. A sealed TC is stable
  -- under any revision; the open head evolves with the Session clock, the
  -- world clock and (R-C5, through the ONE mapping) the count of known
  -- Materials whose expiry is still PENDING.
  SELECT count(*)::int INTO pending_expiries
    FROM public.memories m
    CROSS JOIN LATERAL public.historical_memory_expiry_at_sp_v1(p_session_id, m.expires_at) x
   WHERE m.user_id = caller AND x.mapping = 'PENDING'
     AND EXISTS (SELECT 1 FROM public.historical_material_events e
                  WHERE e.memory_id = m.id AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
                    AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline));
  revision := jsonb_build_object('liveHead', lh, 'sameSpEventSequence', clock_sequence, 'worldVersion', world_now, 'pendingExpiries', pending_expiries);
  RETURN NEXT;
END;$function$;

--#### public.get_session_historical_projection_v2(uuid,integer)
CREATE OR REPLACE FUNCTION public.get_session_historical_projection_v2(p_session_id uuid, p_tc integer)
 RETURNS TABLE(session_id uuid, live_head integer, tc integer, sealed boolean, revision jsonb, moments jsonb, emerging_focuses jsonb, live_focus jsonb, threads jsonb, thread_reading_appearances jsonb, readings jsonb, reading_relations jsonb, evidence_participations jsonb, materials jsonb, gaps jsonb, questions jsonb, question_appearances jsonb, confidences jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  caller uuid := auth.uid();
  -- ISR-01 (0263, QAN-BL-INTEL-25): the person's barred topics and Readings, once (0259's one relation).
  isr_barred_threads uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'THREAD');
  isr_barred_readings uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'READING');
  -- 0326: also what a forgetting that is not finished could still reach: neither placed from elsewhere nor given words.
  r3_hidden_readings uuid[] := cognition_private.owner_hidden_v1(auth.uid(), 'READING');
BEGIN
  -- ISR-01 (0266, QAN-BL-INTEL-25): a deleted conversation (its mark, from the command's commit) is not the caller's to see,
  -- while its erasure runs and after: the same refusal as another person's conversation.
  IF cognition_private.subject_barred_v1(caller, 'SESSION', p_session_id) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  -- V1 decides visibility, coverage, sealing and every rung; it refuses exactly as before. Nothing is re-derived.
  RETURN QUERY
  SELECT v.session_id, v.live_head, v.tc, v.sealed, v.revision, v.moments, v.emerging_focuses, v.live_focus,
         (SELECT coalesce(jsonb_agg(
                   e.value || jsonb_build_object(
                     'name',
                       CASE
                         WHEN al.alias IS NOT NULL THEN jsonb_build_object('text', al.alias, 'source', 'USER_ALIAS')
                         WHEN qn.name_text IS NOT NULL THEN jsonb_build_object('text', qn.name_text, 'source', 'QANDEEL_NAME')
                         WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')
                         ELSE jsonb_build_object('text', NULL, 'source', 'NONE')
                       END,
                     'origin', CASE WHEN t.established_session_id IS NULL THEN 'null'::jsonb /* ISR-01 (0256) DEC-14 */
                                  ELSE jsonb_build_object('sessionId', t.established_session_id, 'sp', t.established_sp) END
                   )
                   -- ISR-01 (0263, QAN-BL-INTEL-25): a barred topic keeps its place, unnamed (NONE); it names no other
                   -- conversation as its origin (one established here keeps this conversation, as the mapper requires).
                   || CASE WHEN t.id = ANY (isr_barred_threads)
                           THEN jsonb_build_object('name', jsonb_build_object('text', NULL, 'source', 'NONE'))
                                || CASE WHEN coalesce((e.value ->> 'establishedInSession')::boolean, false) THEN '{}'::jsonb
                                        ELSE jsonb_build_object('origin', 'null'::jsonb) END
                           ELSE '{}'::jsonb END
                   ORDER BY e.ordinality), '[]'::jsonb)
            FROM jsonb_array_elements(v.threads) WITH ORDINALITY AS e(value, ordinality)
            JOIN public.conversation_threads t ON t.id = (e.value ->> 'id')::uuid AND t.user_id = caller
            LEFT JOIN LATERAL (
              SELECT a.alias FROM public.conversation_thread_aliases a
               WHERE a.thread_id = t.id AND a.user_id = caller
               ORDER BY a.id DESC LIMIT 1
            ) al ON true
            -- INTEL-RECOVERY-01 (0210): QANDEEL's name for the topic (its establishing judgement), after the person's own alias.
            LEFT JOIN cognition_private.current_thread_names_v1() qn ON qn.thread_id = t.id AND qn.user_id = caller
            LEFT JOIN LATERAL (
              SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) AS wording
                FROM public.conversation_emerging_focuses f
                JOIN public.conversation_reference_resolutions r
                  ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
               WHERE f.id = t.grounding_emerging_focus_id
                 AND r.session_position <= t.established_sp
                 AND btrim(r.anchor_text) <> ''
               ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index
               LIMIT 1
            ) gw ON true
         ) AS threads,
         -- 0326 (A4): a Reading already known when this conversation began stands on the topic an earlier conversation placed it on. Only what the baseline
         -- knew (nothing formed later), never from a deleted conversation, and this conversation's own appearance of the pair wins.
         v.thread_reading_appearances || (
           SELECT coalesce(jsonb_agg(jsonb_build_object('bindingId', x.binding_id, 'threadId', x.thread_id, 'hypothesisId', x.hypothesis_id, 'boundSp', 1, 'current', true)
                                     ORDER BY x.world_version, x.binding_id), '[]'::jsonb)
             FROM (SELECT DISTINCT ON (b.thread_id, b.hypothesis_id) b.binding_id, b.thread_id, b.hypothesis_id, b.world_version
                     FROM public.session_historical_baselines s
                     JOIN public.thread_reading_bindings b ON b.user_id = s.user_id AND b.world_version <= s.baseline_world_version AND b.session_id <> s.session_id
                    WHERE s.session_id = p_session_id AND s.user_id = caller AND b.unbound_sp IS NULL
                      AND NOT b.thread_id = ANY (isr_barred_threads) AND NOT b.hypothesis_id = ANY (r3_hidden_readings)
                      AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', b.session_id)
                      AND b.thread_id IN (SELECT (k.value ->> 'id')::uuid FROM jsonb_array_elements(v.threads) k)
                      AND b.hypothesis_id IN (SELECT (k.value ->> 'id')::uuid FROM jsonb_array_elements(v.readings) k)
                      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v.thread_reading_appearances) k
                                       WHERE (k.value ->> 'threadId')::uuid = b.thread_id AND (k.value ->> 'hypothesisId')::uuid = b.hypothesis_id)
                    ORDER BY b.thread_id, b.hypothesis_id, b.world_version DESC, b.binding_id) x),
         gated.readings,
         v.reading_relations, v.evidence_participations, v.materials, v.gaps, v.questions, v.question_appearances,
         gated.confidences
    FROM public.get_session_historical_projection_v1(p_session_id, p_tc) v
   CROSS JOIN LATERAL (
     WITH reliance AS MATERIALIZED (
       SELECT DISTINCT e.value ->> 'id' AS reading_id,
              coalesce((SELECT public.hypothesis_evidence_change_core_v1(
                                 h.user_id, h.id, h.supporting_evidence_ids, h.contradicting_evidence_ids, CURRENT_TIMESTAMP)
                          FROM public.hypotheses h
                         WHERE h.id = (e.value ->> 'id')::uuid AND h.user_id = caller
                           AND NOT (h.id = ANY (isr_barred_readings))), 'REVIEW_PENDING') AS change   -- ISR-01 (0263): a barred Reading withheld
         FROM jsonb_array_elements(v.readings) AS e(value)
     ), said AS MATERIALIZED (
       -- 0326 (A5): the person's own words in this conversation that a Reading rests on: its supporting evidence, the message that evidence was learned from, that
       -- message's part. A part on one of the Reading's own topics comes first. Derived when read; stored nowhere; words being forgotten are not quoted.
       SELECT p.value ->> 'hypothesisId' AS reading_id, a.emerging_focus_id, u.session_position,
              EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(p_session_id, p_tc) c
                        JOIN public.thread_reading_bindings b ON b.thread_id = c.thread_id AND b.hypothesis_id = (p.value ->> 'hypothesisId')::uuid AND b.user_id = caller
                       WHERE c.cu_id = u.id) AS on_topic
         FROM jsonb_array_elements(v.evidence_participations) p
        CROSS JOIN LATERAL cognition_private.memory_said_in_v1(caller, (p.value ->> 'memoryId')::uuid) o(turn_id)
         JOIN public.conversation_units u ON u.source_turn_id = o.turn_id AND u.session_id = p_session_id AND u.user_id = caller
                                         AND u.source_role = 'USER' AND u.session_position <= p_tc
         JOIN public.conversation_emerging_focus_attention_events a ON a.cu_id = u.id AND a.emerging_focus_id IS NOT NULL
        WHERE p.value ->> 'role' = 'SUPPORTING' AND NOT (p.value ->> 'hypothesisId')::uuid = ANY (r3_hidden_readings)
          AND NOT cognition_private.unit_withheld_v1(caller, u.id)
     ), words AS MATERIALIZED (
       SELECT w.reading_id, jsonb_agg(jsonb_build_object('emergingFocusId', w.emerging_focus_id, 'groundedAtSp', w.session_position)
                                      ORDER BY w.on_topic DESC, w.session_position) AS groundings
         FROM (SELECT DISTINCT ON (s.reading_id, s.emerging_focus_id) s.* FROM said s
                ORDER BY s.reading_id, s.emerging_focus_id, s.on_topic DESC, s.session_position) w
        GROUP BY w.reading_id
     )
     SELECT
       (SELECT coalesce(jsonb_agg(
                 CASE WHEN r.change = 'NONE'
                      THEN e.value || jsonb_build_object('evidenceChange', 'NONE')
                           || CASE WHEN e.value -> 'subjectGroundings' = '[]'::jsonb AND w.groundings IS NOT NULL
                                   THEN jsonb_build_object('subjectGroundings', w.groundings) ELSE '{}'::jsonb END /* 0326 (A5) */
                      ELSE e.value || jsonb_build_object(
                             'statement', NULL, 'assumptions', '[]'::jsonb, 'disconfirmingConditions', '[]'::jsonb,
                             'evidenceChange', r.change)
                 END ORDER BY e.ordinality), '[]'::jsonb)
          FROM jsonb_array_elements(v.readings) WITH ORDINALITY AS e(value, ordinality)
          JOIN reliance r ON r.reading_id = e.value ->> 'id'
          LEFT JOIN words w ON w.reading_id = e.value ->> 'id') AS readings,
       (SELECT coalesce(jsonb_agg(
                 CASE WHEN r.change = 'NONE' THEN c.value
                      ELSE c.value || jsonb_build_object('assumptions', '[]'::jsonb)
                 END ORDER BY c.ordinality), '[]'::jsonb)
          FROM jsonb_array_elements(v.confidences) WITH ORDINALITY AS c(value, ordinality)
          LEFT JOIN reliance r ON r.reading_id = c.value ->> 'targetReadingId') AS confidences
   ) gated;
END;
$function$;

--#### public.get_user_current_personal_world_v1()
CREATE OR REPLACE FUNCTION public.get_user_current_personal_world_v1()
 RETURNS TABLE(as_of timestamp with time zone, threads jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  RETURN QUERY
  SELECT CURRENT_TIMESTAMP AS as_of,
         (SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', t.id,
                   'home', jsonb_build_object('x', h.placement_x::text, 'y', h.placement_y::text),
                   'name',
                     CASE
                       WHEN cognition_private.owner_name_hidden_v1(caller, t.id) THEN jsonb_build_object('text', NULL, 'source', 'NONE') /* 0318 */
                       WHEN al.alias IS NOT NULL THEN jsonb_build_object('text', al.alias, 'source', 'USER_ALIAS')
                       WHEN qn.name_text IS NOT NULL THEN jsonb_build_object('text', qn.name_text, 'source', 'QANDEEL_NAME')
                       WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')
                       ELSE jsonb_build_object('text', NULL, 'source', 'NONE')
                     END,
                   'origin', CASE WHEN t.established_session_id IS NULL THEN 'null'::jsonb /* ISR-01 (0256) DEC-14 */
                                ELSE jsonb_build_object('sessionId', t.established_session_id, 'sp', t.established_sp) END
                 ) ORDER BY t.id), '[]'::jsonb)
            FROM public.conversation_threads t
            JOIN public.conversation_thread_homes h ON h.thread_id = t.id
            LEFT JOIN LATERAL (
              SELECT a.alias FROM public.conversation_thread_aliases a
               WHERE a.thread_id = t.id AND a.user_id = caller
               ORDER BY a.id DESC LIMIT 1
            ) al ON true
            -- INTEL-RECOVERY-01 (0210): QANDEEL's name for the topic (its establishing judgement), after the person's own alias.
            LEFT JOIN cognition_private.current_thread_names_v1() qn ON qn.thread_id = t.id AND qn.user_id = caller
                  AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', t.established_session_id)
            LEFT JOIN LATERAL (
              SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) AS wording
                FROM public.conversation_emerging_focuses f
                JOIN public.conversation_reference_resolutions r
                  ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
               WHERE f.id = t.grounding_emerging_focus_id
                 AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', t.established_session_id)
                 AND r.session_position <= t.established_sp
                 AND btrim(r.anchor_text) <> ''
               ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index
               LIMIT 1
            ) gw ON true
           WHERE t.user_id = caller
             -- ISR-01 (0236): the read fence of the owner's own view (the marks at read time).
             AND NOT (t.id = ANY (cognition_private.barred_ids_v1(caller, 'THREAD')))
             -- ISR-01 (0253, CA-01 item 5): a merged or retired topic is not drawn in the current world.
             AND cognition_private.thread_in_force_v1(caller, t.id, NULL, NULL)
         ) AS threads;
END;
$function$;

--#### public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)
CREATE OR REPLACE FUNCTION public.server_read_thread_relations_v1(p_user_id uuid, p_thread_ids uuid[], p_as_of_session_id uuid, p_as_of_sp integer)
 RETURNS TABLE(thread_id uuid, related_thread_id uuid, relation text, understood_session_id uuid, understood_sp integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
DECLARE
  v_at timestamptz;
  v_baseline bigint;
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL OR cardinality(p_thread_ids) > 256
     OR (p_as_of_session_id IS NULL) <> (p_as_of_sp IS NULL) OR p_as_of_sp < 1 THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF p_as_of_session_id IS NOT NULL THEN
    SELECT min(u.created_at) INTO v_at FROM public.conversation_units u
     WHERE u.session_id = p_as_of_session_id AND u.user_id = p_user_id AND u.session_position = p_as_of_sp;
    IF v_at IS NULL THEN RETURN; END IF;
    SELECT b.baseline_world_version INTO v_baseline FROM public.session_historical_baselines b
     WHERE b.session_id = p_as_of_session_id AND b.user_id = p_user_id;
    IF NOT FOUND THEN v_baseline := -1; END IF;
  END IF;
  RETURN QUERY
  SELECT latest.thread_id, latest.related_thread_id, latest.relation, latest.understood_session_id, latest.understood_sp
    FROM (SELECT DISTINCT ON (r.thread_id, r.related_thread_id) r.thread_id, r.related_thread_id, r.relation,
                 r.understood_session_id, r.understood_sp
            FROM public.conversation_thread_semantic_relations r
           WHERE r.user_id = p_user_id AND r.thread_id = ANY (p_thread_ids) AND r.related_thread_id = ANY (p_thread_ids)
             AND (p_as_of_session_id IS NULL
                  OR (r.anchor_world_version IS NULL
                      AND ((r.understood_session_id = p_as_of_session_id AND r.understood_sp <= p_as_of_sp)
                           OR (r.understood_session_id <> p_as_of_session_id AND r.created_at < v_at)))
                  OR (r.anchor_world_version IS NOT NULL
                      AND ((r.anchor_session_id = p_as_of_session_id AND r.anchor_session_position IS NOT NULL AND r.anchor_session_position <= p_as_of_sp)
                           OR r.anchor_world_version <= v_baseline)))
           ORDER BY r.thread_id, r.related_thread_id, r.anchor_world_version DESC NULLS LAST, r.id DESC) latest
   WHERE latest.relation <> 'NOT_RELATED'
     -- ISR-01 (0236): the read fence (the marks at read time; the owner's view and Replay read it, analysis is fenced at its start).
     AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', latest.thread_id)
     AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', latest.related_thread_id)
     AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', latest.understood_session_id)
   ORDER BY latest.thread_id, latest.related_thread_id;
END$function$;

--#### public.thread_relations_known_v1(uuid,uuid[],uuid,integer)
CREATE OR REPLACE FUNCTION public.thread_relations_known_v1(p_user_id uuid, p_thread_ids uuid[], p_as_of_session_id uuid, p_as_of_sp integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object('a', r.thread_id, 'b', r.related_thread_id, 'kind', r.relation)
                            ORDER BY r.thread_id, r.related_thread_id), '[]'::jsonb)
    FROM public.server_read_thread_relations_v1(
           p_user_id,
           ARRAY(SELECT DISTINCT x.id FROM unnest(p_thread_ids) AS x(id)
                  WHERE EXISTS (SELECT 1 FROM public.conversation_thread_semantic_relations s
                                 WHERE s.user_id = p_user_id AND (s.thread_id = x.id OR s.related_thread_id = x.id))),
           p_as_of_session_id, p_as_of_sp) r;
$function$;

--#### public.get_my_thread_relations_v1(uuid,integer)
CREATE OR REPLACE FUNCTION public.get_my_thread_relations_v1(p_session_id uuid, p_tc integer)
 RETURNS TABLE(relations jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  caller uuid := auth.uid();
  v_threads jsonb;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF (p_session_id IS NULL) <> (p_tc IS NULL) THEN
    RAISE EXCEPTION 'SESSION_POSITION_NOT_ADDRESSABLE' USING ERRCODE = '22023';
  END IF;
  IF p_session_id IS NULL THEN
    RETURN QUERY SELECT public.thread_relations_known_v1(caller,
      ARRAY(SELECT t.id FROM public.conversation_threads t JOIN public.conversation_thread_homes h ON h.thread_id = t.id
             WHERE t.user_id = caller), NULL, NULL);
    RETURN;
  END IF;
  -- ISR-01 (0266, QAN-BL-INTEL-25): a deleted conversation is refused like one that is not the caller's.
  IF cognition_private.subject_barred_v1(caller, 'SESSION', p_session_id) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  -- The projection's own authorization and position law (FORBIDDEN, coverage, SESSION_POSITION_NOT_ADDRESSABLE).
  SELECT p.threads INTO v_threads FROM public.get_session_historical_projection_v1(p_session_id, p_tc) p;
  RETURN QUERY SELECT public.thread_relations_known_v1(caller,
    ARRAY(SELECT (e.value ->> 'id')::uuid FROM jsonb_array_elements(coalesce(v_threads, '[]'::jsonb)) AS e(value)),
    p_session_id, p_tc);
END$function$;

--#### public.get_my_reading_words_v1(uuid,integer,uuid)
CREATE OR REPLACE FUNCTION public.get_my_reading_words_v1(p_session_id uuid, p_tc integer, p_reading_id uuid)
 RETURNS TABLE(session_id uuid, session_position integer, said text, said_at timestamp with time zone, this_conversation boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  caller uuid := auth.uid();
  v_facts uuid[];
  v_until timestamptz;
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF p_reading_id = ANY (cognition_private.owner_hidden_v1(caller, 'READING')) THEN RETURN; END IF;
  SELECT ARRAY(SELECT (e.value ->> 'memoryId')::uuid FROM jsonb_array_elements(m.evidence_participations) e
                WHERE (e.value ->> 'hypothesisId')::uuid = p_reading_id AND e.value ->> 'role' = 'SUPPORTING')
    INTO v_facts FROM public.get_session_historical_projection_v2(p_session_id, p_tc) m
   WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(m.readings) r WHERE (r.value ->> 'id')::uuid = p_reading_id AND r.value ->> 'evidenceChange' = 'NONE');
  IF v_facts IS NULL THEN RETURN; END IF;
  SELECT u.created_at INTO v_until FROM public.conversation_units u WHERE u.session_id = p_session_id AND u.user_id = caller AND u.session_position = p_tc;
  RETURN QUERY
  SELECT u.session_id, u.session_position, u.committed_text, t.created_at, u.session_id = p_session_id
    FROM (SELECT DISTINCT o.turn_id FROM unnest(v_facts) f(id) CROSS JOIN LATERAL cognition_private.memory_said_in_v1(caller, f.id) o(turn_id)) o
    JOIN public.conversation_turns t ON t.id = o.turn_id AND t.user_id = caller
    JOIN public.conversation_units u ON u.source_turn_id = t.id AND u.user_id = caller AND u.source_role = 'USER'
   WHERE CASE WHEN u.session_id = p_session_id THEN u.session_position <= p_tc ELSE u.created_at <= v_until END
     AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', u.session_id) AND NOT cognition_private.unit_withheld_v1(caller, u.id)
   ORDER BY t.created_at, u.session_id, u.session_position;
END$function$;
