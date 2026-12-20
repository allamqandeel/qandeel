-- =====================================================================================================================
-- 0285 - INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 3, lane G: THE STEWARDSHIP WORLD READ WITHHOLDS EVERY BARRED SUBJECT
--
-- THE DEFECT (found by lane F1, confirmed live). 0281's public.server_read_stewardship_world_v1 is what one STEWARDSHIP run
-- may judge; its unit texts are sent to the STEWARDSHIP provider. It barred topics (THREAD, and a topic founded in a barred
-- conversation) and the units of a barred conversation (SESSION), but NOT:
--   * a suppressed UNIT (subject kind UNIT: e.g. the units 0237's erasure step 0 suppresses because an erased topic was
--     formed from them) - its id and committed text were released under whichever live topic it is attributed to now;
--   * the units of a suppressed strand (subject kind EMERGING_FOCUS: the emerging focus a unit's result belongs to, e.g. the
--     strands 0237 suppresses for an erased topic) - their ids and texts likewise;
--   * the evidence items listed for a released unit: an item about a barred subject (its subjectThreadId the id of a barred
--     topic, Reading, Memory or strand), of a barred conversation, or resting on a withheld unit (its source or any reference);
--   * the count personEvidenceItems, which counted such items;
--   * the acts' threadIds / cuIds, which could name a topic founded in a barred conversation or a unit of a barred strand
--     (0253's revision_readable_v1 already removes every revision naming a barred THREAD / UNIT / SESSION / focus);
--   * the topic's gist when its evidence statement rests on a unit of a barred strand (0270's
--     evidence_statement_readable_v1 already refuses a barred UNIT / SESSION / THREAD and a paused-period unit).
-- The same audit found the units' consent lineage unread: a unit told while analysis was not permitted (a pause, before a
-- grant; DEC-08) and a unit told before a withdrawal (a re-grant notwithstanding) were released, while 0283's lineage fence
-- refuses to let a STEWARDSHIP act cite either (PO finding F-1) and 0271's unit read for a judge withholds the first.
-- A write citing such a unit was still refused by the write fences; but the text must never leave.
--
-- THE RULE (one definition, inserted verbatim into both readers that release topic or unit text to STEWARDSHIP):
--   withheld_unit   barred itself (UNIT), by its conversation (SESSION), or by its strand (EMERGING_FOCUS: the
--                   emerging_focus_id of its unit result); or not in STEWARDSHIP's lineage: told while analysis was not
--                   permitted (its turn's stamp, 0236) or at an epoch a WITHDRAW followed (0283's rule; unstamped = the
--                   permitted epoch-1 era);
--   withheld_topic  barred itself (THREAD) or founded in a barred conversation (SESSION) - exactly the topics 0281 already
--                   left out of the world, so the topic list itself is unchanged;
--   withheld_item   an evidence item of the person about a barred subject of any kind or a withheld topic, of a barred
--                   conversation, or whose source unit or any reference's unit is withheld.
--   "Barred" is 0259's one relation, cognition_private.barred_set_v1 (marks, owner-deletion closures, open-run kept topics,
--   derived Readings), read ONCE per call as the reader already did (the `bar` CTE).
--
-- HOW (counted, anchored edits of the live definitions, 0283's technique; every other line byte-identical):
--   public.server_read_stewardship_world_v1 (0281)        7 edits: the three CTEs after `bar`; the units; the gist; the
--                                                         units' evidence; personEvidenceItems; the acts' threadIds and cuIds.
--   cognition_private.stewardship_topic_texts_v1 (0284)   2 edits: the same three CTEs; the same gist rule. TOPIC TEXT FORMAT 1
--                                                         stays "the name and gist exactly as the world read releases them",
--                                                         so the API's digest parity (world gist vs vector digest) holds.
--   public.server_read_stewardship_topic_vectors_v1 (0284) unchanged: it releases only ids, digests and vectors of the
--                                                         helper's topics (withheld topics already absent) and of no unit.
--
-- WHAT WAS AUDITED (every field of the world read; verify-migration-0285.mjs proves the rows marked *):
--   envelope       NULL unless STEWARDSHIP SHADOW / ACTIVE, knowledge usable, the conversation unbarred, the episode the
--                  person's and ended (0281, unchanged).
--   topics         THREAD / founding SESSION bar (0281, unchanged)*; name: the sensitive-inference exclusion (0281,
--                  unchanged); gist: evidence_statement_readable_v1 + withheld_item (0285)*; headRevisionId: the head of the
--                  topic's ledger (an id for the writer's optimistic basis, no subject's id or text; unchanged);
--                  revisedAt / revisingEpisodeOpen / personNamed / personReinstated: readable revisions only (unchanged);
--                  personEvidenceItems: withheld items no longer counted (0285)*; embedding: NULL.
--   units          withheld_unit (0285: UNIT*, EMERGING_FOCUS*, paused*, before a withdrawal*; SESSION 0281*); the window of 40 is taken over the released
--                  units; hearingDoubtful (the unit's own); attribution: revision_in_view_v1 (readable) (unchanged);
--                  evidence: withheld items absent (0285)*.
--   relations      both ends among the released topics; the ledger's relations readable (unchanged)*.
--   acts           readable revisions only (unchanged); threadIds minus withheld topics, cuIds minus withheld units (0285)*.
--   actsThisEpisode  a count of decision records of this episode (no subject).
-- THE WRITE SIDE. 0283's historical_lineage_fence_v1 (the one point its three STEWARDSHIP fences share) added UNIT and
-- SESSION for every cited unit but not the unit's strand: a STEWARDSHIP act citing a unit of a suppressed strand (as its
-- item's source or a reference) was APPLIED. 0285 adds EMERGING_FOCUS (the unit result's emerging_focus_id) there, one
-- counted edit; such an act is DISCARDED_SUPPRESSED with nothing written (F2*). STEWARDSHIP-scoped: no other writer calls it.
-- NOT CHANGED: INTERPRETATION's current-epoch fences (0236 knowledge_write_fence_v1 / evidence_fence_v1, 0270
-- evidence_statement_fence_v1), 0242's revision fence - an act citing a withheld unit is still refused*; every grant*; the
-- topic vector read and writer (0284); any other reader. Nothing is activated; no provider is called.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0285_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0285: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count',
        left(v_edit ->> 'from', 60);
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- The one definition of what STEWARDSHIP's readers withhold, inserted after their `bar` CTE (both carry the same line).
CREATE FUNCTION pg_temp.isr01_0285_withheld() RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('count', 1,
    'from', $e$  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b),$e$,
    'to', $e$  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b),
  -- ISR-01 (0285): what is withheld beyond the topics' own bar. A unit barred itself (UNIT), by its conversation (SESSION)
  -- or by its strand (EMERGING_FOCUS, its unit result's); a topic barred itself (THREAD) or founded in a barred conversation;
  -- an evidence item about a barred subject or a withheld topic, of a barred conversation, or resting on a withheld unit.
  withheld_unit AS MATERIALIZED (
    SELECT w.id FROM bar w WHERE w.kind = 'UNIT'
    UNION SELECT wu.id FROM public.conversation_units wu JOIN bar w ON w.kind = 'SESSION' AND w.id = wu.session_id WHERE wu.user_id = p_user_id
    UNION SELECT wr.cu_id FROM public.conversation_thread_semantic_unit_results wr JOIN bar w ON w.kind = 'EMERGING_FOCUS' AND w.id = wr.emerging_focus_id
           WHERE wr.user_id = p_user_id
    -- told while analysis was not permitted (DEC-08: a pause, before a grant), or before a withdrawal (0283's lineage rule,
    -- PO finding F-1: a re-grant notwithstanding); unstamped = the permitted epoch-1 era.
    UNION SELECT wu.id FROM public.conversation_units wu LEFT JOIN cognition_private.evidence_epochs we ON we.evidence_id = wu.source_turn_id
           WHERE wu.user_id = p_user_id
             AND (NOT coalesce(we.analysis_permitted, true)
                  OR coalesce(we.epoch, 1) < (SELECT max(wc.epoch_after) FROM cognition_private.consent_events wc
                                               WHERE wc.user_id = p_user_id AND wc.act = 'WITHDRAW'))),
  withheld_topic AS MATERIALIZED (
    SELECT w.id FROM bar w WHERE w.kind = 'THREAD'
    UNION SELECT wt.id FROM public.conversation_threads wt JOIN bar w ON w.kind = 'SESSION' AND w.id = wt.established_session_id WHERE wt.user_id = p_user_id),
  withheld_item AS MATERIALIZED (
    SELECT wi.id FROM cognition_private.evidence_items wi
     WHERE wi.user_id = p_user_id
       AND (EXISTS (SELECT 1 FROM bar w WHERE w.id = wi.subject_id OR (w.kind = 'SESSION' AND w.id = wi.session_id))
            OR EXISTS (SELECT 1 FROM withheld_topic w WHERE w.id = wi.subject_id)
            OR EXISTS (SELECT 1 FROM withheld_unit w WHERE w.id = wi.source_cu_id)
            OR EXISTS (SELECT 1 FROM cognition_private.evidence_references wer JOIN withheld_unit w ON w.id = wer.cu_id WHERE wer.item_id = wi.id))),$e$)
$$;

-- The gist (both readers): the readable statement of the GIST in force, unless its item is withheld.
CREATE FUNCTION pg_temp.isr01_0285_gist() RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('count', 1,
    'from', $e$cognition_private.evidence_statement_readable_v1(p_user_id, es.item_id))$e$,
    'to', $e$cognition_private.evidence_statement_readable_v1(p_user_id, es.item_id)
                    AND NOT EXISTS (SELECT 1 FROM withheld_item wi WHERE wi.id = es.item_id) /* ISR-01 (0285): the gist */)$e$)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE WORLD READ (0281)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0285_edit('public.server_read_stewardship_world_v1(uuid,uuid,uuid)', jsonb_build_array(
  pg_temp.isr01_0285_withheld(),
  -- The units: a withheld unit is not released (its id, its text, its evidence); the 40 are the newest released ones.
  jsonb_build_object('count', 1,
    'from', $e$       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = u.session_id))$e$,
    'to', $e$       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = u.session_id)
       AND NOT EXISTS (SELECT 1 FROM withheld_unit w WHERE w.id = u.id) /* ISR-01 (0285): the units */)$e$),
  pg_temp.isr01_0285_gist(),
  -- personEvidenceItems: a withheld item is not counted.
  jsonb_build_object('count', 1,
    'from', $e$                                   AND er.owner IN ('STATED', 'IMPLIED', 'CONFIRMED')),$e$,
    'to', $e$                                   AND er.owner IN ('STATED', 'IMPLIED', 'CONFIRMED')
                                   AND NOT EXISTS (SELECT 1 FROM withheld_item wi WHERE wi.id = i.id) /* ISR-01 (0285): the count */),$e$),
  -- A released unit's evidence: a withheld item is not listed.
  jsonb_build_object('count', 1,
    'from', $e$                                           WHERE er.cu_id = un.cu_id AND er.user_id = p_user_id$e$,
    'to', $e$                                           WHERE er.cu_id = un.cu_id AND er.user_id = p_user_id
                                             AND NOT EXISTS (SELECT 1 FROM withheld_item wi WHERE wi.id = i.id) /* ISR-01 (0285): the evidence */$e$),
  -- The acts: no withheld topic or unit is named.
  jsonb_build_object('count', 1,
    'from', $e$unnest(array_agg(lr.thread_id) || array_agg(lr.related_thread_id)) x WHERE x IS NOT NULL ORDER BY 1)) AS thread_ids,$e$,
    'to', $e$unnest(array_agg(lr.thread_id) || array_agg(lr.related_thread_id)) x WHERE x IS NOT NULL
                                   AND NOT EXISTS (SELECT 1 FROM withheld_topic w WHERE w.id = x) /* ISR-01 (0285): the acts' topics */ ORDER BY 1)) AS thread_ids,$e$),
  jsonb_build_object('count', 1,
    'from', $e$unnest(array_agg(lr.subject_cu_id)) x WHERE x IS NOT NULL ORDER BY 1)) AS cu_ids$e$,
    'to', $e$unnest(array_agg(lr.subject_cu_id)) x WHERE x IS NOT NULL
                                   AND NOT EXISTS (SELECT 1 FROM withheld_unit w WHERE w.id = x) /* ISR-01 (0285): the acts' units */ ORDER BY 1)) AS cu_ids$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. TOPIC TEXT FORMAT 1 (0284): the gist exactly as the world read now releases it
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0285_edit('cognition_private.stewardship_topic_texts_v1(uuid,uuid[])', jsonb_build_array(
  pg_temp.isr01_0285_withheld(),
  pg_temp.isr01_0285_gist()));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE STEWARDSHIP ACT'S LINEAGE FENCE (0283): a unit of a barred strand is barred lineage
-- ---------------------------------------------------------------------------------------------------------------------
-- cognition_private.historical_lineage_fence_v1 is the one point 0283's three STEWARDSHIP fences share (the item's source
-- unit, each reference's unit, the statement's units); nothing else calls it. Every unit it is given already adds UNIT and
-- its conversation (SESSION) as subjects; it now adds the unit's strand too (EMERGING_FOCUS: the emerging_focus_id of its
-- unit result, as withheld_unit reads it), so a STEWARDSHIP act citing such a unit is refused DISCARD_SUPPRESSED by
-- evidence_fence_v1's unchanged subject check (PT409 COGNITION_KNOWLEDGE_DISCARDED; the act writer answers
-- DISCARDED_SUPPRESSED, nothing written). INTERPRETATION's fences (0236 knowledge_write_fence_v1, evidence_fence_v1, 0270's
-- evidence_statement_fence_v1) are not touched.
SELECT pg_temp.isr01_0285_edit('cognition_private.historical_lineage_fence_v1(uuid,uuid,uuid[],jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_unit.session);
    END IF;$e$,
    'to', $e$      v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_unit.session);
      /* ISR-01 (0285): the unit's strand */
      v_subjects := v_subjects || coalesce((SELECT jsonb_agg(jsonb_build_object('kind', 'EMERGING_FOCUS', 'id', wr.emerging_focus_id))
                                              FROM public.conversation_thread_semantic_unit_results wr
                                             WHERE wr.cu_id = v_unit.id AND wr.emerging_focus_id IS NOT NULL), '[]'::jsonb);
    END IF;$e$)));

DROP FUNCTION pg_temp.isr01_0285_edit(regprocedure, jsonb);
DROP FUNCTION pg_temp.isr01_0285_withheld();
DROP FUNCTION pg_temp.isr01_0285_gist();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_world text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_read_stewardship_world_v1(uuid,uuid,uuid)'::regprocedure);
  v_texts text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.stewardship_topic_texts_v1(uuid,uuid[])'::regprocedure);
  v_fence text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.historical_lineage_fence_v1(uuid,uuid,uuid[],jsonb)'::regprocedure);
  v_marker text;
BEGIN
  FOREACH v_marker IN ARRAY ARRAY['ISR-01 (0285): what is withheld beyond the topics'' own bar', 'ISR-01 (0285): the units',
      'ISR-01 (0285): the gist', 'ISR-01 (0285): the count', 'ISR-01 (0285): the evidence', 'ISR-01 (0285): the acts'' topics',
      'ISR-01 (0285): the acts'' units'] LOOP
    IF strpos(v_world, v_marker) = 0 THEN RAISE EXCEPTION 'ISR-01 0285: the world read lacks the edit "%"', v_marker; END IF;
  END LOOP;
  IF strpos(v_texts, 'ISR-01 (0285): what is withheld beyond the topics'' own bar') = 0 OR strpos(v_texts, 'ISR-01 (0285): the gist') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0285: the topic text helper lacks this migration''s edits';
  END IF;
  -- STEWARDSHIP's lineage fence carries the strand; it stays SECURITY DEFINER, VOLATILE and no application role's; the
  -- current-epoch fences of every other writer carry nothing of this migration.
  IF strpos(v_fence, 'ISR-01 (0285): the unit''s strand') = 0 OR strpos(v_fence, '''kind'', ''UNIT'', ''id'', v_unit.id') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0285: the stewardship lineage fence lacks this migration''s edit or lost its own';
  END IF;
  IF (SELECT NOT p.prosecdef OR p.provolatile <> 'v' FROM pg_proc p WHERE p.oid = 'cognition_private.historical_lineage_fence_v1(uuid,uuid,uuid[],jsonb)'::regprocedure)
     OR EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
                AND has_function_privilege(r.rolname, 'cognition_private.historical_lineage_fence_v1(uuid,uuid,uuid[],jsonb)'::regprocedure, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0285: the stewardship lineage fence changed its security, volatility or privileges';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN ('cognition_private.knowledge_write_fence_v1()'::regprocedure,
                 'cognition_private.evidence_fence_v1(uuid,uuid[],uuid[],jsonb,boolean)'::regprocedure,
                 'cognition_private.evidence_statement_fence_v1()'::regprocedure)
                AND strpos(p.prosrc, 'ISR-01 (0285)') > 0) THEN
    RAISE EXCEPTION 'ISR-01 0285: a current-epoch fence of another writer was edited';
  END IF;
  -- 0281's own bars are kept.
  IF strpos(v_world, $s$IF cognition_private.subject_barred_v1(p_user_id, 'SESSION', p_session_id) THEN RETURN NULL; END IF;$s$) = 0
     OR strpos(v_world, $s$AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)$s$) = 0
     OR strpos(v_world, $s$AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = t.established_session_id)$s$) = 0
     OR strpos(v_texts, $s$AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)$s$) = 0 THEN
    RAISE EXCEPTION 'ISR-01 0285: an earlier bar of the stewardship readers was lost';
  END IF;
  -- Shape and privileges unchanged: the world read SECURITY DEFINER, STABLE, service_role only; the helper no role's.
  IF (SELECT NOT p.prosecdef OR p.provolatile <> 's' FROM pg_proc p WHERE p.oid = 'public.server_read_stewardship_world_v1(uuid,uuid,uuid)'::regprocedure)
     OR (SELECT p.prosecdef OR p.provolatile <> 's' FROM pg_proc p WHERE p.oid = 'cognition_private.stewardship_topic_texts_v1(uuid,uuid[])'::regprocedure) THEN
    RAISE EXCEPTION 'ISR-01 0285: a stewardship reader changed its security or volatility';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated')
                AND has_function_privilege(r.rolname, 'public.server_read_stewardship_world_v1(uuid,uuid,uuid)'::regprocedure, 'EXECUTE'))
     OR EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
                AND has_function_privilege(r.rolname, 'cognition_private.stewardship_topic_texts_v1(uuid,uuid[])'::regprocedure, 'EXECUTE'))
     OR (EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname = 'service_role')
         AND NOT has_function_privilege('service_role', 'public.server_read_stewardship_world_v1(uuid,uuid,uuid)'::regprocedure, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0285: the stewardship readers'' privileges changed';
  END IF;
END$$;
