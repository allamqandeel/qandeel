-- =====================================================================================================================
-- 0257 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, FINAL CORRECTIVE ROUND, package c2: INDEPENDENT KNOWLEDGE
--        IDENTITY (B-2 / DEC-14) and DELETING THE OPEN CONVERSATION (DEC-15). Provisional number (integration may renumber).
--
-- Authority: the Product Owner's Stage 1 Final Corrective decisions (2026-12-15,
-- docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE1_FINAL_CORRECTIVE_DECISIONS_v1.md) DEC-14 and
-- DEC-15, and the governing amendment written with this migration
-- (docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_KNOWLEDGE_IDENTITY_AMENDMENT_v1.md).
--
-- THE GAP (found in Stage 1): a topic's id is the uuid_v5 of its grounding Emerging Focus and its anchor rows (the thread's
-- grounding focus and establishing (Session, unit, SP); its Home's establishing (Session, unit, SP)) were immutable and NOT
-- NULL with RESTRICT foreign keys; a Memory's subject attribution was immutable and named the command / analysis run of its
-- conversation. 0247's deletion of a conversation (DEC-05) therefore erased every topic founded there and every Memory formed
-- there, even one the person had since confirmed elsewhere. Delete-on-origin is NOT approved (DEC-14).
--
-- DEC-14, AS BUILT HERE (the one erasure engine of 0237 / 0247; nothing else deletes):
--   K1 A TOPIC IS AN INDEPENDENT ENTITY. A topic founded in a deleted conversation, or originated from an erased topic, is
--      JUDGED at expansion: it is KEPT (new closure kind THREAD_KEPT) when independent valid evidence remains outside the
--      closure, and ERASED (THREAD, as before) otherwise. Independent valid evidence =
--        - a current unit result attributing a USER unit of a surviving, unbarred conversation to it; or
--        - a current focus binding to it whose bound unit is a USER unit of a surviving, unbarred conversation, on an
--          unbarred focus; or
--        - a 0238 evidence item about it that passes 0238's rule (evidence_item_refusal_v1) with a person-owned USER reference
--          on an unbarred unit of a surviving, unbarred conversation.
--      The originated-topic recursion of 0237 ("conservative") is replaced by the same judgement, to a fixpoint.
--   K2 A MEMORY formed, commanded or captured in a deleted conversation is judged the same way: KEPT (MEMORY_KEPT) when the
--      person's own act in a surviving, unbarred conversation supports it (a REMEMBERED / RECONFIRMED / CORRECTED /
--      CORRECTED_TO_EXISTING command resulting in it, a background correction creating it, a typed confirmation of it, or its
--      capture there), or a 0238 evidence item as in K1. The chain / equivalence / compound fixpoint of 0237 still runs from
--      the ERASED ones, and a kept Memory it reaches is erased (conservative; reported).
--   K3 IDENTITY CONTINUOUS. A kept topic keeps its id, its Home coordinates and placement digests, its relations understood
--      in surviving conversations, its aliases, its revisions not resting on the deletion, and its lifecycle elsewhere.
--   K4 THE ORIGIN BECOMES ERASABLE PROVENANCE. At the worker's step 6, under 0237's governed Personal erasure boundary (opened
--      by erase_run_v1 alone), erasure_detach_kept_origins_v1 detaches a kept topic whose founding conversation is deleted:
--      its grounding focus and establishing (Session, unit, SP) become NULL on the thread and on its Home (the ONLY UPDATE
--      the immutability guard admits, counted edit), QANDEEL's first name (0210, written by the founding judgement) and the
--      topic's name/gist vector are deleted. The name falls back by the frozen precedence - the person's alias, a NAME
--      revision not resting on the deletion, else the neutral NONE (no copy invented); the wording fallback is gone with the
--      focus. A kept Memory's subject attribution loses the ids of its deleted command / run (origin_erased_at set; the same
--      guard admission on 0152's provenance guard, counted edit); its subject stays.
--   K5 NO GAP (DEC-11). While the run is PENDING or EXPANDED a kept topic / Memory is barred like the closure
--      (in_deletion_closure_v1 / barred_ids_v1, counted edits), so nothing of the deleted conversation is read through it
--      before the detach; once the run is ERASED (or BLOCKED after every step) it is read again, detached.
--   K6 DELETED CONTENT NEVER RETURNS. The resurrection guard keeps refusing the erased focus (so its uuid_v5 can never be
--      re-derived); a re-derivation that met a kept topic's id would be refused by its primary key (23505). Readers emit a
--      detached topic's origin as JSON null (counted edits: the current world, the V2 projection, the topic page); the
--      Session-bound projection answers establishedInSession false for it (coalesce; the Replay digest of every surviving
--      conversation is byte-identical, A1-H1); a topic's conversations page never lists a barred conversation.
--   K7 CONSENT ERASURE keeps nothing (unchanged). A THREAD or MEMORY deletion by the person erases its subject (unchanged).
--
-- DEC-15, AS BUILT HERE: the person's deletion of a conversation (0247's command) now ENDS that conversation's live call, if
-- one is up, through the existing server end path (voice_private.end_call_v1(call, 'SERVER_ENDED', 'RECOVERY') - the
-- sweep's own path: the open exchange closes, the recording is sealed) BEFORE the 0235 suppression, in the same
-- transaction; so the expansion finds no voice in flight and the run erases the evidence fully. Nothing in the call's queue,
-- permits or latency changes; the connection learns the end on its next heartbeat (the existing ENDED path). The Stage 1
-- refusal of the open conversation lived only on mobile; it is lifted there. Late results are refused by 0236's fence and
-- epoch (proven by verify-migration-0257 under the 0236 owner token).
--
-- OVERLAPS (reported): in_deletion_closure_v1 / barred_ids_v1 (0247; the set-based read bar is package c1's), the readers
-- edited for the null origin and the barred conversation (0253's re-pointed readers), erasure_step_v1 (0246's Replay reach,
-- package c5's, untouched). 0246's mark-time withdrawal of Replays showing the deleted conversation's topics is unchanged
-- (the approved withdraw-and-rebuild exception: a kept topic's Replay is rebuilt, never shown with the deleted name).
--
-- NOTHING IS ACTIVATED: no mode changes, the consent catalogue stays EMPTY, no provider is called.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. SCHEMA: the origin anchors become erasable (all or none), the attribution's origin erasable, two closure kinds
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.conversation_threads
  ALTER COLUMN grounding_emerging_focus_id DROP NOT NULL,
  ALTER COLUMN established_session_id DROP NOT NULL,
  ALTER COLUMN established_cu_id DROP NOT NULL,
  ALTER COLUMN established_sp DROP NOT NULL,
  ADD CONSTRAINT conversation_threads_origin_erasable_check CHECK (
    (grounding_emerging_focus_id IS NULL) = (established_session_id IS NULL)
    AND (established_session_id IS NULL) = (established_cu_id IS NULL)
    AND (established_cu_id IS NULL) = (established_sp IS NULL));

ALTER TABLE public.conversation_thread_homes
  ALTER COLUMN established_session_id DROP NOT NULL,
  ALTER COLUMN established_cu_id DROP NOT NULL,
  ALTER COLUMN established_sp DROP NOT NULL,
  ADD CONSTRAINT thread_homes_origin_erasable_check CHECK (
    (established_session_id IS NULL) = (established_cu_id IS NULL)
    AND (established_cu_id IS NULL) = (established_sp IS NULL));

ALTER TABLE public.memory_subject_attributions
  ADD COLUMN origin_erased_at timestamptz,
  DROP CONSTRAINT memory_subject_attributions_relation_capture_check,
  ADD CONSTRAINT memory_subject_attributions_relation_capture_check CHECK (
    basis IS DISTINCT FROM 'MODEL_ASSISTED_RELATION_CAPTURE'
    OR (subject = 'OTHER' AND (execution_id IS NOT NULL OR origin_erased_at IS NOT NULL))),
  ADD CONSTRAINT memory_subject_attributions_origin_erased_check CHECK (
    origin_erased_at IS NULL OR (command_id IS NULL AND execution_id IS NULL));

ALTER TABLE cognition_private.erasure_run_subjects
  DROP CONSTRAINT cognition_erasure_run_subjects_kind_check,
  ADD CONSTRAINT cognition_erasure_run_subjects_kind_check CHECK (kind = ANY (ARRAY['SESSION_EVIDENCE', 'SESSION_LAYERS', 'THREAD',
    'READING', 'READING_KEPT', 'MEMORY', 'EMERGING_FOCUS', 'INFORMATION_GAP', 'EXECUTION', 'EXECUTION_ROW', 'CALL', 'UNIT_MARK',
    'FOCUS_MARK', 'THREAD_KEPT', 'MEMORY_KEPT']));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE JUDGEMENTS (K1, K2): independent valid evidence outside the closure
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.erasure_unit_independent_v1(p_user_id uuid, p_cu_id uuid, p_sl uuid[])
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  -- A USER unit of a surviving, unbarred conversation, itself unbarred.
  SELECT EXISTS (SELECT 1 FROM public.conversation_units cu
                  WHERE cu.id = p_cu_id AND cu.user_id = p_user_id AND cu.source_role = 'USER'
                    AND NOT (cu.session_id = ANY (p_sl))
                    AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', cu.session_id)
                    AND NOT cognition_private.subject_barred_v1(p_user_id, 'UNIT', cu.id))
$$;

CREATE FUNCTION cognition_private.erasure_item_independent_v1(p_user_id uuid, p_subject_id uuid, p_sl uuid[])
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  -- A 0238 evidence item about the subject, valid by 0238's rule, resting on the person's own word outside the closure.
  SELECT EXISTS (SELECT 1 FROM cognition_private.evidence_items i
                  WHERE i.user_id = p_user_id AND i.subject_id = p_subject_id
                    AND (i.session_id IS NULL OR NOT (i.session_id = ANY (p_sl)))
                    AND cognition_private.evidence_item_refusal_v1(i.id) IS NULL
                    AND EXISTS (SELECT 1 FROM cognition_private.evidence_references r
                                 WHERE r.item_id = i.id AND r.speaker = 'USER'
                                   AND cognition_private.evidence_owner_supports_v1(r.owner)
                                   AND cognition_private.erasure_unit_independent_v1(p_user_id, r.cu_id, p_sl)))
$$;

CREATE FUNCTION cognition_private.erasure_topic_supported_v1(p_user_id uuid, p_thread_id uuid, p_sl uuid[])
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
                  WHERE x.user_id = p_user_id AND x.thread_id = p_thread_id AND NOT (x.session_id = ANY (p_sl))
                    AND cognition_private.erasure_unit_independent_v1(p_user_id, x.cu_id, p_sl))
      OR EXISTS (SELECT 1 FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b
                  WHERE b.user_id = p_user_id AND b.thread_id = p_thread_id AND NOT (b.session_id = ANY (p_sl))
                    AND NOT cognition_private.subject_barred_v1(p_user_id, 'EMERGING_FOCUS', b.emerging_focus_id)
                    AND cognition_private.erasure_unit_independent_v1(p_user_id, b.bound_cu_id, p_sl))
      OR cognition_private.erasure_item_independent_v1(p_user_id, p_thread_id, p_sl)
$$;

CREATE FUNCTION cognition_private.erasure_memory_supported_v1(p_user_id uuid, p_memory_id uuid, p_sl uuid[])
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.memory_control_commands k
                  WHERE k.user_id = p_user_id AND k.result_memory_id = p_memory_id
                    AND k.outcome IN ('REMEMBERED', 'RECONFIRMED', 'CORRECTED', 'CORRECTED_TO_EXISTING')
                    AND NOT (k.session_id = ANY (p_sl))
                    AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', k.session_id))
      OR EXISTS (SELECT 1 FROM public.background_memory_commands b
                  WHERE b.user_id = p_user_id AND b.new_memory_id = p_memory_id AND b.session_id IS NOT NULL
                    AND NOT (b.session_id = ANY (p_sl))
                    AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', b.session_id))
      OR EXISTS (SELECT 1 FROM public.memory_typed_confirmations c
                   JOIN public.conversation_turns t ON t.id = c.source_turn_id AND t.user_id = c.user_id
                  WHERE c.user_id = p_user_id AND c.memory_id = p_memory_id AND NOT (t.session_id = ANY (p_sl))
                    AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', t.session_id))
      OR EXISTS (SELECT 1 FROM public.memory_subject_attributions a
                   JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id AND e.user_id = a.user_id
                  WHERE a.user_id = p_user_id AND a.memory_id = p_memory_id AND NOT (e.session_id = ANY (p_sl))
                    AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', e.session_id))
      OR cognition_private.erasure_item_independent_v1(p_user_id, p_memory_id, p_sl)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE DETACH (K4): the only writer of the admitted UPDATEs; idempotent; at the worker's step 6
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.erasure_detach_kept_origins_v1(p_run cognition_private.erasure_runs)
RETURNS bigint LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  u uuid := p_run.user_id;
  v_sl uuid[] := cognition_private.erasure_ids_v1(p_run.id, 'SESSION_LAYERS');
  v_topics uuid[];
  v_memories uuid[];
  n bigint := 0;
  k bigint;
BEGIN
  -- The kept topics whose founding conversation is deleted (a kept originated topic founded elsewhere keeps its own origin).
  v_topics := ARRAY(SELECT t.id FROM public.conversation_threads t
                     WHERE t.user_id = u AND t.id = ANY (cognition_private.erasure_ids_v1(p_run.id, 'THREAD_KEPT'))
                       AND NOT (t.id = ANY (cognition_private.erasure_ids_v1(p_run.id, 'THREAD')))
                       AND t.established_session_id = ANY (v_sl));
  v_memories := ARRAY(SELECT a.memory_id FROM public.memory_subject_attributions a
                       WHERE a.user_id = u AND a.origin_erased_at IS NULL
                         AND a.memory_id = ANY (cognition_private.erasure_ids_v1(p_run.id, 'MEMORY_KEPT'))
                         AND NOT (a.memory_id = ANY (cognition_private.erasure_ids_v1(p_run.id, 'MEMORY')))
                         AND (EXISTS (SELECT 1 FROM public.memory_control_commands c
                                       WHERE c.id = a.command_id AND c.session_id = ANY (v_sl))
                           OR EXISTS (SELECT 1 FROM public.post_response_intelligence_executions e
                                       WHERE e.id = a.execution_id AND e.session_id = ANY (v_sl))));
  IF cardinality(v_topics) = 0 AND cardinality(v_memories) = 0 THEN RETURN 0; END IF;
  -- QANDEEL's first name was written by the founding judgement; the topic's name/gist vector was formed from it.
  DELETE FROM public.conversation_thread_semantic_names s WHERE s.user_id = u AND s.thread_id = ANY (v_topics);
  GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  DELETE FROM cognition_private.knowledge_embeddings e
   WHERE e.user_id = u AND e.item_kind = 'TOPIC_NAME_GIST' AND e.thread_id = ANY (v_topics);
  GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  PERFORM pg_catalog.set_config('cognition.origin_detach', pg_catalog.txid_current()::text, true);
  UPDATE public.conversation_thread_homes h SET established_session_id = NULL, established_cu_id = NULL, established_sp = NULL
   WHERE h.user_id = u AND h.thread_id = ANY (v_topics) AND h.established_session_id IS NOT NULL;
  GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  UPDATE public.conversation_threads t
     SET grounding_emerging_focus_id = NULL, established_session_id = NULL, established_cu_id = NULL, established_sp = NULL
   WHERE t.user_id = u AND t.id = ANY (v_topics) AND t.established_session_id IS NOT NULL;
  GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  UPDATE public.memory_subject_attributions a
     SET command_id = NULL, execution_id = NULL, origin_erased_at = pg_catalog.clock_timestamp()
   WHERE a.user_id = u AND a.memory_id = ANY (v_memories) AND a.origin_erased_at IS NULL;
  GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  PERFORM pg_catalog.set_config('cognition.origin_detach', '', true);
  RETURN n;
END$$;

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.erasure_unit_independent_v1(uuid,uuid,uuid[])',
      'cognition_private.erasure_item_independent_v1(uuid,uuid,uuid[])',
      'cognition_private.erasure_topic_supported_v1(uuid,uuid,uuid[])',
      'cognition_private.erasure_memory_supported_v1(uuid,uuid,uuid[])',
      'cognition_private.erasure_detach_kept_origins_v1(cognition_private.erasure_runs)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated, service_role', fn);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. COUNTED EDITS (each earlier edit kept byte-identical; the deploy guard below re-checks them)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0257_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0257: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 4.1 The immutability guards admit exactly the detach (K4), inside the governed boundary and the detach's own flag.
SELECT pg_temp.isr01_0257_edit('public.reject_conversation_thread_mutation_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  RAISE EXCEPTION 'CANONICAL_THREAD_ROW_IS_IMMUTABLE'$e$,
    'to', $e$  -- ISR-01 (0257) DEC-14: the origin anchors of a kept topic and its Home become NULL, nothing else changes, only in
  -- the governed Personal erasure and only by its detach (erasure_detach_kept_origins_v1).
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('conversation_threads', 'conversation_thread_homes') THEN
    IF pg_catalog.current_setting('qandeel.personal_erasure', true) = pg_catalog.txid_current()::text
       AND pg_catalog.current_setting('cognition.origin_detach', true) = pg_catalog.txid_current()::text THEN
      IF personal_data_private.personal_erasure_authorized_v1()
         AND (pg_catalog.to_jsonb(OLD) ->> 'established_session_id') IS NOT NULL
         AND (pg_catalog.to_jsonb(NEW) - ARRAY['grounding_emerging_focus_id', 'established_session_id', 'established_cu_id', 'established_sp'])
             = (pg_catalog.to_jsonb(OLD) - ARRAY['grounding_emerging_focus_id', 'established_session_id', 'established_cu_id', 'established_sp'])
         AND NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_each(pg_catalog.to_jsonb(NEW)) j
                          WHERE j.key IN ('grounding_emerging_focus_id', 'established_session_id', 'established_cu_id', 'established_sp')
                            AND j.value <> 'null'::jsonb) THEN
        RETURN NEW;
      END IF;
    END IF;
  END IF;
  RAISE EXCEPTION 'CANONICAL_THREAD_ROW_IS_IMMUTABLE'$e$)));

SELECT pg_temp.isr01_0257_edit('public.guard_memory_provenance_record_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  RAISE EXCEPTION 'MEMORY_PROVENANCE_RECORD_IS_IMMUTABLE'$e$,
    'to', $e$  -- ISR-01 (0257) DEC-14: a kept Memory's subject attribution loses the ids of its deleted origin (its subject stays),
  -- only in the governed Personal erasure and only by its detach (erasure_detach_kept_origins_v1).
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'memory_subject_attributions' THEN
    IF pg_catalog.current_setting('qandeel.personal_erasure', true) = pg_catalog.txid_current()::text
       AND pg_catalog.current_setting('cognition.origin_detach', true) = pg_catalog.txid_current()::text THEN
      IF personal_data_private.personal_erasure_authorized_v1()
         AND (pg_catalog.to_jsonb(OLD) ->> 'origin_erased_at') IS NULL
         AND (pg_catalog.to_jsonb(NEW) ->> 'origin_erased_at') IS NOT NULL
         AND (pg_catalog.to_jsonb(NEW) ->> 'command_id') IS NULL AND (pg_catalog.to_jsonb(NEW) ->> 'execution_id') IS NULL
         AND (pg_catalog.to_jsonb(NEW) - ARRAY['command_id', 'execution_id', 'origin_erased_at'])
             = (pg_catalog.to_jsonb(OLD) - ARRAY['command_id', 'execution_id', 'origin_erased_at']) THEN
        RETURN NEW;
      END IF;
    END IF;
  END IF;
  RAISE EXCEPTION 'MEMORY_PROVENANCE_RECORD_IS_IMMUTABLE'$e$)));

-- 4.2 The expansion judges (K1, K2) and records the kept items.
SELECT pg_temp.isr01_0257_edit('cognition_private.expand_erasure_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  v_prev integer;
$e$,
    'to', $e$  v_prev integer;
  v_th_cand uuid[] := '{}';  -- ISR-01 (0257) DEC-14: the topics judged (founded in an erased conversation / originated from an erased topic)
  v_thk uuid[] := '{}';      -- ISR-01 (0257) DEC-14: the topics kept on independent valid evidence
  v_memk uuid[] := '{}';     -- ISR-01 (0257) DEC-14: the Memories kept on the person's own act elsewhere
$e$),
  jsonb_build_object('count', 1,
    'from', $e$  v_th := ARRAY(SELECT DISTINCT x FROM unnest(v_th || ARRAY(
            SELECT t.id FROM public.conversation_threads t
             WHERE t.user_id = u AND (t.established_session_id = ANY (v_sl) OR t.grounding_emerging_focus_id = ANY (v_ef)))) x);
  -- Topics originated from an erased topic (recursively; conservative).
  v_th := ARRAY(WITH RECURSIVE o(id) AS (SELECT unnest(v_th) UNION
                  SELECT m.thread_id FROM o JOIN public.conversation_thread_origin_members m ON m.origin_thread_id = o.id)
                SELECT DISTINCT o.id FROM o);
$e$,
    'to', $e$  -- ISR-01 (0257) DEC-14 (K1): a topic is an independent entity. One founded in an erased conversation, or originated
  -- from an erased topic, is kept when independent valid evidence remains outside the closure, erased otherwise (to a
  -- fixpoint: an erased topic's originated topics are judged in turn). Delete-on-origin is not approved.
  v_th_cand := ARRAY(SELECT t.id FROM public.conversation_threads t
                      WHERE t.user_id = u AND NOT (t.id = ANY (v_th))
                        AND (t.established_session_id = ANY (v_sl) OR t.grounding_emerging_focus_id = ANY (v_ef)));
  LOOP
    v_prev := cardinality(v_th);
    v_th_cand := ARRAY(SELECT DISTINCT x FROM unnest(v_th_cand || ARRAY(
                   SELECT m.thread_id FROM public.conversation_thread_origin_members m
                    WHERE m.origin_thread_id = ANY (v_th) AND NOT (m.thread_id = ANY (v_th)))) x);
    v_th := ARRAY(SELECT DISTINCT x FROM unnest(v_th || ARRAY(
              SELECT c FROM unnest(v_th_cand) c
               WHERE NOT (c = ANY (v_th))
                 AND (p_run.origin <> 'OWNER_DELETION' OR NOT cognition_private.erasure_topic_supported_v1(u, c, v_sl)))) x);
    EXIT WHEN cardinality(v_th) = v_prev;
  END LOOP;
  v_thk := ARRAY(SELECT c FROM unnest(v_th_cand) c WHERE NOT (c = ANY (v_th)));
$e$),
  jsonb_build_object('count', 1,
    'from', $e$  -- Memories (a deletion): whole chains, the equivalents, the covered compounds, to a fixpoint.
$e$,
    'to', $e$  -- ISR-01 (0257) DEC-14 (K2): a Memory of the deleted conversation is kept when the person's own act elsewhere supports it.
  IF p_run.origin = 'OWNER_DELETION' AND p_run.subject_kind = 'SESSION' THEN
    v_memk := ARRAY(SELECT m FROM unnest(v_mem) m WHERE cognition_private.erasure_memory_supported_v1(u, m, v_sl));
    v_mem := ARRAY(SELECT m FROM unnest(v_mem) m WHERE NOT (m = ANY (v_memk)));
  END IF;
  -- Memories (a deletion): whole chains, the equivalents, the covered compounds, to a fixpoint.
$e$),
  jsonb_build_object('count', 1,
    'from', $e$  -- THE MULTI-SOURCE RULE: a Reading citing an erased subject is kept when support remains outside the closure.
$e$,
    'to', $e$  -- ISR-01 (0257) DEC-14 (K2): a kept Memory the fixpoint reached is erased with its chain (conservative).
  v_memk := ARRAY(SELECT m FROM unnest(v_memk) m WHERE NOT (m = ANY (v_mem)));
  -- THE MULTI-SOURCE RULE: a Reading citing an erased subject is kept when support remains outside the closure.
$e$),
  jsonb_build_object('count', 1,
    'from', $e$UNION ALL SELECT 'MEMORY', unnest(v_mem)$e$,
    'to', $e$UNION ALL SELECT 'MEMORY', unnest(v_mem) /* ISR-01 (0257) DEC-14: */ UNION ALL SELECT 'THREAD_KEPT', unnest(v_thk) UNION ALL SELECT 'MEMORY_KEPT', unnest(v_memk)$e$)));

-- 4.3 The worker detaches before the topics are erased (step 6), so no conversation row the topic names is left to erase.
SELECT pg_temp.isr01_0257_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    n := cognition_private.erase_where_v1('public.conversation_threads', 'id IN ' || v_th);$e$,
    'to', $e$    -- ISR-01 (0257) DEC-14 (K4): the kept topics / Memories lose their deleted origin first.
    n := cognition_private.erasure_detach_kept_origins_v1(p_run);
    n := n + cognition_private.erase_where_v1('public.conversation_threads', 'id IN ' || v_th);$e$)));

-- 4.4 No gap (K5): a kept item is barred like the closure until the run has passed its detach.
SELECT pg_temp.isr01_0257_edit('cognition_private.in_deletion_closure_v1(uuid,text,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$WHERE s.id = p_id AND s.kind = p_kind AND s.user_id = p_user_id)$e$,
    'to', $e$WHERE s.id = p_id AND s.user_id = p_user_id
                    AND (s.kind = p_kind
                         -- ISR-01 (0257) DEC-14 (K5): a kept topic / Memory, until the run has detached its deleted origin.
                         OR (p_kind IN ('THREAD', 'MEMORY') AND s.kind = p_kind || '_KEPT' AND r.state IN ('PENDING', 'EXPANDED'))))$e$)));

SELECT pg_temp.isr01_0257_edit('cognition_private.barred_ids_v1(uuid,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$     WHERE s.user_id = p_user_id AND s.kind = p_kind AND p_kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')) x$e$,
    'to', $e$     WHERE s.user_id = p_user_id AND p_kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')
       AND (s.kind = p_kind
            -- ISR-01 (0257) DEC-14 (K5): a kept topic / Memory, until the run has detached its deleted origin.
            OR (p_kind IN ('THREAD', 'MEMORY') AND s.kind = p_kind || '_KEPT' AND r.state IN ('PENDING', 'EXPANDED')))) x$e$)));

-- 4.5 The readers (K6): a detached origin is JSON null; the Session-bound flag stays a boolean; no barred conversation listed.
SELECT pg_temp.isr01_0257_edit('public.get_session_historical_projection_v1(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$'establishedInSession', t.established_session_id = p_session_id,$e$,
    'to', $e$'establishedInSession', coalesce(t.established_session_id = p_session_id, false) /* ISR-01 (0257) DEC-14 */,$e$)));

SELECT pg_temp.isr01_0257_edit('public.get_session_historical_projection_v2(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$'origin', jsonb_build_object('sessionId', t.established_session_id, 'sp', t.established_sp)$e$,
    'to', $e$'origin', CASE WHEN t.established_session_id IS NULL THEN 'null'::jsonb /* ISR-01 (0257) DEC-14 */
                                  ELSE jsonb_build_object('sessionId', t.established_session_id, 'sp', t.established_sp) END$e$)));

SELECT pg_temp.isr01_0257_edit('public.get_user_current_personal_world_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$'origin', jsonb_build_object('sessionId', t.established_session_id, 'sp', t.established_sp)$e$,
    'to', $e$'origin', CASE WHEN t.established_session_id IS NULL THEN 'null'::jsonb /* ISR-01 (0257) DEC-14 */
                                ELSE jsonb_build_object('sessionId', t.established_session_id, 'sp', t.established_sp) END$e$)));

SELECT pg_temp.isr01_0257_edit('public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$'origin', jsonb_build_object('sessionId', v_thread.established_session_id, 'sp', v_thread.established_sp)$e$,
    'to', $e$'origin', CASE WHEN v_thread.established_session_id IS NULL THEN 'null'::jsonb /* ISR-01 (0257) DEC-14 */
                    ELSE jsonb_build_object('sessionId', v_thread.established_session_id, 'sp', v_thread.established_sp) END$e$)));

SELECT pg_temp.isr01_0257_edit('public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      JOIN public.conversation_sessions s ON s.id = l.sid AND s.user_id = caller
$e$,
    'to', $e$      JOIN public.conversation_sessions s ON s.id = l.sid AND s.user_id = caller
       AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', l.sid) -- ISR-01 (0257) DEC-14: never a deleted conversation
$e$)));

-- 4.6 DEC-15: deleting a conversation ends its live call first, through the existing server end path.
SELECT pg_temp.isr01_0257_edit('public.server_delete_my_cognitive_subject_v1(uuid,uuid,text,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  -- d. The 0235 command:$e$,
    'to', $e$  -- ISR-01 (0257) DEC-15: the open conversation may be deleted. Its live call, if one is up, is ended first by the
  -- existing server end path (the sweep's own: the open exchange closes, the recording is sealed), in this transaction, so
  -- the expansion below finds no voice in flight. The call's queue, permits and latency are untouched.
  IF p_subject_kind = 'SESSION' THEN
    PERFORM voice_private.end_call_v1(c.id, 'SERVER_ENDED', 'RECOVERY')
       FROM voice_private.calls c
      WHERE c.user_id = p_user_id AND c.session_id = p_subject_id AND c.state <> 'ENDED'
      ORDER BY c.id;
  END IF;
  -- d. The 0235 command:$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. DEPLOY GUARD: every earlier edit still present, this migration's edits present, nothing granted
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_marks jsonb := jsonb_build_object(
    -- earlier ISR-01 edits of the functions edited here (0236 / 0237 / 0243 / 0246 / 0247 / 0249 / 0253 / 0255)
    'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
      'erasure_reevaluate_evidence_items_v1(p_run)', 'erasure_reevaluate_kept_readings_v1(p_run)', 'erasure_evidence_items_v1(r)',
      'erasure_understanding_revisions_v1(r)', 'erase_knowledge_embeddings_v1(p_run)', 'erasure_hearing_sessions_v1(r)',
      'erasure_episode_sessions_v1(r)', 'erasure_withdraw_replays_v1(p_run)', 'erase_session_replays_and_voice_v1(p_run)',
      'erasure_detach_kept_origins_v1(p_run)'),
    'cognition_private.expand_erasure_v1(cognition_private.erasure_runs)', jsonb_build_array(
      'session_evidence_residue_v1(u, p_run.subject_id)', 'erasure_topic_supported_v1(u, c, v_sl)',
      'erasure_memory_supported_v1(u, m, v_sl)', '''THREAD_KEPT'', unnest(v_thk)', '''MEMORY_KEPT'', unnest(v_memk)'),
    'cognition_private.in_deletion_closure_v1(uuid,text,uuid)', jsonb_build_array('r.origin = ''OWNER_DELETION''', 'p_kind || ''_KEPT'''),
    'cognition_private.barred_ids_v1(uuid,text)', jsonb_build_array('readings_resting_on_barred_memories_v1(p_user_id)',
      'r.origin = ''OWNER_DELETION''', 'p_kind || ''_KEPT''', 'ISR-01 0255 B-4'),
    'public.reject_conversation_thread_mutation_v1()', jsonb_build_array('personal_erasure_authorized_v1() THEN RETURN OLD;',
      'cognition.origin_detach'),
    'public.guard_memory_provenance_record_v1()', jsonb_build_array('personal_erasure_authorized_v1() THEN RETURN OLD;',
      'cognition.origin_detach'),
    'public.get_session_historical_projection_v1(uuid,integer)', jsonb_build_array('projected_focus_bindings_v1(p_session_id, p_tc)',
      'coalesce(t.established_session_id = p_session_id, false)'),
    'public.get_session_historical_projection_v2(uuid,integer)', jsonb_build_array('current_thread_names_v1()', '''null''::jsonb'),
    'public.get_user_current_personal_world_v1()', jsonb_build_array('current_thread_names_v1()', 'thread_in_force_v1(caller, t.id, NULL, NULL)',
      'barred_ids_v1(caller, ''THREAD'')', '''null''::jsonb'),
    'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', jsonb_build_array('''null''::jsonb'),
    'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)', jsonb_build_array(
      'projected_focus_bindings_v1(NULL, NULL)', 'projected_unit_results_v1(NULL, NULL)', 'subject_barred_v1(caller, ''SESSION'', l.sid)'),
    'public.server_delete_my_cognitive_subject_v1(uuid,uuid,text,uuid)', jsonb_build_array('expand_erasure_v1(v_run)',
      'server_suppress_cognitive_subjects_v1', 'end_call_v1(c.id, ''SERVER_ENDED'', ''RECOVERY'')'));
  v_fn text;
  v_mark text;
  v_src text;
BEGIN
  FOR v_fn IN SELECT jsonb_object_keys(v_marks) LOOP
    v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = v_fn::regprocedure);
    FOR v_mark IN SELECT jsonb_array_elements_text(v_marks -> v_fn) LOOP
      IF strpos(v_src, v_mark) = 0 THEN
        RAISE EXCEPTION 'ISR-01 0257: % lost an edit (%)', v_fn, v_mark;
      END IF;
    END LOOP;
  END LOOP;
  -- Every closure kind is still recorded by the expansion, outside any comment (no edit swallowed a kind).
  FOR v_mark IN SELECT unnest(ARRAY['SESSION_EVIDENCE', 'THREAD', 'READING', 'READING_KEPT', 'MEMORY', 'EMERGING_FOCUS',
      'INFORMATION_GAP', 'EXECUTION', 'EXECUTION_ROW', 'CALL', 'UNIT_MARK', 'FOCUS_MARK', 'THREAD_KEPT', 'MEMORY_KEPT']) LOOP
    IF strpos(regexp_replace((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.expand_erasure_v1(cognition_private.erasure_runs)'::regprocedure),
                             '--[^\n]*', '', 'g'), format('SELECT %L, unnest(', v_mark)) = 0 THEN
      RAISE EXCEPTION 'ISR-01 0257: the expansion no longer records the closure kind %', v_mark;
    END IF;
  END LOOP;
  -- The originated-topic recursion of 0237 is superseded (one engine): no expansion recursion over origin members is left.
  IF strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.expand_erasure_v1(cognition_private.erasure_runs)'::regprocedure),
            'WITH RECURSIVE o(id)') > 0 THEN
    RAISE EXCEPTION 'ISR-01 0257: the superseded originated-topic recursion is still present';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0257: an application role executes a cognition_private internal';
  END IF;
  -- The boundary is opened by 0237's erase_run_v1 alone; the detach runs only inside it.
  IF strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_detach_kept_origins_v1(cognition_private.erasure_runs)'::regprocedure),
            'qandeel.personal_erasure') > 0 THEN
    RAISE EXCEPTION 'ISR-01 0257: the detach must not open the Personal erasure boundary';
  END IF;
END$$;
