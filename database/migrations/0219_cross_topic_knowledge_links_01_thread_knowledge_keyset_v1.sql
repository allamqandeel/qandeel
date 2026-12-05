-- =====================================================================================================================
-- 0219 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6), CP-2: D-CTKL-14 (the Product Owner, 2026-12-04: "CP-2, with
-- the E-C client integration") - the topic knowledge read pages completely under changing knowledge.
--
-- The demonstrated gap (record §7 item 9; §11.4 H4): get_my_thread_knowledge_v1 (0213 §5) pages the Readings of one topic
-- by OFFSET over "most recently revised first". A Reading formed (or revised) between two pages moves to the front and
-- shifts every later offset by one: the walk reads one Reading twice, misses one, and never sees the fresh one.
--
-- The smallest correction (the record's own words): a KEYSET cursor over a formation-stable order, beside the offset.
--
--   1. THE ORDER. A Reading's place in a topic is its FORMATION KEY in that topic: (the World Semantic Clock revision at
--      which the Reading was FIRST bound to this topic, then the Reading's id). The revision is the binding row's
--      world_version - stamped from the capture context (0072 §7.2: the person's World Semantic Clock, +1 per capturing
--      transaction, row-locked until COMMIT, so revisions are commit-ordered per person; 0213 §7b refuses a recorder
--      write at any other coordinate) - and the minimum is taken over EVERY binding row of the pair, current or unbound.
--      A binding row is immutable but for its one unbind transition and is never deleted (0072 guard), so a Reading's
--      key never changes once it exists: revising a Reading, unbinding one of its appearances or binding it again in
--      another conversation moves nothing. Anything that enters the topic after a page was read - a Reading formed, or an
--      older Reading newly bound to this topic - commits with a revision above every revision that page could see, so it
--      lands AFTER the cursor. Nothing already seen shifts; a Reading that leaves the topic (unbound everywhere) simply
--      stops answering. So a walk is complete: no duplicate, no miss, and what formed during the walk is read at its end.
--      (A Reading wholly unbound and later re-bound keeps its first key: if the walk had passed it, this walk does not
--      read it again - it never shifts anything either.)
--   2. THE CURSOR. `next_after` is the formation key of the page's last Reading, as an opaque text, when a Reading follows
--      it in the topic; NULL on the last page. Encoding (version 1): 'k1.' || <revision, decimal, no sign, no leading
--      zero, at most 18 digits> || '.' || <the Reading id, canonical lowercase uuid text>; e.g.
--      'k1.42.3e7a2b1c-5d4e-4f6a-9b8c-1d2e3f4a5b6c'. The client passes it back unchanged as `p_after`; anything that is not
--      exactly this shape is refused (22023 THREAD_KNOWLEDGE_REQUEST_INVALID). A key carries only the caller's own clock
--      revision and a Reading id the caller already holds; a key from another topic only positions the walk.
--   3. THE READ v2. get_my_thread_knowledge_v2(thread, limit, offset, after) = v1 with ONE order and ONE more column:
--        - the same ownership (the caller's own topic with a Home; unknown and another person's topic alike FORBIDDEN),
--          the same bounds (limit 1..64, default 32; offset >= 0), the same row shape plus `next_after text`;
--        - `p_after` (the keyset form) or `p_offset` (the offset form), never both (22023); neither is the first page;
--        - both forms walk the formation order (oldest first), so an offset page also answers `next_after` and a client
--          may continue any page by its cursor; the offset form remains incomplete under unbinding, the keyset form not;
--        - `reading_count` stays the whole current set, `as_of` stays the read's instant; no permanent cap.
--      No new table, no derived meaning, no reordering by the API: the body is v1's (0213 §5) with only the page order,
--      the cursor predicate and the cursor column changed.
--   4. RETIREMENT. v1 leaves every role (one read path, the supersession discipline of 0214 / 0215); its body stays, and
--      0213's verifier keeps proving it as its owner under the person's own claims.
--
-- Forward-only. Migrations 0001-0218 are byte-unchanged.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE READ v2: the caller's accumulated present-tense knowledge of ONE topic, paged by offset or by formation keyset.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.get_my_thread_knowledge_v2(p_thread_id uuid, p_limit integer DEFAULT 32, p_offset integer DEFAULT NULL, p_after text DEFAULT NULL)
RETURNS TABLE (as_of timestamptz, thread jsonb, sessions jsonb, relations jsonb, reading_count integer, readings jsonb, next_after text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  caller uuid := auth.uid();
  v_thread public.conversation_threads;
  v_after_version bigint := NULL;
  v_after_id uuid := NULL;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF p_thread_id IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 64 OR p_offset < 0
     OR (p_offset IS NOT NULL AND p_after IS NOT NULL)
     OR (p_after IS NOT NULL AND p_after !~ '^k1\.[1-9][0-9]{0,17}\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') THEN
    RAISE EXCEPTION 'THREAD_KNOWLEDGE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF p_after IS NOT NULL THEN
    v_after_version := split_part(p_after, '.', 2)::bigint;
    v_after_id := split_part(p_after, '.', 3)::uuid;
  END IF;
  -- The caller's own topic with a Home (the Personal World's set); an unknown and another person's answer alike.
  SELECT t.* INTO v_thread FROM public.conversation_threads t
    JOIN public.conversation_thread_homes h ON h.thread_id = t.id
   WHERE t.id = p_thread_id AND t.user_id = caller;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH current_bindings AS MATERIALIZED (
    SELECT b.hypothesis_id, b.session_id, b.bound_sp,
           public.historical_session_position_wall_time_v1(b.session_id, b.bound_sp) AS bound_at
      FROM public.thread_reading_bindings b
     WHERE b.thread_id = v_thread.id AND b.user_id = caller AND b.unbound_sp IS NULL
  ), formation AS MATERIALIZED (
    -- D-CTKL-14: the formation key - the first revision at which the Reading was bound to this topic, over every binding
    -- row of the pair (current or unbound: immutable rows, never deleted), so the key never changes once it exists.
    SELECT b.hypothesis_id AS id, min(b.world_version) AS formed_version
      FROM public.thread_reading_bindings b
     WHERE b.thread_id = v_thread.id AND b.user_id = caller
     GROUP BY b.hypothesis_id
  ), reading_order AS MATERIALIZED (
    -- The current set (v1's: a Reading of the caller with a current binding to this topic), each with its formation key.
    SELECT h.id, f.formed_version
      FROM public.hypotheses h
      JOIN formation f ON f.id = h.id
     WHERE h.user_id = caller AND EXISTS (SELECT 1 FROM current_bindings cb WHERE cb.hypothesis_id = h.id)
  ), window_rows AS MATERIALIZED (
    -- One more than the page, to know whether a Reading follows it; numbered after the offset / the cursor.
    SELECT w.id, w.formed_version, row_number() OVER (ORDER BY w.formed_version, w.id) AS ordinal
      FROM (SELECT ro.id, ro.formed_version FROM reading_order ro
             WHERE v_after_id IS NULL OR (ro.formed_version, ro.id) > (v_after_version, v_after_id)
             ORDER BY ro.formed_version, ro.id
            OFFSET coalesce(p_offset, 0) LIMIT p_limit + 1) w
  ), page AS MATERIALIZED (
    SELECT wr.id, wr.ordinal FROM window_rows wr WHERE wr.ordinal <= p_limit
  ), reliance AS MATERIALIZED (
    SELECT h.id AS reading_id,
           public.hypothesis_evidence_change_core_v1(h.user_id, h.id, h.supporting_evidence_ids, h.contradicting_evidence_ids, CURRENT_TIMESTAMP) AS change
      FROM public.hypotheses h JOIN page p ON p.id = h.id
     WHERE h.user_id = caller
  ), session_rows AS (
    SELECT cb.session_id, min(cb.bound_sp) AS first_sp, max(cb.bound_sp) AS last_sp, min(cb.bound_at) AS first_at, s.created_at
      FROM current_bindings cb JOIN public.conversation_sessions s ON s.id = cb.session_id AND s.user_id = caller
     GROUP BY cb.session_id, s.created_at
  )
  SELECT
    CURRENT_TIMESTAMP AS as_of,
    jsonb_build_object(
      'id', v_thread.id,
      'name', (SELECT CASE
                 WHEN al.alias IS NOT NULL THEN jsonb_build_object('text', al.alias, 'source', 'USER_ALIAS')
                 WHEN qn.name_text IS NOT NULL THEN jsonb_build_object('text', qn.name_text, 'source', 'QANDEEL_NAME')
                 WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')
                 ELSE jsonb_build_object('text', NULL, 'source', 'NONE') END
                FROM (SELECT 1) one
                LEFT JOIN LATERAL (SELECT a.alias FROM public.conversation_thread_aliases a
                                    WHERE a.thread_id = v_thread.id AND a.user_id = caller ORDER BY a.id DESC LIMIT 1) al ON true
                LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = v_thread.id AND qn.user_id = caller
                LEFT JOIN LATERAL (
                  SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) AS wording
                    FROM public.conversation_emerging_focuses f
                    JOIN public.conversation_reference_resolutions r ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
                   WHERE f.id = v_thread.grounding_emerging_focus_id AND r.session_position <= v_thread.established_sp AND btrim(r.anchor_text) <> ''
                   ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index LIMIT 1) gw ON true),
      'origin', jsonb_build_object('sessionId', v_thread.established_session_id, 'sp', v_thread.established_sp)) AS thread,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('sessionId', sr.session_id, 'firstSp', sr.first_sp, 'lastSp', sr.last_sp,
                                                   'firstAt', sr.first_at, 'startedAt', sr.created_at)
                               ORDER BY sr.created_at, sr.session_id), '[]'::jsonb) FROM session_rows sr) AS sessions,
    public.thread_relations_known_v1(caller,
      ARRAY(SELECT v_thread.id UNION SELECT r.related_thread_id FROM public.conversation_thread_semantic_relations r WHERE r.user_id = caller AND r.thread_id = v_thread.id
            UNION SELECT r.thread_id FROM public.conversation_thread_semantic_relations r WHERE r.user_id = caller AND r.related_thread_id = v_thread.id),
      NULL, NULL) AS relations,
    (SELECT count(*)::integer FROM reading_order) AS reading_count,
    (SELECT coalesce(jsonb_agg(
       jsonb_build_object(
         'id', h.id, 'type', h.type, 'domain', h.domain, 'origin', h.origin, 'scope', h.scope,
         'status', h.status, 'version', h.version,
         'firstFormed', h.created_at, 'lastRevised', h.updated_at,
         'evidenceChange', rl.change,
         'statement', CASE WHEN rl.change = 'NONE' THEN h.statement END,
         'assumptions', CASE WHEN rl.change = 'NONE' THEN to_jsonb(h.assumptions) ELSE '[]'::jsonb END,
         'disconfirmingConditions', CASE WHEN rl.change = 'NONE' THEN to_jsonb(h.disconfirming_conditions) ELSE '[]'::jsonb END,
         'appearances', (SELECT coalesce(jsonb_agg(jsonb_build_object('sessionId', cb.session_id, 'boundSp', cb.bound_sp, 'at', cb.bound_at)
                                                   ORDER BY cb.bound_at, cb.session_id, cb.bound_sp), '[]'::jsonb)
                           FROM current_bindings cb WHERE cb.hypothesis_id = h.id),
         'lineage', (SELECT coalesce(jsonb_agg(jsonb_build_object('kind', e.event_kind, 'fromStatus', e.from_status, 'toStatus', e.to_status,
                                                 'fromVersion', e.from_version, 'toVersion', e.to_version,
                                                 'sessionId', e.session_id, 'sp', e.session_position, 'at', e.created_at)
                                               ORDER BY e.world_version, e.to_version, e.created_at), '[]'::jsonb)
                       FROM public.historical_reading_events e WHERE e.hypothesis_id = h.id AND e.user_id = caller),
         'evidence', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', l.link, 'role', l.role,
                                                 'standing', public.personal_evidence_standing_v1(caller, l.link, CURRENT_TIMESTAMP))
                                               ORDER BY l.role, l.ordinal), '[]'::jsonb)
                        FROM (SELECT 'SUPPORTING'::text AS role, s.link, s.ordinal FROM unnest(h.supporting_evidence_ids) WITH ORDINALITY AS s(link, ordinal)
                              UNION ALL
                              SELECT 'CONTRADICTING', c.link, c.ordinal FROM unnest(h.contradicting_evidence_ids) WITH ORDINALITY AS c(link, ordinal)) l),
         'contests', (SELECT coalesce(jsonb_agg(jsonb_build_object('contestedVersion', c.contested_version, 'lifecycle', c.lifecycle,
                                                 'at', c.created_at, 'resolvedAt', c.resolved_at, 'resolutionReason', c.resolution_reason)
                                               ORDER BY c.created_at), '[]'::jsonb)
                        FROM public.understanding_contests c WHERE c.hypothesis_id = h.id AND c.user_id = caller),
         'confidence', (SELECT jsonb_build_object('targetVersion', ce.target_version, 'missingInformationCodes', to_jsonb(ce.missing_information_codes),
                                                  'alternativeHypothesisIds', to_jsonb(ce.alternative_hypothesis_ids),
                                                  'assumptions', CASE WHEN rl.change = 'NONE' THEN to_jsonb(ce.assumptions) ELSE '[]'::jsonb END)
                          FROM public.confidence_evaluations ce
                         WHERE ce.target_id = h.id AND ce.user_id = caller AND ce.target_type = 'HYPOTHESIS'
                           AND ce.target_version = h.version AND ce.lifecycle_state = 'EVALUATED'
                         ORDER BY ce.version DESC, ce.created_at DESC LIMIT 1),
         'openGaps', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', g.id,
                                                 'informationNeeded', CASE WHEN rl.change = 'NONE' THEN g.information_needed END,
                                                 'whyItMatters', CASE WHEN rl.change = 'NONE' THEN g.why_it_matters END)
                                               ORDER BY g.created_at), '[]'::jsonb)
                        FROM public.information_gaps g
                       WHERE g.user_id = caller AND g.status = 'OPEN' AND h.id = ANY (g.related_hypothesis_ids)),
         'competingReadingIds', to_jsonb(h.competing_hypothesis_ids),
         -- D-CTKL-10 (Step B): the Readings this Reading was formed in relation to; null when it relates to none.
         'relatedReadingIds', (SELECT to_jsonb(rr.related_hypothesis_ids) FROM public.hypothesis_reading_relationships rr
                                WHERE rr.hypothesis_id = h.id AND rr.user_id = caller)
       ) ORDER BY p.ordinal), '[]'::jsonb)
       FROM page p
       JOIN public.hypotheses h ON h.id = p.id AND h.user_id = caller
       JOIN reliance rl ON rl.reading_id = h.id) AS readings,
    -- D-CTKL-14: the formation key of the page's last Reading when a Reading follows it; NULL on the last page.
    (SELECT 'k1.' || last_row.formed_version::text || '.' || last_row.id::text
       FROM window_rows last_row
      WHERE last_row.ordinal = p_limit
        AND EXISTS (SELECT 1 FROM window_rows beyond WHERE beyond.ordinal = p_limit + 1)) AS next_after;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. OWNERSHIP, GRANTS AND RETIREMENT: v2 reaches authenticated only; v1 leaves every role (one read path).
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  r text;
BEGIN
  ALTER FUNCTION public.get_my_thread_knowledge_v2(uuid,integer,integer,text) OWNER TO postgres;
  REVOKE ALL ON FUNCTION public.get_my_thread_knowledge_v2(uuid,integer,integer,text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.get_my_thread_knowledge_v1(uuid,integer,integer) FROM PUBLIC;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.get_my_thread_knowledge_v2(uuid,integer,integer,text) FROM %I', r);
      EXECUTE format('REVOKE ALL ON FUNCTION public.get_my_thread_knowledge_v1(uuid,integer,integer) FROM %I', r);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.get_my_thread_knowledge_v2(uuid,integer,integer,text) TO authenticated;
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT pg_get_function_result('public.get_my_thread_knowledge_v2(uuid,integer,integer,text)'::regprocedure))
     <> regexp_replace((SELECT pg_get_function_result('public.get_my_thread_knowledge_v1(uuid,integer,integer)'::regprocedure)),
                       '\)$', ', next_after text)') THEN
    RAISE EXCEPTION '0219: the topic knowledge read v2 is v1''s row plus the cursor';
  END IF;
  IF position('relatedReadingIds' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)'::regprocedure)) = 0
     OR position('min(b.world_version)' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0219: v2 keeps v1''s facets and walks the formation order';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND (has_function_privilege('authenticated', 'public.get_my_thread_knowledge_v1(uuid,integer,integer)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0219: a topic''s knowledge reaches a client only through the one read v2';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND (has_function_privilege('anon', 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.get_my_thread_knowledge_v1(uuid,integer,integer)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0219: no anonymous read';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role')
     AND (has_function_privilege('service_role', 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', 'EXECUTE')
       OR has_function_privilege('service_role', 'public.get_my_thread_knowledge_v1(uuid,integer,integer)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0219: the topic knowledge read is the person''s own, never the server role''s';
  END IF;
END$$;

COMMIT;
