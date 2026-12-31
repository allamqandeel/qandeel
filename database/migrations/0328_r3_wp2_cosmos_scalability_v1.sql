-- R3 WP2: COSMOS completion and integrated scalability. Approved by the Product Owner on 2026-12-31 with eight binding amendments
-- (docs/final-roadmap/ANDEEL_R3_WP2_CONTRACT_APPROVAL_AND_AMENDMENTS_PO_DECISION_2026-12-31.md). No provider call, no row changed or removed. Forward only.
--
-- 1. AM-01. A person's topics and their links have no total: the link read no longer refuses above 256 linked topics (the whole map failed with it).
-- 2. AM-02. The live map is read as a light index of every topic (place, name, links) with the knowledge of the regions asked for; every topic the
--    index names has its knowledge a region away, and what a region holds is given whole, with this conversation's own knowledge always beside it.
-- 3. AM-03, AM-07. The live map withholds what the person's own view withholds (0318): the name of a topic being forgotten, a Reading and a fact.
-- 4. The questions asked once for each topic are asked once for the person, and the history is found by its person.
-- Replay's authority (V1, its builds and digests) answers exactly as before: V1's own text is kept, now able to be asked for some Readings only.

-- 4. ---------------------------------------------------------------------------------------------------------------------------------------------------------
CREATE INDEX conversation_threads_user_idx ON public.conversation_threads (user_id);
CREATE INDEX historical_thread_availability_user_idx ON public.historical_thread_availability (user_id);
CREATE INDEX historical_reading_events_user_idx ON public.historical_reading_events (user_id);
CREATE INDEX historical_material_events_user_idx ON public.historical_material_events (user_id, memory_id);
CREATE INDEX historical_material_events_session_idx ON public.historical_material_events (session_id) WHERE session_id IS NOT NULL;
CREATE INDEX historical_evidence_participation_user_idx ON public.historical_evidence_participation_events (user_id);
CREATE INDEX historical_gap_events_user_idx ON public.historical_gap_events (user_id);
CREATE INDEX historical_question_events_user_idx ON public.historical_question_events (user_id);
CREATE INDEX historical_confidence_events_user_idx ON public.historical_confidence_events (user_id);
CREATE INDEX historical_reading_relation_events_user_idx ON public.historical_reading_relation_events (user_id);
CREATE INDEX information_gaps_user_idx ON public.information_gaps (user_id);
CREATE INDEX question_candidates_gap_idx ON public.question_candidates (user_id, information_gap_id);
CREATE INDEX thread_reading_bindings_thread_idx ON public.thread_reading_bindings (user_id, thread_id);
CREATE INDEX thread_reading_bindings_reading_idx ON public.thread_reading_bindings (hypothesis_id);

-- V1's text (0072, 0253, 0256), asked for every Reading (p_readings NULL) or for the named ones and what they rest on. --------------------------------------
CREATE OR REPLACE FUNCTION public.session_knowledge_at_v1(p_session_id uuid, p_tc integer, p_readings uuid[])
 RETURNS TABLE(session_id uuid, live_head integer, tc integer, sealed boolean, revision jsonb, moments jsonb, emerging_focuses jsonb, live_focus jsonb, threads jsonb, thread_reading_appearances jsonb, readings jsonb, reading_relations jsonb, evidence_participations jsonb, materials jsonb, gaps jsonb, questions jsonb, question_appearances jsonb, confidences jsonb)
 LANGUAGE plpgsql
 STABLE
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
  /* R3 WP2 (0328): the facts and matters the named Readings rest on, with this conversation's own; read only when p_readings names some. */
  v_memories uuid[];
  v_gaps uuid[];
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

  IF p_readings IS NOT NULL THEN
    v_memories := ARRAY(
      SELECT substring(e.evidence_id from 8)::uuid FROM public.historical_evidence_participation_events e WHERE e.hypothesis_id = ANY (p_readings) AND e.user_id = caller
      UNION SELECT m.memory_id FROM public.historical_material_events m WHERE m.user_id = caller AND m.session_id = p_session_id);
    v_gaps := ARRAY(
      SELECT g.id FROM public.information_gaps g WHERE g.user_id = caller AND g.related_hypothesis_ids && p_readings
      UNION SELECT e.information_gap_id FROM public.historical_gap_events e WHERE e.user_id = caller AND e.session_id = p_session_id);
  END IF;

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
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings))),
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
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings)))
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
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.memory_id = ANY (v_memories))),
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
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings))),
  latest AS (
    SELECT DISTINCT ON (k.hypothesis_id, k.evidence_id, k.evidence_role) k.hypothesis_id, k.evidence_id, k.evidence_role, k.event_kind
      FROM known k ORDER BY k.hypothesis_id, k.evidence_id, k.evidence_role, k.world_version DESC, k.reading_version DESC),
  known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings))),
  known_materials AS (
    SELECT DISTINCT e.memory_id FROM public.historical_material_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.memory_id = ANY (v_memories)))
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
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.information_gap_id = ANY (v_gaps))),
  created AS (SELECT DISTINCT k.information_gap_id FROM known k WHERE k.event_kind IN ('LEGACY_BASELINE', 'CREATED')),
  latest AS (
    SELECT DISTINCT ON (k.information_gap_id) k.information_gap_id, k.to_status, k.open_epoch, k.closure_reason
      FROM known k ORDER BY k.information_gap_id, k.world_version DESC, k.open_epoch DESC),
  known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings)))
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
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.question_candidate_id = ANY (ARRAY(SELECT q.id FROM public.question_candidates q WHERE q.user_id = caller AND q.information_gap_id = ANY (v_gaps))))),
  known_gaps AS (
    SELECT DISTINCT e.information_gap_id FROM public.historical_gap_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.information_gap_id = ANY (v_gaps))),
  known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings)))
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
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.information_gap_id = ANY (v_gaps))),
  known_readings AS (
    SELECT DISTINCT e.hypothesis_id FROM public.historical_reading_events e
     WHERE e.user_id = caller AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings)))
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
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings))),
  reading_events AS (
    SELECT e.* FROM public.historical_reading_events e
     WHERE e.user_id = caller
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings))),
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
       AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline) AND (p_readings IS NULL OR e.hypothesis_id = ANY (p_readings))),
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
   WHERE m.user_id = caller AND m.expires_at IS NOT NULL /* 0328: a fact with no end is never pending */ AND x.mapping = 'PENDING'
     AND EXISTS (SELECT 1 FROM public.historical_material_events e
                  WHERE e.memory_id = m.id AND e.event_kind IN ('LEGACY_BASELINE', 'CREATED')
                    AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc) OR e.world_version <= baseline));
  revision := jsonb_build_object('liveHead', lh, 'sameSpEventSequence', clock_sequence, 'worldVersion', world_now, 'pendingExpiries', pending_expiries);
  RETURN NEXT;
END;$function$;

CREATE OR REPLACE FUNCTION public.get_session_historical_projection_v1(p_session_id uuid, p_tc integer)
 RETURNS TABLE(session_id uuid, live_head integer, tc integer, sealed boolean, revision jsonb, moments jsonb, emerging_focuses jsonb, live_focus jsonb, threads jsonb, thread_reading_appearances jsonb, readings jsonb, reading_relations jsonb, evidence_participations jsonb, materials jsonb, gaps jsonb, questions jsonb, question_appearances jsonb, confidences jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT k.* FROM public.session_knowledge_at_v1(p_session_id, p_tc, NULL) k
$function$;

-- 2, 3. V2's text (0198 ... 0326). p_threads NULL: every topic's knowledge; otherwise the named topics', each whole. -----------------------------------------
CREATE OR REPLACE FUNCTION public.live_map_at_v1(p_session_id uuid, p_tc integer, p_readings uuid[], p_threads uuid[])
 RETURNS TABLE(session_id uuid, live_head integer, tc integer, sealed boolean, revision jsonb, moments jsonb, emerging_focuses jsonb, live_focus jsonb, threads jsonb, thread_reading_appearances jsonb, readings jsonb, reading_relations jsonb, evidence_participations jsonb, materials jsonb, gaps jsonb, questions jsonb, question_appearances jsonb, confidences jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  caller uuid := auth.uid();
  -- ISR-01 (0263, QAN-BL-INTEL-25): the person's barred topics and Readings, once (0259's one relation).
  isr_barred_threads uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'THREAD');
  isr_barred_readings uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'READING');
  -- 0326: also what a forgetting that is not finished could still reach: neither placed from elsewhere nor given words.
  r3_hidden_readings uuid[] := cognition_private.owner_hidden_v1(auth.uid(), 'READING');
  -- R3 WP2 (0328): asked once for the person instead of once for each of thousands of topics; and what is being forgotten keeps neither its name nor its words here either.
  r3_hidden_memories uuid[] := cognition_private.owner_hidden_v1(auth.uid(), 'MEMORY');
  r3_barred_sessions uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'SESSION');
  r3_forgetting boolean := cognition_private.forgetting_confirmed_v1(auth.uid());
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
                         WHEN r3_forgetting AND cognition_private.owner_name_hidden_v1(caller, t.id) THEN jsonb_build_object('text', NULL, 'source', 'NONE') /* 0328 */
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
         (SELECT coalesce(jsonb_agg(a.value ORDER BY a.ordinality), '[]'::jsonb) FROM jsonb_array_elements(v.thread_reading_appearances) WITH ORDINALITY a
           WHERE p_threads IS NULL OR (a.value ->> 'threadId')::uuid = ANY (p_threads)) || (
           SELECT coalesce(jsonb_agg(jsonb_build_object('bindingId', x.binding_id, 'threadId', x.thread_id, 'hypothesisId', x.hypothesis_id, 'boundSp', 1, 'current', true)
                                     ORDER BY x.world_version, x.binding_id), '[]'::jsonb)
             FROM (SELECT DISTINCT ON (b.thread_id, b.hypothesis_id) b.binding_id, b.thread_id, b.hypothesis_id, b.world_version
                     FROM public.session_historical_baselines s
                     JOIN public.thread_reading_bindings b ON b.user_id = s.user_id AND b.world_version <= s.baseline_world_version AND b.session_id <> s.session_id
                    WHERE s.session_id = p_session_id AND s.user_id = caller AND b.unbound_sp IS NULL
                      AND NOT b.thread_id = ANY (isr_barred_threads) AND NOT b.hypothesis_id = ANY (r3_hidden_readings)
                      AND NOT b.session_id = ANY (r3_barred_sessions) /* 0328 */
                      AND (p_threads IS NULL OR b.thread_id = ANY (p_threads)) /* 0328: a topic is given whole or not at all */
                      AND b.thread_id IN (SELECT (k.value ->> 'id')::uuid FROM jsonb_array_elements(v.threads) k)
                      AND b.hypothesis_id IN (SELECT (k.value ->> 'id')::uuid FROM jsonb_array_elements(v.readings) k)
                      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v.thread_reading_appearances) k
                                       WHERE (k.value ->> 'threadId')::uuid = b.thread_id AND (k.value ->> 'hypothesisId')::uuid = b.hypothesis_id)
                    ORDER BY b.thread_id, b.hypothesis_id, b.world_version DESC, b.binding_id) x),
         gated.readings,
         v.reading_relations,
         (SELECT coalesce(jsonb_agg(p.value ORDER BY p.ordinality), '[]'::jsonb) FROM jsonb_array_elements(v.evidence_participations) WITH ORDINALITY p
           WHERE NOT (p.value ->> 'memoryId')::uuid = ANY (r3_hidden_memories)), /* 0328 */
         (SELECT coalesce(jsonb_agg(m.value ORDER BY m.ordinality), '[]'::jsonb) FROM jsonb_array_elements(v.materials) WITH ORDINALITY m
           WHERE NOT (m.value ->> 'id')::uuid = ANY (r3_hidden_memories)), /* 0328 */
         v.gaps, v.questions, v.question_appearances,
         gated.confidences
    FROM public.session_knowledge_at_v1(p_session_id, p_tc, p_readings) v
   CROSS JOIN LATERAL (
     WITH reliance AS MATERIALIZED (
       SELECT DISTINCT e.value ->> 'id' AS reading_id,
              coalesce((SELECT CASE WHEN x.change = 'NONE' AND h.id = ANY (r3_hidden_readings) THEN 'REVIEW_PENDING' ELSE x.change END /* 0328: hidden from its owner's view, hidden here */
                          FROM public.hypotheses h
                         CROSS JOIN LATERAL (SELECT public.hypothesis_evidence_change_core_v1(h.user_id, h.id, h.supporting_evidence_ids, h.contradicting_evidence_ids, CURRENT_TIMESTAMP) AS change) x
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

CREATE OR REPLACE FUNCTION public.get_session_historical_projection_v2(p_session_id uuid, p_tc integer)
 RETURNS TABLE(session_id uuid, live_head integer, tc integer, sealed boolean, revision jsonb, moments jsonb, emerging_focuses jsonb, live_focus jsonb, threads jsonb, thread_reading_appearances jsonb, readings jsonb, reading_relations jsonb, evidence_participations jsonb, materials jsonb, gaps jsonb, questions jsonb, question_appearances jsonb, confidences jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT k.* FROM public.live_map_at_v1(p_session_id, p_tc, NULL, NULL) k
$function$;

CREATE FUNCTION public.get_session_live_map_v1(p_session_id uuid, p_tc integer, p_regions jsonb, p_reading_id uuid DEFAULT NULL)
 RETURNS TABLE(session_id uuid, live_head integer, tc integer, sealed boolean, revision jsonb, moments jsonb, emerging_focuses jsonb, live_focus jsonb, threads jsonb, thread_reading_appearances jsonb, readings jsonb, reading_relations jsonb, evidence_participations jsonb, materials jsonb, gaps jsonb, questions jsonb, question_appearances jsonb, confidences jsonb, detail_thread_ids jsonb, recent_thread_ids jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  caller uuid := auth.uid();
  v_threads uuid[] := '{}';
  v_readings uuid[] := '{}';
  v_own uuid[];
  v_recent uuid[];
BEGIN
  -- p_regions NULL: the light index alone. Otherwise up to eight rectangles [min x, min y, max x, max y] in canonical world units (exact integers as text).
  IF p_regions IS NOT NULL AND (jsonb_typeof(p_regions) <> 'array' OR jsonb_array_length(p_regions) > 8
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_regions) r(value)
                 WHERE CASE WHEN jsonb_typeof(r.value) = 'array' AND jsonb_array_length(r.value) = 4
                            THEN EXISTS (SELECT 1 FROM jsonb_array_elements(r.value) c(value) WHERE jsonb_typeof(c.value) <> 'string' OR c.value #>> '{}' !~ '^-?[0-9]{1,18}$')
                            ELSE true END)) THEN
    RAISE EXCEPTION 'LIVE_MAP_REGION_INVALID' USING ERRCODE = '22023';
  END IF;
  -- The topics spoken of last, this conversation's first: where the phone opens the map, and what it prepares first (AM-02).
  v_recent := ARRAY(
    SELECT b.thread_id FROM public.conversation_threads t JOIN public.conversation_thread_focus_bindings b ON b.thread_id = t.id AND b.user_id = caller
     WHERE t.user_id = caller GROUP BY b.thread_id ORDER BY bool_or(b.session_id = p_session_id) DESC, max(b.created_at) DESC, b.thread_id LIMIT 8);
  IF p_regions IS NOT NULL THEN
    IF (SELECT count(*) FROM (SELECT 1 FROM public.conversation_threads t WHERE t.user_id = caller LIMIT 257) few) <= 256 THEN
      -- A world this size is given whole, exactly as V2 gives it.
      v_threads := NULL; v_readings := NULL;
    ELSE
      -- This conversation's own knowledge: the Readings it formed, changed, placed, grounded or asked about, and the one the person holds open.
      v_own := ARRAY(
        SELECT e.hypothesis_id FROM public.historical_reading_events e WHERE e.session_id = p_session_id AND e.user_id = caller
        UNION SELECT b.hypothesis_id FROM public.thread_reading_bindings b WHERE b.session_id = p_session_id AND b.user_id = caller
        UNION SELECT g.hypothesis_id FROM public.hypothesis_subject_groundings g WHERE g.session_id = p_session_id AND g.user_id = caller
        UNION SELECT q.hypothesis_id FROM public.formal_question_turn_bindings q WHERE q.session_id = p_session_id AND q.user_id = caller
        UNION SELECT h.id FROM public.hypotheses h WHERE h.id = p_reading_id AND h.user_id = caller);
      v_threads := ARRAY(
        SELECT h.thread_id FROM jsonb_array_elements(p_regions) r(value)
          JOIN public.conversation_thread_homes h ON h.user_id = caller AND h.placement_x BETWEEN (r.value ->> 0)::bigint AND (r.value ->> 2)::bigint
                                                 AND h.placement_y BETWEEN (r.value ->> 1)::bigint AND (r.value ->> 3)::bigint
        UNION SELECT unnest(v_recent)
        UNION SELECT t.id FROM public.conversation_threads t WHERE t.user_id = caller AND t.established_session_id = p_session_id
        UNION SELECT f.thread_id FROM public.conversation_thread_focus_bindings f WHERE f.session_id = p_session_id AND f.user_id = caller
        UNION SELECT b.thread_id FROM public.thread_reading_bindings b WHERE b.hypothesis_id = ANY (v_own) AND b.user_id = caller);
      v_readings := ARRAY(SELECT DISTINCT b.hypothesis_id FROM public.thread_reading_bindings b WHERE b.user_id = caller AND b.thread_id = ANY (v_threads));
      -- A Reading related to one of these is drawn tied to it, however far: its topics come too, each whole.
      v_threads := ARRAY(
        SELECT unnest(v_threads)
        UNION SELECT b.thread_id FROM public.historical_reading_relation_events e
          JOIN public.thread_reading_bindings b ON b.hypothesis_id IN (e.hypothesis_a, e.hypothesis_b) AND b.user_id = caller
         WHERE e.user_id = caller AND (e.hypothesis_a = ANY (v_readings) OR e.hypothesis_b = ANY (v_readings)));
      v_readings := ARRAY(
        SELECT b.hypothesis_id FROM public.thread_reading_bindings b WHERE b.user_id = caller AND b.thread_id = ANY (v_threads)
        UNION SELECT unnest(v_own)
        -- A Reading no topic holds has no region: it is always given.
        UNION SELECT h.id FROM public.hypotheses h WHERE h.user_id = caller AND NOT EXISTS (SELECT 1 FROM public.thread_reading_bindings b WHERE b.hypothesis_id = h.id));
    END IF;
  END IF;
  RETURN QUERY SELECT k.*, CASE WHEN v_threads IS NOT NULL THEN to_jsonb(v_threads) END, to_jsonb(v_recent) FROM public.live_map_at_v1(p_session_id, p_tc, v_readings, v_threads) k;
END$function$;

-- 1. ---------------------------------------------------------------------------------------------------------------------------------------------------------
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
  v_barred_threads uuid[] := cognition_private.barred_ids_v1(p_user_id, 'THREAD'); /* 0328: asked once */
  v_barred_sessions uuid[] := cognition_private.barred_ids_v1(p_user_id, 'SESSION');
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL /* 0328: a person's topics have no total */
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
  -- 0328: a relation corrected since (0242's ledger: the person, or ANDEEL's own review) had no reader here, so the map kept the relation it corrected. The latest
  -- correction in view answers for its pair unless the pair was understood again after it; the person's own always answers.
  WITH corrected AS (
    SELECT DISTINCT ON (least(c.thread_id, c.related_thread_id), greatest(c.thread_id, c.related_thread_id))
           least(c.thread_id, c.related_thread_id) AS a, greatest(c.thread_id, c.related_thread_id) AS b,
           CASE WHEN c.thread_id < c.related_thread_id THEN c.relation WHEN c.relation = 'PART_OF' THEN 'CONTAINS' WHEN c.relation = 'CONTAINS' THEN 'PART_OF' ELSE c.relation END AS relation,
           c.anchor_session_id AS at_session, c.anchor_sp AS at_sp, c.committed_at, c.author
      FROM cognition_private.understanding_revisions c
     WHERE c.user_id = p_user_id AND c.revision_kind = 'RELATION' AND c.thread_id = ANY (p_thread_ids) AND c.related_thread_id = ANY (p_thread_ids)
       AND cognition_private.revision_in_view_v1(c.id, p_as_of_session_id, p_as_of_sp)
     ORDER BY 1, 2, (c.author = 'PERSON') DESC, c.seq DESC)
  SELECT latest.thread_id, latest.related_thread_id, latest.relation, latest.understood_session_id, latest.understood_sp
    FROM (SELECT coalesce(c.a, u.thread_id) AS thread_id, coalesce(c.b, u.related_thread_id) AS related_thread_id, CASE WHEN x.corrected THEN c.relation ELSE u.relation END AS relation,
                 CASE WHEN x.corrected THEN c.at_session ELSE u.understood_session_id END AS understood_session_id, CASE WHEN x.corrected THEN c.at_sp ELSE u.understood_sp END AS understood_sp
            FROM (SELECT DISTINCT ON (r.thread_id, r.related_thread_id) r.thread_id, r.related_thread_id, r.relation,
                 r.understood_session_id, r.understood_sp, r.created_at
            FROM public.conversation_thread_semantic_relations r
           WHERE r.user_id = p_user_id AND r.thread_id = ANY (p_thread_ids) AND r.related_thread_id = ANY (p_thread_ids)
             AND (p_as_of_session_id IS NULL
                  OR (r.anchor_world_version IS NULL
                      AND ((r.understood_session_id = p_as_of_session_id AND r.understood_sp <= p_as_of_sp)
                           OR (r.understood_session_id <> p_as_of_session_id AND r.created_at < v_at)))
                  OR (r.anchor_world_version IS NOT NULL
                      AND ((r.anchor_session_id = p_as_of_session_id AND r.anchor_session_position IS NOT NULL AND r.anchor_session_position <= p_as_of_sp)
                           OR r.anchor_world_version <= v_baseline)))
           ORDER BY r.thread_id, r.related_thread_id, r.anchor_world_version DESC NULLS LAST, r.id DESC) u
            FULL JOIN corrected c ON c.a = u.thread_id AND c.b = u.related_thread_id
           CROSS JOIN LATERAL (SELECT c.a IS NOT NULL AND (u.thread_id IS NULL OR c.author = 'PERSON' OR c.committed_at >= u.created_at) AS corrected) x) latest
   WHERE latest.relation <> 'NOT_RELATED'
     -- ISR-01 (0236): the read fence (the marks at read time; the owner's view and Replay read it, analysis is fenced at its start).
     AND NOT latest.thread_id = ANY (v_barred_threads)
     AND NOT latest.related_thread_id = ANY (v_barred_threads)
     AND NOT coalesce(latest.understood_session_id = ANY (v_barred_sessions), false)
   ORDER BY latest.thread_id, latest.related_thread_id;
END$function$;

CREATE OR REPLACE FUNCTION public.thread_relations_known_v1(p_user_id uuid, p_thread_ids uuid[], p_as_of_session_id uuid, p_as_of_sp integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  -- 0328: a topic related by a correction alone is asked about too.
  SELECT coalesce(jsonb_agg(jsonb_build_object('a', r.thread_id, 'b', r.related_thread_id, 'kind', r.relation)
                            ORDER BY r.thread_id, r.related_thread_id), '[]'::jsonb)
    FROM public.server_read_thread_relations_v1(
           p_user_id,
           ARRAY(SELECT x.id FROM unnest(p_thread_ids) AS x(id)
                 INTERSECT
                 (SELECT s.thread_id FROM public.conversation_thread_semantic_relations s WHERE s.user_id = p_user_id
                  UNION SELECT s.related_thread_id FROM public.conversation_thread_semantic_relations s WHERE s.user_id = p_user_id
                  UNION SELECT c.thread_id FROM cognition_private.understanding_revisions c WHERE c.user_id = p_user_id AND c.revision_kind = 'RELATION'
                  UNION SELECT c.related_thread_id FROM cognition_private.understanding_revisions c WHERE c.user_id = p_user_id AND c.revision_kind = 'RELATION')),
           p_as_of_session_id, p_as_of_sp) r;
$function$;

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
             WHERE t.user_id = caller
               /* 0328: a merged or retired topic is not drawn in the current world, so nothing is linked to it there (one such link refused the whole map) */
               AND (NOT t.id = ANY (ARRAY(SELECT r.thread_id FROM cognition_private.understanding_revisions r WHERE r.user_id = caller AND r.revision_kind IN ('MERGE', 'RETIREMENT', 'REINSTATEMENT')))
                    OR cognition_private.thread_in_force_v1(caller, t.id, NULL, NULL))), NULL, NULL);
    RETURN;
  END IF;
  -- ISR-01 (0266, QAN-BL-INTEL-25): a deleted conversation is refused like one that is not the caller's.
  IF cognition_private.subject_barred_v1(caller, 'SESSION', p_session_id) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  -- The projection's own authorization and position law (FORBIDDEN, coverage, SESSION_POSITION_NOT_ADDRESSABLE).
  SELECT p.threads INTO v_threads FROM public.session_knowledge_at_v1(p_session_id, p_tc, '{}'::uuid[]) p /* 0328: the topics alone */;
  RETURN QUERY SELECT public.thread_relations_known_v1(caller,
    ARRAY(SELECT (e.value ->> 'id')::uuid FROM jsonb_array_elements(coalesce(v_threads, '[]'::jsonb)) AS e(value)),
    p_session_id, p_tc);
END$function$;

-- 3, 4. "All my topics".
CREATE OR REPLACE FUNCTION public.get_user_current_personal_world_v1()
 RETURNS TABLE(as_of timestamp with time zone, threads jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  caller uuid := auth.uid();
  -- R3 WP2 (0328): asked once for the person instead of once for each of thousands of topics.
  v_barred_threads uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'THREAD');
  v_barred_sessions uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'SESSION');
  v_forgetting boolean := cognition_private.forgetting_confirmed_v1(auth.uid());
  v_revised uuid[] := ARRAY(SELECT DISTINCT r.thread_id FROM cognition_private.understanding_revisions r
                             WHERE r.user_id = auth.uid() AND r.revision_kind IN ('MERGE', 'RETIREMENT', 'REINSTATEMENT'));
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
                       WHEN v_forgetting AND cognition_private.owner_name_hidden_v1(caller, t.id) THEN jsonb_build_object('text', NULL, 'source', 'NONE') /* 0318 */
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
                  AND NOT coalesce(t.established_session_id = ANY (v_barred_sessions), false)
            LEFT JOIN LATERAL (
              SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) AS wording
                FROM public.conversation_emerging_focuses f
                JOIN public.conversation_reference_resolutions r
                  ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
               WHERE f.id = t.grounding_emerging_focus_id
                 AND NOT coalesce(t.established_session_id = ANY (v_barred_sessions), false)
                 AND r.session_position <= t.established_sp
                 AND btrim(r.anchor_text) <> ''
               ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index
               LIMIT 1
            ) gw ON true
           WHERE t.user_id = caller
             -- ISR-01 (0236): the read fence of the owner's own view (the marks at read time).
             AND NOT t.id = ANY (v_barred_threads)
             -- ISR-01 (0253, CA-01 item 5): a merged or retired topic is not drawn in the current world.
             AND (NOT t.id = ANY (v_revised) OR cognition_private.thread_in_force_v1(caller, t.id, NULL, NULL))
         ) AS threads;
END;
$function$;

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
    INTO v_facts FROM public.live_map_at_v1(p_session_id, p_tc, ARRAY[p_reading_id], '{}'::uuid[]) m /* 0328: this Reading alone */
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

DO $$
DECLARE f text; r text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.session_knowledge_at_v1(uuid,integer,uuid[])', 'public.live_map_at_v1(uuid,integer,uuid[],uuid[])', 'public.get_session_live_map_v1(uuid,integer,jsonb,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
  GRANT EXECUTE ON FUNCTION public.get_session_live_map_v1(uuid, integer, jsonb, uuid) TO authenticated;
END$$;

-- 7. ---------------------------------------------------------------------------------------------------------------------------------------------------------
-- A Shared World's field is every place its reader may see now, however many. It was the OLDEST 400: in a longer World the newer places were
-- never drawn. The rule of who sees what (0148, 0175) is unchanged; only the cut is gone. One answer in one row, so no reader's page size can
-- cut it again. A server that does not know it yet keeps the read it knows, with the count it expects.
-- Two things made it too slow to be read whole (measured: 400 places 3.8 s, 1,000 10 s, 5,000 48 s): a person's name was planned anew for every
-- place, and every place's sources were looked for one by one among everything visible. Both say exactly what they said.
CREATE OR REPLACE FUNCTION shared_private.shared_person_name_v1(p_world_id uuid, p_subject_user_id uuid, p_viewer_user_id uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RETURN (
  SELECT CASE
           WHEN w.birth_basis = 'ACCEPTED_INVITATION' THEN
             (SELECT u.name FROM public.users u WHERE u.id = p_subject_user_id)
           ELSE
             (SELECT hs.presented_first_name
                FROM public.introduction_records r
                JOIN public.shared_world_matching_birth_events b
                  ON b.world_id = r.world_id AND b.introduction_record_id = r.id AND b.match_commit_id = r.match_commit_id
                JOIN public.matching_match_commits c
                  ON c.id = r.match_commit_id AND c.world_id = r.world_id AND c.introduction_record_id = r.id
                JOIN public.matching_match_handoff_package_versions pv
                  ON pv.id = c.handoff_package_version_id AND pv.match_commit_id = c.id AND pv.introduction_record_id = r.id
                 AND pv.world_id = r.world_id AND pv.proposal_id = c.proposal_id
                JOIN public.matching_match_handoff_subjects hs
                  ON hs.package_version_id = pv.id AND hs.proposal_id = pv.proposal_id
               WHERE r.world_id = w.id
                 AND hs.subject_user_id = p_subject_user_id
                 AND hs.presented_to_user_id = p_viewer_user_id
                 AND ((r.lower_user_id = p_subject_user_id AND r.higher_user_id = p_viewer_user_id)
                   OR (r.higher_user_id = p_subject_user_id AND r.lower_user_id = p_viewer_user_id)))
         END
    FROM public.shared_worlds w
   WHERE w.id = p_world_id
  );
END$$;

CREATE OR REPLACE FUNCTION shared_semantic_private.visible_places_v1(p_world_id uuid, p_user uuid)
RETURNS TABLE (material_id uuid, meaning text, established_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RETURN QUERY
    WITH visible AS MATERIALIZED (
      SELECT r.material_id, r.text_body, r.established_at
        FROM public.resolve_shared_world_material_v1(p_world_id, p_user) r
    ), sources AS MATERIALIZED (
      SELECT d.target_material_id, bool_and(s.material_id IS NOT NULL) AS every_source_seen
        FROM shared_semantic_private.semantic_places p
        JOIN public.shared_world_material_dependencies d ON d.target_material_id = p.material_id AND d.dependency_kind = 'MATERIAL_DEPENDENCY'
        LEFT JOIN visible s ON s.material_id = d.source_material_id
       WHERE p.world_id = p_world_id
       GROUP BY d.target_material_id
    )
    SELECT p.material_id, v.text_body, v.established_at
      FROM shared_semantic_private.semantic_places p
      JOIN visible v ON v.material_id = p.material_id
      JOIN sources x ON x.target_material_id = p.material_id AND x.every_source_seen
     WHERE p.world_id = p_world_id AND v.text_body IS NOT NULL;
END$$;

CREATE OR REPLACE FUNCTION shared_semantic_private.list_own_shared_semantic_field_v2(p_world_id uuid, p_locale text)
RETURNS TABLE (place_id uuid, world_x text, world_y text, meaning text, semantic_region text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'SHARED_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_world_id IS NULL OR (p_locale IS NOT NULL AND p_locale NOT IN ('ar', 'en')) THEN
    RAISE EXCEPTION 'SHARED_SEMANTIC_READ_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT shared_semantic_private.is_current_member_v1(p_world_id, v_user) THEN
    RETURN;
  END IF;
  RETURN QUERY
    WITH x AS MATERIALIZED (
            SELECT p.material_id, p.world_x::text AS world_x, p.world_y::text AS world_y, p.semantic_region, p.committed_at,
                   shared_semantic_private.safe_meaning_v1(p.material_id, v_user, p_locale) AS meaning
              FROM shared_semantic_private.visible_places_v2(p_world_id, v_user) v
              JOIN shared_semantic_private.semantic_places p ON p.material_id = v.material_id)
    SELECT x.material_id, x.world_x, x.world_y, x.meaning, x.semantic_region
      FROM x
     WHERE x.meaning IS NOT NULL
     ORDER BY x.committed_at, x.material_id;
END$$;

CREATE OR REPLACE FUNCTION public.list_own_shared_semantic_field_v2(p_world_id uuid, p_locale text)
RETURNS TABLE (place_id uuid, world_x text, world_y text, meaning text, semantic_region text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.place_id, r.world_x, r.world_y, r.meaning, r.semantic_region
    FROM shared_semantic_private.list_own_shared_semantic_field_v2(p_world_id, p_locale) WITH ORDINALITY r(place_id, world_x, world_y, meaning, semantic_region, n)
   ORDER BY r.n LIMIT 400;
$$;

CREATE FUNCTION public.list_own_shared_semantic_field_v3(p_world_id uuid, p_locale text)
RETURNS TABLE (places jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('place_id', r.place_id, 'world_x', r.world_x, 'world_y', r.world_y, 'meaning', r.meaning, 'semantic_region', r.semantic_region) ORDER BY r.n), '[]'::jsonb)
    FROM shared_semantic_private.list_own_shared_semantic_field_v2(p_world_id, p_locale) WITH ORDINALITY r(place_id, world_x, world_y, meaning, semantic_region, n);
$$;
ALTER FUNCTION public.list_own_shared_semantic_field_v3(uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_own_shared_semantic_field_v3(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_own_shared_semantic_field_v3(uuid, text) TO authenticated;
