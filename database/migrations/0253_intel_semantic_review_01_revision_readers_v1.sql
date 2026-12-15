-- =====================================================================================================================
-- 0253 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.1 (completion): EVERY REQUIRED READER RE-POINTED to the
--        `current` and `as-of` projections of the understanding-revision ledger (0242), the projections completed for every
--        revision kind the readers need, and the A1-H1 proof on the Replay DIGEST. Provisional number (integration may
--        renumber it).
--
-- Authority: the ISR-01 Phase C implementation contract v1 - CA-01 items 3-8 (current = the latest revision in force;
-- as-of = what was in force at that position; a merged or retired Thread is not drawn in the current world; revisions
-- enter the historical name resolver as further sources with their own known-at moment and precedence, the person's alias
-- first; finalised Replays untouched), §6.2 WP1.1 ("every reader of first bindings / first names switched to the current
-- projection"), §9.3 ("Precondition built in stage 1: every present reader and writer that today reads raw first bindings
-- or first names reads the current projection instead"; "Readers never depend on the mode"), §9.4 (no reactivation of
-- deleted or disproven knowledge; A1-R2 / A1-R4), §9.6 / §10.4 A1-H1 ("for every existing Replay, the as-of projection
-- must reproduce the digest already bound") and A1-H2; the approval annex v1 §4 (the read fence: "every read that supplies
-- knowledge ... filters on the consent state and the suppression marks at read time"); the Stage 1 completion decisions
-- (2026-12-15): "The revision ledger, with every required reader re-pointed. Current and as-of projections. Replay
-- historical integrity."
--
-- NOTHING IS WRITTEN HERE AND NOTHING IS ACTIVATED. Stage 1 forms no revision; every person stays LEGACY and every ledger is
-- EMPTY. With an empty ledger every re-pointed reader answers exactly what it answered before (proven byte for byte by
-- verify-migration-0253 against the pre-0253 bodies, re-derived by reversing this file's counted edits).
--
-- THE PROJECTION PRIMITIVES (cognition_private; no application role executes them):
--   revision_readable_v1(revision)          THE READ FENCE THROUGH THE PROJECTIONS (annex §4): a revision counts only while
--                                           none of what it names or rests on is barred at read time - its topic and related
--                                           topic, its focus (and the focus's conversation), its Reading (0236's rule), its
--                                           anchor conversation, its units and their conversations, and every unit its 0238
--                                           evidence item cites (and their conversations). Marks only, in every projection:
--                                           a revision is a correction, and "a retirement or a superseding correction stays
--                                           in force in every mode" (§9.4); the consumers that use knowledge keep their own
--                                           consent gates (0236), and the 30-day consent erasure erases the whole ledger
--                                           (0237 + 0242). 0242's three projections (name, status, attribution) are edited to
--                                           read it (three counted edits).
--   revision_in_view_v1(revision, s, p)     readable AND known at (s, p) (0242's per-Session bounds; s NULL = the world, the
--                                           current projection: every revision at once, CA-01 item 6)
--   name_revision_at_v1                     the newest NAME revision in view
--   thread_in_force_v1                      status ACTIVE in view (no MERGE / RETIREMENT in force; REINSTATEMENT restores)
--   focus_revision_at_v1 / unit_revision_at_v1   the newest REATTRIBUTION in view of a focus / of a unit (a unit is
--                                           re-attributed by its own revision, or - when it was attributed to a topic at
--                                           all - by its focus's; the newest of the two is in force: CA-01 item 3)
--   current_thread_names_v1()               THE CURRENT NAMES RELATION, shaped as 0210's names table (thread_id, user_id,
--                                           name_text): QANDEEL's name for each topic = the newest NAME revision in view,
--                                           else the first name (0210, "the first QANDEEL name remains the first
--                                           revision"); a topic named only by a revision appears too
--   projected_focus_bindings_v1(s, p)       THE ATTRIBUTION RELATIONS, each of the present table's own row type: the
--   projected_unit_results_v1(s, p)         first bindings / unit results with thread_id replaced by the REATTRIBUTION in
--                                           view; s NULL = current, (s, p) = as-of. UNION ALL of the unrevised rows and the
--                                           re-attributed ones, so a reader's predicates (thread, session, unit) still reach
--                                           the indexes. A revision re-points an existing attribution; it never creates a
--                                           binding (a binding has a position and a kind a revision does not carry)
--
-- THE THREE RULES THE READERS FOLLOW (one engine: every reader reads the same primitives):
--   N  NAMES. Every present reader of QANDEEL's first name reads current_thread_names_v1() in place of 0210's table, its
--      own precedence (alias > QANDEEL's name > grounding wording) unchanged. The Replay name resolver gains the revision
--      source (CA-01 item 7, REPLAY-DIST-01 §7.5's "further source"): after the person's alias known at p, before QANDEEL's
--      first name, the newest NAME revision KNOWN AT p. On the wire a revised name is QANDEEL's name ('QANDEEL_NAME': the
--      closed four-value vocabulary of the API and both mobile platforms is unchanged - an additive wire change only); its
--      evidence is the revision's known-at class. The as-of name equality is re-proven over EVERY position, revised ones
--      included (as_of_name_equality_v2).
--   A  ATTRIBUTION. Every reader of focus -> topic bindings or unit results reads the projected relations: the present
--      readers and the legacy writers' readers the current one (§9.3: "the legacy writers ... read the current
--      projection"), the historical projection (Replay, the map's past) the as-of one at its own (Session, position). A
--      projected row keeps its stored identity (binding id, kind, position): it is the stored attribution, re-attributed.
--      Establishment facts (a topic's grounding focus, its establishing unit) are not attributions and are not projected:
--      no revision kind changes an establishment. Consequence, by design and reported: in a Session where a REATTRIBUTION
--      is in force, the legacy lifecycle runtime's closure checks (a binding id derived from its topic; the ESTABLISHMENT
--      bindings equal to the establishment truth) refuse the context, so the legacy writer writes nothing there rather
--      than something inconsistent. Stage 1 forms no revision; the REATTRIBUTION writer (WP3.x) owns that coexistence.
--   S  STATUS. A merged or retired topic "is not drawn in the current world" (CA-01 item 5): the readers that DRAW or
--      OFFER topics as the person's present topics - the world, the reply's topic names and topic resolution, the call's
--      attention topics, the establishment screening dossier - leave out a topic not in force. Readers of history and
--      attribution keep it, and the runtime contexts keep it as already accounted for, so nothing is rebuilt from it (A1-R2)
--      and no talk is re-bound to it on stale information (A1-R4). The historical projection is NOT status-filtered: its
--      live focus, focuses and lifecycle at a position still name the topic (the history it was), so leaving the topic out
--      there would contradict the rest of the same point; the as-of status is read with understanding_status_at_v1 (0242)
--      by the consumer that draws it (WP3.x / Replay).
--      The dossier is not in the record's list of readers; it is the legacy establishment writer's only source of the
--      person's existing topics, so leaving it out would let a legacy writer re-bind talk to a retired topic (§9.4 row 4).
--
-- THE READERS (each by counted CREATE OR REPLACE edits of its LIVE definition; every earlier edit - 0210's names, 0236's read
-- fences, 0233's / 0213's bodies - is kept byte for byte and still found by its own anchor):
--   current (N / A / S as listed)
--     public.get_user_current_personal_world_v1            N, S
--     public.get_session_historical_projection_v2          N (its names are the present names: the newest alias, as before)
--     public.server_read_call_attention_threads_v1         A, N, S
--     public.get_my_reading_context_v5                     N
--     public.get_my_unified_reading_context_v1             N (0251's retrieval consumer: "WP1.1 re-points it with v5's")
--     public.get_my_thread_knowledge_v2                    N
--     qandeel_reply_intent_private.topic_names_v1          N, S
--     qandeel_reply_intent_private.resolve_topic_v1        N, S
--     qandeel_reply_intent_private.topic_positions_v1      A
--     public.get_my_thread_conversations_v1                A
--     public.session_thread_ids_v1                         A
--     public.conversation_thread_cu_relation_v1            A
--     voice_private.call_attention_turn_threads_v1         A
--     public.derive_conversation_effective_live_focus_v1   A (live-focus/)
--     public.derive_conversation_thread_lifecycle_transitions_v1  A (thread-lifecycle/)
--     public.get_conversation_thread_lifecycle_runtime_context_v1 A
--     public.derive_thread_reading_appearances_for_grounding_v1   A (historical-projection/; a trigger)
--     (public.get_conversation_focus_thread_runtime_context_v1, in the record's list, reads no binding and no unit result:
--     only establishment facts - unchanged)
--     public.build_hypothesis_subject_grounding_universe_v1      A (the Reading-grounding writer's universe, built once and
--                                                             stored per execution; not in the record's list: a legacy
--                                                             writer's reader, §9.3)
--     public.get_conversation_thread_identity_dossier_page_v1     S
--   as-of
--     replay_private.resolve_thread_name_at_v1             N (the Replay name resolver; the moment read v4 calls it)
--     public.get_session_historical_projection_v1          A at (Session, TC): the Replay digest's source; not in the
--                                                             record's list - its first bindings are the digest's input
--   Left as they are, and why: conversation_thread_session_lifecycle_state_v1 (the durable Session lifecycle: a history,
--   called by the as-of projection with TC + 1 - re-pointing it to the current view would put later knowledge into a sealed
--   position; a re-attributed focus keeps its recorded lifecycle and gains none, so no conflicting transition is derived);
--   the live-focus transition history (conversation_session_live_focus_before_v1) and every stored appearance row
--   (history: "History is evidence", §9.1 rule 2); establishment facts (no revision kind changes an establishment; a SPLIT's
--   new topic is created by WP3.x); the semantic chain's STORAGE validators (validate_conversation_thread_lifecycle_decision_v1,
--   the batch-state functions, the first-name writer's "first record wins" check, the cut-over readiness assertion): they
--   check what is stored - one binding per focus, one topic per Session, a batch complete - not what is understood; the
--   superseded reading-context and topic-knowledge versions (v1-v4 / v1), which no application path calls; and
--   cognition_private.knowledge_items_v1 (0243, unified retrieval: its TOPIC_NAME_GIST item reads the first name - owned by
--   the retrieval work package, reported for it to read current_thread_names_v1()). The API needs no change: it reads these
--   functions, and the wire is unchanged.
--
-- A1-H1 ON THE REPLAY DIGEST. cognition_private.replay_digest_equality_v1(user) recomputes, for every Replay analytical
-- projection the person has, every point through the RE-POINTED historical projection (the as-of view at the point's own or
-- held position) and the version digest from the recomputed tokens (0209's token law), and compares both with what was bound
-- when the Replay was built. Counts only; nothing of the Replay or the conversation leaves the function.
--
-- AN INDEX (additive): the focus-subject branch of the unit-result projection joins unit results by focus.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE PROJECTION PRIMITIVES
-- ---------------------------------------------------------------------------------------------------------------------
-- The read fence through the projections: true while nothing the revision names or rests on is barred at read time.
CREATE FUNCTION cognition_private.revision_readable_v1(p_revision_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM cognition_private.understanding_revisions r
     WHERE r.id = p_revision_id
       AND (cognition_private.subject_barred_v1(r.user_id, 'THREAD', r.thread_id)
            OR cognition_private.subject_barred_v1(r.user_id, 'THREAD', r.related_thread_id)
            OR cognition_private.subject_barred_v1(r.user_id, 'EMERGING_FOCUS', r.subject_focus_id)
            OR cognition_private.subject_barred_v1(r.user_id, 'SESSION', r.anchor_session_id)
            OR (r.reading_id IS NOT NULL AND cognition_private.reading_barred_v1(r.user_id, r.reading_id))
            OR EXISTS (SELECT 1 FROM public.conversation_emerging_focuses f
                        WHERE f.id = r.subject_focus_id AND cognition_private.subject_barred_v1(r.user_id, 'SESSION', f.session_id))
            OR EXISTS (SELECT 1 FROM public.conversation_units u
                        WHERE u.id IN (r.subject_cu_id, r.source_cu_id)
                          AND (cognition_private.subject_barred_v1(r.user_id, 'UNIT', u.id)
                               OR cognition_private.subject_barred_v1(r.user_id, 'SESSION', u.session_id)))
            OR EXISTS (SELECT 1 FROM cognition_private.evidence_references e JOIN public.conversation_units u ON u.id = e.cu_id
                        WHERE e.item_id = r.evidence_item_id
                          AND (cognition_private.subject_barred_v1(r.user_id, 'UNIT', u.id)
                               OR cognition_private.subject_barred_v1(r.user_id, 'SESSION', u.session_id)))))
$$;

-- In view at (s, p): readable and known there (s NULL: the world - the current projection).
CREATE FUNCTION cognition_private.revision_in_view_v1(p_revision_id uuid, p_session_id uuid, p_sp integer) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.revision_known_at_v1(p_revision_id, p_session_id, p_sp) IS NOT NULL
         AND cognition_private.revision_readable_v1(p_revision_id)
$$;

-- The newest NAME revision of a topic in view at (s, p), or NULL.
CREATE FUNCTION cognition_private.name_revision_at_v1(p_user_id uuid, p_thread_id uuid, p_session_id uuid, p_sp integer) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT r.id FROM cognition_private.understanding_revisions r
   WHERE r.user_id = p_user_id AND r.thread_id = p_thread_id AND r.revision_kind = 'NAME'
     AND cognition_private.revision_in_view_v1(r.id, p_session_id, p_sp)
   ORDER BY r.seq DESC LIMIT 1
$$;

-- The newest REATTRIBUTION of an emerging focus in view at (s, p), or NULL.
CREATE FUNCTION cognition_private.focus_revision_at_v1(p_user_id uuid, p_focus_id uuid, p_session_id uuid, p_sp integer) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT r.id FROM cognition_private.understanding_revisions r
   WHERE r.user_id = p_user_id AND r.subject_focus_id = p_focus_id AND r.revision_kind = 'REATTRIBUTION'
     AND cognition_private.revision_in_view_v1(r.id, p_session_id, p_sp)
   ORDER BY r.seq DESC LIMIT 1
$$;

-- The newest REATTRIBUTION in view at (s, p) that applies to a unit: its own, or its focus's when the unit was attributed
-- to a topic at all (p_attributed); NULL when none.
CREATE FUNCTION cognition_private.unit_revision_at_v1(p_user_id uuid, p_cu_id uuid, p_focus_id uuid, p_attributed boolean,
                                                      p_session_id uuid, p_sp integer) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT r.id FROM cognition_private.understanding_revisions r
   WHERE r.user_id = p_user_id AND r.revision_kind = 'REATTRIBUTION'
     AND (r.subject_cu_id = p_cu_id OR (p_attributed AND r.subject_focus_id = p_focus_id))
     AND cognition_private.revision_in_view_v1(r.id, p_session_id, p_sp)
   ORDER BY r.seq DESC LIMIT 1
$$;

-- THE CURRENT NAMES RELATION (rule N): 0210's names table, each name the newest NAME revision in view (the world), else
-- QANDEEL's first name; a topic named only by a revision appears too. LANGUAGE sql, no SET: inlined into its readers so
-- their predicates reach the indexes; every name is schema-qualified.
CREATE FUNCTION cognition_private.current_thread_names_v1()
RETURNS TABLE (thread_id uuid, user_id uuid, name_text text)
LANGUAGE sql STABLE AS $$
  SELECT t.id, coalesce(n.user_id, t.user_id), coalesce(v.name_text, n.name_text)
    FROM public.conversation_threads t
    LEFT JOIN public.conversation_thread_semantic_names n ON n.thread_id = t.id
    LEFT JOIN LATERAL (SELECT r.name_text FROM cognition_private.understanding_revisions r
                        WHERE r.id = cognition_private.name_revision_at_v1(t.user_id, t.id, NULL, NULL)) v ON true
   WHERE n.thread_id IS NOT NULL OR v.name_text IS NOT NULL
$$;

-- THE ATTRIBUTION RELATIONS (rule A), each of its table's own row type. s NULL = current; (s, p) = as-of.
CREATE FUNCTION cognition_private.projected_focus_bindings_v1(p_session_id uuid, p_sp integer)
RETURNS SETOF public.conversation_thread_focus_bindings
LANGUAGE sql STABLE AS $$
  SELECT b.emerging_focus_id, b.binding_id, b.thread_id, b.user_id, b.session_id, b.bound_cu_id, b.bound_sp,
         b.same_sp_event_sequence, b.binding_kind, b.created_at
    FROM public.conversation_thread_focus_bindings b
   WHERE NOT EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r
                      WHERE r.subject_focus_id = b.emerging_focus_id AND r.user_id = b.user_id AND r.revision_kind = 'REATTRIBUTION'
                        AND cognition_private.revision_in_view_v1(r.id, p_session_id, p_sp))
  UNION ALL
  SELECT b.emerging_focus_id, b.binding_id, r.thread_id, b.user_id, b.session_id, b.bound_cu_id, b.bound_sp,
         b.same_sp_event_sequence, b.binding_kind, b.created_at
    FROM cognition_private.understanding_revisions r
    JOIN public.conversation_thread_focus_bindings b ON b.emerging_focus_id = r.subject_focus_id AND b.user_id = r.user_id
   WHERE r.revision_kind = 'REATTRIBUTION'
     AND r.id = cognition_private.focus_revision_at_v1(r.user_id, r.subject_focus_id, p_session_id, p_sp)
$$;

CREATE FUNCTION cognition_private.projected_unit_results_v1(p_session_id uuid, p_sp integer)
RETURNS SETOF public.conversation_thread_semantic_unit_results
LANGUAGE sql STABLE AS $$
  SELECT u.cu_id, u.commit_batch_id, u.user_id, u.session_id, u.session_position, u.outcome, u.emerging_focus_id, u.thread_id,
         u.candidate_thread_ids, u.thread_layer_event_sequence, u.created_at
    FROM public.conversation_thread_semantic_unit_results u
   WHERE NOT EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r
                      WHERE r.user_id = u.user_id AND r.revision_kind = 'REATTRIBUTION'
                        AND (r.subject_cu_id = u.cu_id OR (u.thread_id IS NOT NULL AND r.subject_focus_id = u.emerging_focus_id))
                        AND cognition_private.revision_in_view_v1(r.id, p_session_id, p_sp))
  UNION ALL
  SELECT u.cu_id, u.commit_batch_id, u.user_id, u.session_id, u.session_position, u.outcome, u.emerging_focus_id, r.thread_id,
         u.candidate_thread_ids, u.thread_layer_event_sequence, u.created_at
    FROM cognition_private.understanding_revisions r
    JOIN public.conversation_thread_semantic_unit_results u ON u.cu_id = r.subject_cu_id AND u.user_id = r.user_id
   WHERE r.revision_kind = 'REATTRIBUTION'
     AND r.id = cognition_private.unit_revision_at_v1(u.user_id, u.cu_id, u.emerging_focus_id, u.thread_id IS NOT NULL, p_session_id, p_sp)
  UNION ALL
  SELECT u.cu_id, u.commit_batch_id, u.user_id, u.session_id, u.session_position, u.outcome, u.emerging_focus_id, r.thread_id,
         u.candidate_thread_ids, u.thread_layer_event_sequence, u.created_at
    FROM cognition_private.understanding_revisions r
    JOIN public.conversation_thread_semantic_unit_results u
      ON u.emerging_focus_id = r.subject_focus_id AND u.user_id = r.user_id AND u.thread_id IS NOT NULL
   WHERE r.revision_kind = 'REATTRIBUTION'
     AND r.id = cognition_private.unit_revision_at_v1(u.user_id, u.cu_id, u.emerging_focus_id, true, p_session_id, p_sp)
$$;
CREATE INDEX isr01_semantic_unit_results_focus_idx ON public.conversation_thread_semantic_unit_results (emerging_focus_id)
    WHERE thread_id IS NOT NULL;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. 0242's PROJECTIONS READ THE FENCE (three counted edits), and the status primitive on them
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0253_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0253: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

SELECT pg_temp.isr01_0253_edit('cognition_private.understanding_name_at_v1(uuid,uuid,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$       AND cognition_private.revision_known_at_v1(r.id, p_session_id, p_sp) IS NOT NULL$e$,
    'to', $e$       AND cognition_private.revision_known_at_v1(r.id, p_session_id, p_sp) IS NOT NULL
       AND cognition_private.revision_readable_v1(r.id)   -- ISR-01 (0253): the read fence through the projection$e$)));

SELECT pg_temp.isr01_0253_edit('cognition_private.understanding_status_at_v1(uuid,uuid,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$         AND cognition_private.revision_known_at_v1(x.id, p_session_id, p_sp) IS NOT NULL$e$,
    'to', $e$         AND cognition_private.revision_known_at_v1(x.id, p_session_id, p_sp) IS NOT NULL
         AND cognition_private.revision_readable_v1(x.id)   -- ISR-01 (0253): the read fence through the projection$e$)));

SELECT pg_temp.isr01_0253_edit('cognition_private.understanding_attribution_at_v1(uuid,text,uuid,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$     AND cognition_private.revision_known_at_v1(r.id, p_session_id, p_sp) IS NOT NULL$e$,
    'to', $e$     AND cognition_private.revision_known_at_v1(r.id, p_session_id, p_sp) IS NOT NULL
     AND cognition_private.revision_readable_v1(r.id)   -- ISR-01 (0253): the read fence through the projection$e$)));

-- A topic in force at (s, p): no MERGE / RETIREMENT in view (a REINSTATEMENT restores it exactly, CA-01 item 5).
CREATE FUNCTION cognition_private.thread_in_force_v1(p_user_id uuid, p_thread_id uuid, p_session_id uuid, p_sp integer) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce((SELECT s.status = 'ACTIVE' FROM cognition_private.understanding_status_at_v1(p_user_id, p_thread_id, p_session_id, p_sp) s), true)
$$;

-- The newest revision of one kind about a topic in view at (s, p), or NULL.
CREATE FUNCTION cognition_private.understanding_latest_at_v1(p_user_id uuid, p_thread_id uuid, p_kind text, p_session_id uuid, p_sp integer)
RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT r.id FROM cognition_private.understanding_revisions r
   WHERE r.user_id = p_user_id AND r.thread_id = p_thread_id AND r.revision_kind = p_kind
     AND cognition_private.revision_in_view_v1(r.id, p_session_id, p_sp)
   ORDER BY r.seq DESC LIMIT 1
$$;

-- The kinds no listed reader consumes yet, projected the same way (CA-01 item 3), content-free: the GIST in force (the 0238
-- evidence item it names; the gist's own text has no store before ARC 2), the topic a SPLIT says this one was established
-- from (the split topic itself is created by WP3.x, CA-01 item 4), the Reading version in force. NULL: no revision - the
-- present sources stand.
CREATE FUNCTION cognition_private.understanding_facets_at_v1(p_user_id uuid, p_thread_id uuid, p_session_id uuid, p_sp integer)
RETURNS TABLE (gist_evidence_item_id uuid, split_from_thread_id uuid, reading_id uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT (SELECT r.evidence_item_id FROM cognition_private.understanding_revisions r
           WHERE r.id = cognition_private.understanding_latest_at_v1(p_user_id, p_thread_id, 'GIST', p_session_id, p_sp)),
         (SELECT r.related_thread_id FROM cognition_private.understanding_revisions r
           WHERE r.id = cognition_private.understanding_latest_at_v1(p_user_id, p_thread_id, 'SPLIT', p_session_id, p_sp)),
         (SELECT r.reading_id FROM cognition_private.understanding_revisions r
           WHERE r.id = cognition_private.understanding_latest_at_v1(p_user_id, p_thread_id, 'READING_VERSION', p_session_id, p_sp))
$$;

-- The RELATION in force between an ordered pair (as the revision recorded it) at (s, p); NULL: no revision - 0210's
-- relations ledger (latest-is-current, §9.2) stands. No reader of relations is in WP1.1's list; this is the source they
-- will read (WP3.x).
CREATE FUNCTION cognition_private.understanding_relation_at_v1(p_user_id uuid, p_thread_id uuid, p_related_thread_id uuid,
                                                               p_session_id uuid, p_sp integer) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT r.relation FROM cognition_private.understanding_revisions r
   WHERE r.user_id = p_user_id AND r.thread_id = p_thread_id AND r.related_thread_id = p_related_thread_id
     AND r.revision_kind = 'RELATION' AND cognition_private.revision_in_view_v1(r.id, p_session_id, p_sp)
   ORDER BY r.seq DESC LIMIT 1
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE REPLAY NAME RESOLVER (as-of, rule N): the revision source after the alias, before QANDEEL's first name
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0253_edit('replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  v_name text;
BEGIN$e$,
    'to', $e$  v_name text;
  v_known text;
BEGIN$e$),
  jsonb_build_object('count', 1,
    'from', $e$  -- INTEL-RECOVERY-01 (0210): 1b. QANDEEL's name (its establishing judgement), once the Thread is established at p.$e$,
    'to', $e$  -- ISR-01 (0253, CA-01 items 6-7): 1a. the newest NAME revision KNOWN at p (its per-Session bound: never hindsight)
  -- and not barred at read time. On the wire it is QANDEEL's name; its evidence is the revision's known-at class.
  SELECT r.name_text, cognition_private.revision_known_at_v1(r.id, p_session_id, p_sp) INTO v_name, v_known
    FROM cognition_private.understanding_revisions r
   WHERE r.id = cognition_private.name_revision_at_v1(p_user_id, p_thread_id, p_session_id, p_sp);
  IF v_name IS NOT NULL THEN
    RETURN QUERY SELECT v_name, 'QANDEEL_NAME'::text, v_known;
    RETURN;
  END IF;
  -- INTEL-RECOVERY-01 (0210): 1b. QANDEEL's name (its establishing judgement), once the Thread is established at p.$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE HISTORICAL PROJECTION (as-of at its own Session and TC; rule A): the Replay digest's source
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0253_edit('public.get_session_historical_projection_v1(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 2,
    'from', $e$EXISTS (SELECT 1 FROM public.conversation_thread_focus_bindings fb$e$,
    'to', $e$EXISTS (SELECT 1 FROM cognition_private.projected_focus_bindings_v1(p_session_id, p_tc) fb /* ISR-01 (0253) as-of */$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE PRESENT READERS (current; rules N, A, S)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0253_edit('public.get_user_current_personal_world_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$LEFT JOIN public.conversation_thread_semantic_names qn ON$e$,
    'to', $e$LEFT JOIN cognition_private.current_thread_names_v1() qn ON$e$),
  jsonb_build_object('count', 1,
    'from', $e$             AND NOT (t.id = ANY (cognition_private.barred_ids_v1(caller, 'THREAD')))$e$,
    'to', $e$             AND NOT (t.id = ANY (cognition_private.barred_ids_v1(caller, 'THREAD')))
             -- ISR-01 (0253, CA-01 item 5): a merged or retired topic is not drawn in the current world.
             AND cognition_private.thread_in_force_v1(caller, t.id, NULL, NULL)$e$)));

SELECT pg_temp.isr01_0253_edit('public.get_session_historical_projection_v2(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$LEFT JOIN public.conversation_thread_semantic_names qn ON$e$,
    'to', $e$LEFT JOIN cognition_private.current_thread_names_v1() qn ON$e$)));

SELECT pg_temp.isr01_0253_edit('public.server_read_call_attention_threads_v1(uuid,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$FROM public.conversation_thread_focus_bindings b$e$,
    'to', $e$FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$),
  jsonb_build_object('count', 1,
    'from', $e$FROM public.conversation_thread_semantic_unit_results r$e$,
    'to', $e$FROM cognition_private.projected_unit_results_v1(NULL, NULL) r$e$),
  jsonb_build_object('count', 1,
    'from', $e$LEFT JOIN public.conversation_thread_semantic_names qn ON$e$,
    'to', $e$LEFT JOIN cognition_private.current_thread_names_v1() qn ON$e$),
  jsonb_build_object('count', 1,
    'from', $e$    JOIN public.conversation_threads t ON t.id = l.id AND t.user_id = p_user_id$e$,
    'to', $e$    JOIN public.conversation_threads t ON t.id = l.id AND t.user_id = p_user_id
     AND cognition_private.thread_in_force_v1(p_user_id, t.id, NULL, NULL)   -- ISR-01 (0253): topics in force only$e$)));

SELECT pg_temp.isr01_0253_edit('public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$LEFT JOIN public.conversation_thread_semantic_names qn ON$e$,
    'to', $e$LEFT JOIN cognition_private.current_thread_names_v1() qn ON$e$)));

SELECT pg_temp.isr01_0253_edit('public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$LEFT JOIN public.conversation_thread_semantic_names qn ON$e$,
    'to', $e$LEFT JOIN cognition_private.current_thread_names_v1() qn ON$e$)));

SELECT pg_temp.isr01_0253_edit('public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$LEFT JOIN public.conversation_thread_semantic_names qn ON$e$,
    'to', $e$LEFT JOIN cognition_private.current_thread_names_v1() qn ON$e$)));

SELECT pg_temp.isr01_0253_edit('qandeel_reply_intent_private.topic_names_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$LEFT JOIN public.conversation_thread_semantic_names sn ON$e$,
    'to', $e$LEFT JOIN cognition_private.current_thread_names_v1() sn ON$e$),
  jsonb_build_object('count', 1,
    'from', $e$   WHERE th.user_id = p_user_id;$e$,
    'to', $e$   WHERE th.user_id = p_user_id
     AND cognition_private.thread_in_force_v1(p_user_id, th.id, NULL, NULL);   -- ISR-01 (0253): topics in force only$e$)));

SELECT pg_temp.isr01_0253_edit('qandeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$FROM public.conversation_thread_semantic_names sn$e$,
    'to', $e$FROM cognition_private.current_thread_names_v1() sn$e$),
  jsonb_build_object('count', 1,
    'from', $e$             WHERE sn.user_id = p_user_id) x$e$,
    'to', $e$             WHERE sn.user_id = p_user_id
               AND cognition_private.thread_in_force_v1(p_user_id, sn.thread_id, NULL, NULL)) x   -- ISR-01 (0253)$e$)));

SELECT pg_temp.isr01_0253_edit('qandeel_reply_intent_private.topic_positions_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$FROM public.conversation_thread_focus_bindings b$e$,
    'to', $e$FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$),
  jsonb_build_object('count', 1,
    'from', $e$FROM public.conversation_thread_semantic_unit_results r$e$,
    'to', $e$FROM cognition_private.projected_unit_results_v1(NULL, NULL) r$e$)));

SELECT pg_temp.isr01_0253_edit('public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$FROM public.conversation_thread_focus_bindings b$e$,
    'to', $e$FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$),
  jsonb_build_object('count', 1,
    'from', $e$FROM public.conversation_thread_semantic_unit_results r$e$,
    'to', $e$FROM cognition_private.projected_unit_results_v1(NULL, NULL) r$e$)));

SELECT pg_temp.isr01_0253_edit('public.session_thread_ids_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$FROM public.conversation_thread_focus_bindings b$e$,
    'to', $e$FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$),
  jsonb_build_object('count', 1,
    'from', $e$FROM public.conversation_thread_semantic_unit_results r$e$,
    'to', $e$FROM cognition_private.projected_unit_results_v1(NULL, NULL) r$e$)));

SELECT pg_temp.isr01_0253_edit('public.conversation_thread_cu_relation_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 2,
    'from', $e$public.conversation_thread_focus_bindings b$e$,
    'to', $e$cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$)));

SELECT pg_temp.isr01_0253_edit('voice_private.call_attention_turn_threads_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$JOIN public.conversation_thread_semantic_unit_results r ON$e$,
    'to', $e$JOIN cognition_private.projected_unit_results_v1(NULL, NULL) r ON$e$),
  jsonb_build_object('count', 1,
    'from', $e$JOIN public.conversation_thread_focus_bindings b ON$e$,
    'to', $e$JOIN cognition_private.projected_focus_bindings_v1(NULL, NULL) b ON$e$)));

SELECT pg_temp.isr01_0253_edit('public.derive_conversation_effective_live_focus_v1(public.conversation_units)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$SELECT * INTO result_row FROM public.conversation_thread_semantic_unit_results r WHERE$e$,
    'to', $e$SELECT * INTO result_row FROM cognition_private.projected_unit_results_v1(NULL, NULL) r WHERE$e$),
  jsonb_build_object('count', 1,
    'from', $e$anchored := EXISTS (SELECT 1 FROM public.conversation_thread_focus_bindings b$e$,
    'to', $e$anchored := EXISTS (SELECT 1 FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$)));

SELECT pg_temp.isr01_0253_edit('public.derive_conversation_thread_lifecycle_transitions_v1(public.conversation_units)', jsonb_build_array(
  jsonb_build_object('count', 2,
    'from', $e$FROM public.conversation_thread_focus_bindings b$e$,
    'to', $e$FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$)));

SELECT pg_temp.isr01_0253_edit('public.get_conversation_thread_lifecycle_runtime_context_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 2,
    'from', $e$FROM public.conversation_thread_focus_bindings b$e$,
    'to', $e$FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$)));

SELECT pg_temp.isr01_0253_edit('public.derive_thread_reading_appearances_for_grounding_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$SELECT b.* FROM public.conversation_thread_focus_bindings b$e$,
    'to', $e$SELECT b.* FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$)));

SELECT pg_temp.isr01_0253_edit('public.build_hypothesis_subject_grounding_universe_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 2,
    'from', $e$FROM public.conversation_thread_focus_bindings b$e$,
    'to', $e$FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b$e$)));

SELECT pg_temp.isr01_0253_edit('public.get_conversation_thread_identity_dossier_page_v1(uuid,bigint,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$     WHERE t.user_id = p_user_id
       AND (p_after_thread_id IS NULL OR$e$,
    'to', $e$     WHERE t.user_id = p_user_id
       AND cognition_private.thread_in_force_v1(p_user_id, t.id, NULL, NULL)   -- ISR-01 (0253): no re-binding to a retired topic
       AND (p_after_thread_id IS NULL OR$e$)));

DROP FUNCTION pg_temp.isr01_0253_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE A1-H1 PROOFS (counts only; operator / verifier, no application role)
-- ---------------------------------------------------------------------------------------------------------------------
-- The as-of name equals the Replay name resolver at EVERY (topic, Session, position) of the person, revised positions
-- included (a revised name is QANDEEL's name on the wire). 0242's v1 (which excludes revised positions) is kept unchanged.
CREATE FUNCTION cognition_private.as_of_name_equality_v2(p_user_id uuid)
RETURNS TABLE (checked bigint, mismatched bigint, revised bigint)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH grid AS (
    SELECT t.id AS tid, c.session_id AS sid, g.p
      FROM public.conversation_threads t
      JOIN public.session_semantic_clocks c ON c.user_id = t.user_id
      CROSS JOIN LATERAL generate_series(1, coalesce(c.current_sp, 0)) g(p)
     WHERE t.user_id = p_user_id),
  cmp AS (
    SELECT n.name_source = 'QANDEEL_NAME_REVISION' AS rev,
           (n.name_text, CASE n.name_source WHEN 'QANDEEL_NAME_REVISION' THEN 'QANDEEL_NAME' ELSE n.name_source END, n.evidence)
             IS NOT DISTINCT FROM (o.name_text, o.name_source, o.evidence) AS same
      FROM grid
      CROSS JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, grid.tid, grid.sid, grid.p) n
      CROSS JOIN LATERAL replay_private.resolve_thread_name_at_v1(p_user_id, grid.tid, grid.sid, grid.p) o)
  SELECT count(*), count(*) FILTER (WHERE NOT cmp.same), count(*) FILTER (WHERE cmp.rev) FROM cmp
$$;

-- A1-H1 on the DIGEST: every Replay analytical projection of the person, every point recomputed through the re-pointed
-- historical projection at its own (OWN) or held (HELD) position, the version digest recomputed from the tokens (0209's
-- law: OWN keeps 0103's token; HELD and ABSENT say so in their own), each compared with what was bound. The owner's
-- identity is set for the projection's own ownership check, in this transaction only, and restored. Counts only.
CREATE FUNCTION cognition_private.replay_digest_equality_v1(p_user_id uuid)
RETURNS TABLE (replays bigint, projections bigint, points bigint, point_mismatches bigint, projection_mismatches bigint, unavailable bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_claims text := pg_catalog.current_setting('request.jwt.claims', true);
  v_absent text := 'sha256:' || encode(sha256(convert_to('QANDEEL_REPLAY_ANALYTICAL_POINT_ABSENT_V1', 'UTF8')), 'hex');
  v_version record;
  v_point record;
  v_projected record;
  v_ref text;
  v_tokens text[];
  v_replays bigint := 0;
  v_projections bigint := 0;
  v_points bigint := 0;
  v_point_bad bigint := 0;
  v_projection_bad bigint := 0;
  v_unavailable bigint := 0;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  PERFORM pg_catalog.set_config('request.jwt.claims', jsonb_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  v_replays := (SELECT count(DISTINCT v.replay_id) FROM public.replay_analytical_projection_versions v
                  JOIN public.replays r ON r.id = v.replay_id AND r.created_by_user_id = p_user_id);
  FOR v_version IN
    SELECT v.id, v.projection_digest, m.personal_session_id
      FROM public.replay_analytical_projection_versions v
      JOIN public.replays r ON r.id = v.replay_id AND r.created_by_user_id = p_user_id
      JOIN public.replay_source_manifest_versions m ON m.id = v.source_manifest_version_id
     WHERE v.source_class = 'MY_WORLD'
     ORDER BY v.created_at, v.id
  LOOP
    v_projections := v_projections + 1;
    v_tokens := ARRAY[]::text[];
    FOR v_point IN
      SELECT p.* FROM public.replay_analytical_projection_points p WHERE p.projection_version_id = v_version.id ORDER BY p.selected_ordinal
    LOOP
      v_points := v_points + 1;
      IF v_point.analysis_state = 'ABSENT' THEN
        v_ref := v_absent;
      ELSE
        BEGIN
          SELECT * INTO v_projected FROM public.get_session_historical_projection_v1(v_version.personal_session_id,
              CASE WHEN v_point.analysis_state = 'HELD' THEN v_point.held_session_position ELSE v_point.represented_session_position END);
          v_ref := public.replay_analytical_projection_point_digest_v1(
            v_projected.tc, v_projected.emerging_focuses, v_projected.live_focus, v_projected.threads,
            v_projected.thread_reading_appearances, v_projected.readings, v_projected.reading_relations,
            v_projected.evidence_participations, v_projected.materials, v_projected.gaps,
            v_projected.questions, v_projected.question_appearances, v_projected.confidences);
        EXCEPTION WHEN OTHERS THEN
          v_ref := NULL;
          v_unavailable := v_unavailable + 1;
        END;
      END IF;
      IF v_ref IS DISTINCT FROM v_point.point_digest THEN v_point_bad := v_point_bad + 1; END IF;
      v_tokens := v_tokens || CASE v_point.analysis_state
        WHEN 'HELD' THEN v_point.selected_ordinal::text || '@' || coalesce(v_point.represented_session_position::text, '-') || '~H'
                         || v_point.held_session_position::text || ':' || coalesce(v_ref, '')
        WHEN 'ABSENT' THEN v_point.selected_ordinal::text || '@' || coalesce(v_point.represented_session_position::text, '-') || '~A:' || v_ref
        ELSE v_point.selected_ordinal::text || '@' || v_point.represented_session_position::text || ':' || coalesce(v_ref, '') END;
    END LOOP;
    IF public.replay_analytical_projection_version_digest_v1(v_tokens) IS DISTINCT FROM v_version.projection_digest THEN
      v_projection_bad := v_projection_bad + 1;
    END IF;
  END LOOP;
  PERFORM pg_catalog.set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  RETURN QUERY SELECT v_replays, v_projections, v_points, v_point_bad, v_projection_bad, v_unavailable;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. PRIVILEGES
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. DEPLOY GUARD: every re-pointed reader carries 0253's edit AND every earlier edit it carried; nothing is reachable
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_marks jsonb := jsonb_build_object(
    'replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)', jsonb_build_array('name_revision_at_v1(', 'INTEL-RECOVERY-01 (0210)', 'conversation_thread_semantic_names'),
    'public.get_session_historical_projection_v1(uuid,integer)', jsonb_build_array('projected_focus_bindings_v1(p_session_id, p_tc)'),
    'public.get_session_historical_projection_v2(uuid,integer)', jsonb_build_array('current_thread_names_v1()', 'INTEL-RECOVERY-01 (0210)'),
    'public.get_user_current_personal_world_v1()', jsonb_build_array('current_thread_names_v1()', 'thread_in_force_v1(caller, t.id, NULL, NULL)', 'ISR-01 (0236)', 'INTEL-RECOVERY-01 (0210)'),
    'public.server_read_call_attention_threads_v1(uuid,uuid,integer)', jsonb_build_array('current_thread_names_v1()', 'projected_focus_bindings_v1(NULL, NULL)', 'projected_unit_results_v1(NULL, NULL)', 'thread_in_force_v1(', 'INTEL-RECOVERY-01 (0210)'),
    'public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)', jsonb_build_array('current_thread_names_v1()', 'ISR-01 (0236)'),
    'public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer)', jsonb_build_array('current_thread_names_v1()', 'knowledge_mode_active_v1('),
    'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', jsonb_build_array('current_thread_names_v1()', 'ISR-01 (0236)'),
    'qandeel_reply_intent_private.topic_names_v1(uuid)', jsonb_build_array('current_thread_names_v1()', 'thread_in_force_v1('),
    'qandeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)', jsonb_build_array('current_thread_names_v1()', 'thread_in_force_v1(', 'topic_names_v1(', 'session_thread_ids_v1('),
    'qandeel_reply_intent_private.topic_positions_v1(uuid,uuid)', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)', 'projected_unit_results_v1(NULL, NULL)'),
    'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)', 'projected_unit_results_v1(NULL, NULL)'),
    'public.session_thread_ids_v1(uuid,uuid)', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)', 'projected_unit_results_v1(NULL, NULL)'),
    'public.conversation_thread_cu_relation_v1(uuid,uuid)', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)', 'INTEL-04 (0194)'),
    'voice_private.call_attention_turn_threads_v1(uuid)', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)', 'projected_unit_results_v1(NULL, NULL)'),
    'public.derive_conversation_effective_live_focus_v1(public.conversation_units)', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)', 'projected_unit_results_v1(NULL, NULL)', 'R1-01'),
    'public.derive_conversation_thread_lifecycle_transitions_v1(public.conversation_units)', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)'),
    'public.get_conversation_thread_lifecycle_runtime_context_v1(uuid,uuid)', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)'),
    'public.derive_thread_reading_appearances_for_grounding_v1()', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)'),
    'public.build_hypothesis_subject_grounding_universe_v1(uuid)', jsonb_build_array('projected_focus_bindings_v1(NULL, NULL)'),
    'public.get_conversation_thread_identity_dossier_page_v1(uuid,bigint,uuid,integer)', jsonb_build_array('thread_in_force_v1('),
    'cognition_private.understanding_name_at_v1(uuid,uuid,uuid,integer)', jsonb_build_array('revision_readable_v1('),
    'cognition_private.understanding_status_at_v1(uuid,uuid,uuid,integer)', jsonb_build_array('revision_readable_v1('),
    'cognition_private.understanding_attribution_at_v1(uuid,text,uuid,uuid,integer)', jsonb_build_array('revision_readable_v1('));
  v_fn text;
  v_mark text;
  v_src text;
BEGIN
  FOR v_fn IN SELECT jsonb_object_keys(v_marks) LOOP
    v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = v_fn::regprocedure);
    FOR v_mark IN SELECT jsonb_array_elements_text(v_marks -> v_fn) LOOP
      IF strpos(v_src, v_mark) = 0 THEN
        RAISE EXCEPTION 'ISR-01 0253: % lost an edit (%)', v_fn, v_mark;
      END IF;
    END LOOP;
  END LOOP;
  -- No re-pointed reader reads a raw first name or a raw first binding any more (the as-of resolver keeps 0210's first
  -- name as its own fallback branch; the relations themselves are the only other readers of the tables here).
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN (
        'public.get_user_current_personal_world_v1()'::regprocedure, 'public.get_session_historical_projection_v2(uuid,integer)'::regprocedure,
        'public.server_read_call_attention_threads_v1(uuid,uuid,integer)'::regprocedure,
        'public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)'::regprocedure,
        'public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer)'::regprocedure,
        'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)'::regprocedure, 'qandeel_reply_intent_private.topic_names_v1(uuid)'::regprocedure,
        'qandeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)'::regprocedure)
      AND p.prosrc LIKE '%public.conversation_thread_semantic_names%')
     OR EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN (
        'public.get_session_historical_projection_v1(uuid,integer)'::regprocedure, 'public.server_read_call_attention_threads_v1(uuid,uuid,integer)'::regprocedure,
        'qandeel_reply_intent_private.topic_positions_v1(uuid,uuid)'::regprocedure,
        'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)'::regprocedure,
        'public.session_thread_ids_v1(uuid,uuid)'::regprocedure, 'public.conversation_thread_cu_relation_v1(uuid,uuid)'::regprocedure,
        'voice_private.call_attention_turn_threads_v1(uuid)'::regprocedure,
        'public.derive_conversation_effective_live_focus_v1(public.conversation_units)'::regprocedure,
        'public.derive_conversation_thread_lifecycle_transitions_v1(public.conversation_units)'::regprocedure,
        'public.get_conversation_thread_lifecycle_runtime_context_v1(uuid,uuid)'::regprocedure,
        'public.derive_thread_reading_appearances_for_grounding_v1()'::regprocedure,
        'public.build_hypothesis_subject_grounding_universe_v1(uuid)'::regprocedure)
      AND (p.prosrc LIKE '%public.conversation_thread_focus_bindings %' OR p.prosrc LIKE '%public.conversation_thread_semantic_unit_results %')) THEN
    RAISE EXCEPTION 'ISR-01 0253: a re-pointed reader still reads a raw first name or first binding';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0253: an application role executes a cognition_private internal';
  END IF;
  -- The relations must stay inlinable (LANGUAGE sql, STABLE, no SET, not SECURITY DEFINER), or every reader scans whole tables.
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN ('cognition_private.current_thread_names_v1()'::regprocedure,
                 'cognition_private.projected_focus_bindings_v1(uuid,integer)'::regprocedure,
                 'cognition_private.projected_unit_results_v1(uuid,integer)'::regprocedure)
               AND (p.prosecdef OR p.proconfig IS NOT NULL OR p.provolatile <> 's'
                    OR p.prolang <> (SELECT l.oid FROM pg_language l WHERE l.lanname = 'sql'))) THEN
    RAISE EXCEPTION 'ISR-01 0253: a projection relation is not inlinable';
  END IF;
END$$;
