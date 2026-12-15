-- =====================================================================================================================
-- 0263 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 G2 CLOSURE, package d6: THE TOPIC-DERIVED BAR (QAN-BL-INTEL-25).
--        Provisional number 0263 (confirmed at integration).
--
-- Authority (binding order): the Product Owner's Final Decisions & G2 Closure Directions (2026-12-15) §6A ("Derived
-- knowledge from evidence that is no longer valid is never shown or used"); the Stage 1 completion decision DEC-11 ("Use of
-- deleted knowledge is prevented at once, including derived knowledge ... Waiting for the next erasure-worker cycle is not
-- acceptable"); the Final Corrective Decision DEC-14 and its amendment (K5: "Until the detach runs, a kept item is barred
-- like the deleted content itself"); the backlog item QAN-BL-INTEL-25, exit criterion: "A Reading resting only on topics or
-- Memories kept by an open run is barred in every reader until the run ends, proven against a reference written out from
-- the tables, with a negative control."
--
-- THE GAP (left by 0262): 0249's derived Readings (readings_resting_on_barred_memories_v1, one branch of 0259's one relation
-- barred_set_v1) start from barred MEMORIES only. A Reading bound only to a barred TOPIC - a topic kept by an open
-- owner-deletion run (0256 K5), a topic in an owner deletion's closure, or a forgotten topic - and citing no barred Memory
-- was never a candidate, so it stayed readable while every topic it rests on was barred.
--
-- 1. THE FIX (one counted edit of the ONE definition, so every reader of the one relation inherits it): the candidates are
--    the Readings citing a barred Memory (0262, unchanged) OR bound to a barred topic (0259's barred_subjects_v1, kind
--    THREAD: the topic marks, the owner-deletion closures, the open-run kept topics). The rest of 0249's rule is unchanged:
--    a candidate is barred when no supporting Memory of it is alive (existing, outside a FORGET's chain closure, unbarred)
--    and it is bound to no unbarred topic - so a Reading resting only on barred topics or Memories is barred, and a Reading
--    with any live support is not. Nothing barred before is un-barred (the candidates only grow); a person with no barred
--    topic is unchanged. Every 0249 / 0259 / 0262 line is kept byte for byte: the topics are a new declaration after 0262's,
--    0262's early return is kept verbatim inside a new condition (taken only when no topic is barred), and the candidate
--    condition gains one alternative.
-- DEC-14 AFTER THE RUN. When the run ends, a kept topic is read again (K5), so its Readings are read again - correctly: the
--    topic is kept on independent valid evidence; a Reading kept by the multi-source rule (READING_KEPT) is re-evaluated at
--    the run's completion (0262). An ERASED topic is gone with its closure rows (it stays barred for good through them), its
--    Readings that rested only on it are erased by the run (0237's READING), and deleted knowledge never returns.
--
-- 2. THE READERS THAT DID NOT READ THE TOPIC BAR (each a counted edit; every earlier line byte-identical). The reader audit
--    (every SQL function that serves topic-derived knowledge; see the verifier's C0 and R-scenarios):
--      - public.server_read_call_attention_threads_v1 (the live attention context): it named a barred topic (its alias,
--        QANDEEL's name or the grounding wording of the deleted conversation). Now: a barred topic is not in the context.
--      - qandeel_reply_intent_private.resolve_topic_v1 (the reply gatherer's topic resolver): its QANDEEL-name branch read
--        the current names without the bar. Now: a barred topic is never resolved.
--      - public.get_session_historical_projection_v2 (the session map the API serves): a barred topic was named, with an
--        origin in another (possibly deleted) conversation, and a barred Reading carried its statement. Now: a barred topic
--        keeps its place (the mapper's coherence) unnamed (source NONE) and names no other conversation as its origin (0256's
--        null); a barred Reading is withheld as one under review (statement removed, evidenceChange REVIEW_PENDING).
--      - public.get_my_thread_conversations_v1 (a topic's conversations): a barred topic lists none.
--    Already reading the bar (unchanged, proven by the verifier): the personal world (the map), the topic page / PEEK and its
--    Readings list (get_my_thread_knowledge_v2), the knowledge links and sub-topics (server_read_thread_relations_v1 /
--    get_my_thread_relations_v1, both ends), the reply's topic names (topic_names_v1), the reply gatherer's context
--    (get_my_reading_context_v5), retrieval (server_unified_retrieval_v1) and the index work readers, both API filters, and
--    the Replay moment read (read_my_replay_moment_analysis_v4, which drops barred topics' names and relations; its private
--    name resolver is reached only through it).
--
-- NOTHING IS ACTIVATED: every person stays LEGACY, the consent catalogue stays empty, no provider is called. No table, no
-- privilege and no copy changes.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0263_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0263: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE DERIVED READINGS START FROM EVERY BARRED TOPIC TOO (0249's function, one branch of 0259's barred_set_v1)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0263_edit('cognition_private.readings_resting_on_barred_memories_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  v_held uuid[] := ARRAY(SELECT b.id FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = 'MEMORY');
$e$,
    'to', $e$  v_held uuid[] := ARRAY(SELECT b.id FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = 'MEMORY');
  -- ISR-01 (0263, QAN-BL-INTEL-25): every topic the person's bar holds - the topic marks, the owner-deletion closures and
  -- the open-run kept topics (0256 K5) - the same one definition.
  v_topics uuid[] := ARRAY(SELECT b.id FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = 'THREAD');
$e$),
  jsonb_build_object('count', 1,
    'from', $e$  IF p_user_id IS NULL OR cardinality(v_held) = 0 THEN RETURN '{}'::uuid[]; END IF;   -- ISR-01 (0262, §6A): v_held holds v_barred
$e$,
    'to', $e$  IF cardinality(v_topics) = 0 THEN   -- ISR-01 (0263, QAN-BL-INTEL-25): with a barred topic the rule runs even when no Memory is barred
  IF p_user_id IS NULL OR cardinality(v_held) = 0 THEN RETURN '{}'::uuid[]; END IF;   -- ISR-01 (0262, §6A): v_held holds v_barred
  END IF;
$e$),
  jsonb_build_object('count', 1,
    'from', $e$     WHERE h.user_id = p_user_id AND (h.supporting_evidence_ids || h.contradicting_evidence_ids) && v_links
$e$,
    'to', $e$     WHERE h.user_id = p_user_id AND ((h.supporting_evidence_ids || h.contradicting_evidence_ids) && v_links
          -- ISR-01 (0263, QAN-BL-INTEL-25): or bound to a barred topic (resting only on it unless a live support or an
          -- unbarred topic keeps it, below)
          OR EXISTS (SELECT 1 FROM public.thread_reading_bindings t WHERE t.user_id = p_user_id AND t.hypothesis_id = h.id
                        AND t.thread_id = ANY (v_topics)))
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE READERS THAT DID NOT READ THE TOPIC BAR
-- ---------------------------------------------------------------------------------------------------------------------
-- 2-1. The live attention context: a barred topic is not offered.
SELECT pg_temp.isr01_0263_edit('public.server_read_call_attention_threads_v1(uuid,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$     AND cognition_private.thread_in_force_v1(p_user_id, t.id, NULL, NULL)   -- ISR-01 (0253): topics in force only
$e$,
    'to', $e$     AND cognition_private.thread_in_force_v1(p_user_id, t.id, NULL, NULL)   -- ISR-01 (0253): topics in force only
     AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', t.id)   -- ISR-01 (0263, QAN-BL-INTEL-25): never a barred topic
$e$)));

-- 2-2. The reply gatherer's topic resolver: a barred topic answers to no name (both branches).
SELECT pg_temp.isr01_0263_edit('qandeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$     WHERE x.name IS NOT NULL),
$e$,
    'to', $e$     WHERE x.name IS NOT NULL
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', x.thread_id)),   -- ISR-01 (0263, QAN-BL-INTEL-25)
$e$)));

-- 2-3. The session map (V2, the API's): a barred topic keeps its place, unnamed, naming no other conversation; a barred
-- Reading is withheld as one under review. The barred sets are read once (0259's set-based pattern).
SELECT pg_temp.isr01_0263_edit('public.get_session_historical_projection_v2(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  caller uuid := auth.uid();
$e$,
    'to', $e$  caller uuid := auth.uid();
  -- ISR-01 (0263, QAN-BL-INTEL-25): the person's barred topics and Readings, once (0259's one relation).
  isr_barred_threads uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'THREAD');
  isr_barred_readings uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'READING');
$e$),
  jsonb_build_object('count', 1,
    'from', $e$                   ) ORDER BY e.ordinality), '[]'::jsonb)
            FROM jsonb_array_elements(v.threads) WITH ORDINALITY AS e(value, ordinality)
$e$,
    'to', $e$                   )
                   -- ISR-01 (0263, QAN-BL-INTEL-25): a barred topic keeps its place, unnamed (NONE); it names no other
                   -- conversation as its origin (one established here keeps this conversation, as the mapper requires).
                   || CASE WHEN t.id = ANY (isr_barred_threads)
                           THEN jsonb_build_object('name', jsonb_build_object('text', NULL, 'source', 'NONE'))
                                || CASE WHEN coalesce((e.value ->> 'establishedInSession')::boolean, false) THEN '{}'::jsonb
                                        ELSE jsonb_build_object('origin', 'null'::jsonb) END
                           ELSE '{}'::jsonb END
                   ORDER BY e.ordinality), '[]'::jsonb)
            FROM jsonb_array_elements(v.threads) WITH ORDINALITY AS e(value, ordinality)
$e$),
  jsonb_build_object('count', 1,
    'from', $e$                         WHERE h.id = (e.value ->> 'id')::uuid AND h.user_id = caller), 'REVIEW_PENDING') AS change
$e$,
    'to', $e$                         WHERE h.id = (e.value ->> 'id')::uuid AND h.user_id = caller
                           AND NOT (h.id = ANY (isr_barred_readings))), 'REVIEW_PENDING') AS change   -- ISR-01 (0263): a barred Reading withheld
$e$)));

-- 2-4. A topic's conversations: a barred topic lists none.
SELECT pg_temp.isr01_0263_edit('public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  RETURN QUERY
  WITH bound AS (
$e$,
    'to', $e$  -- ISR-01 (0263, QAN-BL-INTEL-25): a barred topic (a kept topic of an open erasure run included) lists no conversation.
  IF cognition_private.subject_barred_v1(caller, 'THREAD', p_thread_id) THEN RETURN; END IF;
  RETURN QUERY
  WITH bound AS (
$e$)));

DROP FUNCTION pg_temp.isr01_0263_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. DEPLOY GUARD: this migration's edits present; every earlier marked line kept; nothing reachable that should not be
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  -- 1: the topic start set and alternative; 0262's three edits, 0259's probe and 0249's rule kept verbatim.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.readings_resting_on_barred_memories_v1(uuid)'::regprocedure);
  IF strpos(v_src, 'cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = ''THREAD''') = 0
     OR strpos(v_src, 'AND t.thread_id = ANY (v_topics)))') = 0
     OR strpos(v_src, 'IF cardinality(v_topics) = 0 THEN   -- ISR-01 (0263, QAN-BL-INTEL-25)') = 0
     OR strpos(v_src, 'cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = ''MEMORY''') = 0
     OR strpos(v_src, '  IF p_user_id IS NULL OR cardinality(v_held) = 0 THEN RETURN ''{}''::uuid[]; END IF;   -- ISR-01 (0262, §6A): v_held holds v_barred') = 0
     OR strpos(v_src, 'FROM unnest(v_held) x);   -- ISR-01 (0262, §6A)') = 0
     OR strpos(v_src, 'v_closure := v_barred || cognition_private.memory_deletion_closure_v1(p_user_id, v_barred);') = 0
     OR strpos(v_src, 'THEN substr(e, 8)::uuid END') = 0
     OR strpos(v_src, 'AND e = ''memory:'' || m.id::text') = 0
     OR strpos(v_src, 'AND NOT cognition_private.subject_barred_v1(p_user_id, ''THREAD'', b.thread_id))') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0263: the derived Readings lost an edit';
  END IF;
  IF strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.barred_set_v1(uuid)'::regprocedure),
            'cognition_private.readings_resting_on_barred_memories_v1(p_user_id)) r(id) UNION ALL -- ISR-01 0249 DEC-11: derived Readings') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0263: the one relation lost 0249''s marked line';
  END IF;
  -- 2: every reader edit present, every earlier edit of it kept.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_read_call_attention_threads_v1(uuid,uuid,integer)'::regprocedure);
  IF strpos(v_src, 'AND NOT cognition_private.subject_barred_v1(p_user_id, ''THREAD'', t.id)   -- ISR-01 (0263') = 0
     OR strpos(v_src, 'AND cognition_private.thread_in_force_v1(p_user_id, t.id, NULL, NULL)   -- ISR-01 (0253): topics in force only') = 0
     OR strpos(v_src, 'LEFT JOIN cognition_private.current_thread_names_v1() qn ON') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0263: the attention context lost an edit';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'qandeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)'::regprocedure);
  IF strpos(v_src, 'AND NOT cognition_private.subject_barred_v1(p_user_id, ''THREAD'', x.thread_id)),   -- ISR-01 (0263') = 0
     OR strpos(v_src, 'AND cognition_private.thread_in_force_v1(p_user_id, sn.thread_id, NULL, NULL)) x   -- ISR-01 (0253)') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0263: the topic resolver lost an edit';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.get_session_historical_projection_v2(uuid,integer)'::regprocedure);
  IF strpos(v_src, 'CASE WHEN t.id = ANY (isr_barred_threads)') = 0
     OR strpos(v_src, 'AND NOT (h.id = ANY (isr_barred_readings))), ''REVIEW_PENDING'') AS change') = 0
     OR strpos(v_src, '''origin'', CASE WHEN t.established_session_id IS NULL THEN ''null''::jsonb /* ISR-01 (0256) DEC-14 */') = 0
     OR strpos(v_src, 'LEFT JOIN cognition_private.current_thread_names_v1() qn ON qn.thread_id = t.id AND qn.user_id = caller') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0263: the session map lost an edit';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)'::regprocedure);
  IF strpos(v_src, 'IF cognition_private.subject_barred_v1(caller, ''THREAD'', p_thread_id) THEN RETURN; END IF;') = 0
     OR strpos(v_src, 'AND NOT cognition_private.subject_barred_v1(caller, ''SESSION'', l.sid) -- ISR-01 (0256) DEC-14: never a deleted conversation') = 0
     OR strpos(v_src, 'cognition_private.projected_unit_results_v1(NULL, NULL)') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0263: the conversations page lost an edit';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN ('cognition_private.barred_subjects_v1(uuid)'::regprocedure,
                 'cognition_private.barred_set_v1(uuid)'::regprocedure, 'cognition_private.unbarred_knowledge_items_v1(uuid)'::regprocedure)
               AND (p.prosecdef OR p.proconfig IS NOT NULL OR p.provolatile = 'v' OR p.proisstrict)) THEN
    RAISE EXCEPTION 'ISR-01 0263: a bar relation is not inlinable';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0263: an application role executes a cognition_private internal';
  END IF;
  IF has_function_privilege('authenticated', 'qandeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.server_read_call_attention_threads_v1(uuid,uuid,integer)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.get_session_historical_projection_v2(uuid,integer)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0263: a reader''s privileges moved';
  END IF;
END$$;
