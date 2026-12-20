-- =====================================================================================================================
-- 0283 - INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 3, lane F1: STEWARDSHIP'S CONSENT LINEAGE (Product Owner finding
--        F-1, "Correct now").
--
-- THE DEFECT. A STEWARDSHIP act (0281, out of Session) cites a historical unit of the person as its evidence item's
-- source_cu_id. 0238's fence on cognition_private.evidence_items (0236's knowledge_write_fence_v1('CU:source_cu_id', ...))
-- and 0270's fence on cognition_private.evidence_statements treat that unit's turn as the SOURCE of the work: its stamp must
-- be of the CURRENT consent epoch. Every consent command (GRANT, PAUSE, RESUME, WITHDRAW, SUPPRESS; 0235 advance_v1)
-- advances the epoch, so after any command every stewardship act citing earlier knowledge was discarded for ever
-- (DISCARDED_CONSENT_CHANGED / ACT_EVIDENCE_REFUSED).
--
-- THE RULE (scope: ONLY the evidence of an act whose author is STEWARDSHIP, written inside that act; every other writer -
-- the interpretation, consolidation, reconciliation, a PERSON or an OPERATOR act, a direct call of the evidence writers - is
-- fenced exactly as before, by the same triggers, the same functions and the same arguments):
--   1. IN FLIGHT = THE TRIGGERING EPISODE. A STEWARDSHIP act carries the episode whose end began its run (episodeId), an
--      episode of the person (cognition_private.conversation_episodes, 0240); otherwise it is refused before anything is
--      written (REJECTED STEWARDSHIP_ACT_WITHOUT_EPISODE / STEWARDSHIP_EPISODE_NOT_THE_PERSONS) - fail closed. The episode's
--      last turn (a call episode without a turn: its call) is the work's SOURCE under 0236's unchanged evidence_fence_v1:
--      its stamp must be permitted and of the CURRENT epoch (unstamped = the epoch-1 era): a consent command after the
--      episode the run acts for discards the act (DISCARDED_CONSENT_CHANGED); the next episode triggers a fresh run.
--   2. CURRENT AUTHORIZATION: analysis is permitted now (evidence_fence_v1, unchanged).
--   3. HISTORICAL LINEAGE: every unit the act's evidence cites (the item's source_cu_id and each reference) is LINEAGE,
--      never a source: its turn's stamp must have been permitted (unstamped = permitted epoch-1 era; a unit told during a
--      pause or before a grant is excluded); NO WITHDRAW consent event may follow the epoch it was told in (a unit told
--      before a withdrawal stays excluded after a re-grant); the unit, its conversation, the item's conversation, the
--      triggering episode's conversation and the item's subject topic must not be barred (0235 subject_barred_v1); an
--      erased unit does not exist (0238's foreign key refuses it); another person's unit is refused.
--   4. THE SAME LOCK PATH AND ORDER: the act writer's lock_person_v1 (person's advisory lock SHARED, head FOR SHARE), and
--      every fence below asks evidence_fence_v1(..., p_lock => true), which takes the same two locks again. A consent
--      command (exclusive) either commits first - the act then finds the new epoch and is discarded - or waits for the act.
--
-- HOW (mechanics; nothing before 0283 is edited in place):
--   * The act writer (0281, with 0282's edit) marks its own transaction while it writes a STEWARDSHIP act:
--     qandeel.stewardship_act = '<txid>:<person>:<episode>' (set_config, transaction-local; set after the episode check,
--     cleared to '' before APPLIED; any refusal rolls the act's subtransaction back and the mark with it). Two counted edits.
--   * cognition_private.stewardship_lineage_applies_v1(person, responsibility): true exactly when a STEWARDSHIP item is being
--     written under that mark, for that person, in this transaction. The existing triggers keep their names, functions and
--     arguments and gain the complementary WHEN, so they never see such a row; new triggers fence it instead:
--       evidence_items       evidence_items_cognition_fence (unchanged otherwise)  |  evidence_items_stewardship_lineage_fence
--       evidence_statements  evidence_statements_cognition_fence (unchanged)       |  evidence_statements_stewardship_lineage_fence
--       evidence_references  evidence_references_cognition_fence (unchanged, still fires)  +  evidence_references_stewardship_lineage_fence
--                            (ADDITIVE: the withdrawal rule on every cited unit of a stewardship act's item)
--   * cognition_private.historical_lineage_fence_v1(person, episode, units, subjects): rules 1 - 4 above, one answer in 0235's
--     vocabulary (PROCEED | DISCARD_NOT_PERMITTED | DISCARD_CONSENT_CHANGED | DISCARD_SUPPRESSED); a refusal is raised exactly
--     as 0236 / 0268 raise it (PT409 COGNITION_KNOWLEDGE_DISCARDED, DETAIL the outcome), so the evidence writers and the act
--     writer answer it as they already do.
--   THE MARK IS NOT AUTHORITY. It is a transaction marker of the server channel (as 0236's qandeel.post_response_owner);
--   whoever sets it still gets rules 1 - 4: an episode of the person that is in flight NOW, analysis permitted now, and
--   lineage that is still lawfully available. It moves which evidence must be of the current epoch; it never removes one.
--
-- NOT CHANGED: 0236's knowledge_write_fence_v1 and evidence_fence_v1, 0270's evidence_statement_fence_v1, every trigger's
-- function and arguments (the 0236 / 0238 trigger censuses), every other writer, every reader, the epoch, the stamps.
-- REVIVAL (audited, nothing to add here): a stewardship MERGE / SPLIT / MOVE / RETIRE-with-moves / REINSTATE writes ledger
-- revisions through 0242's fence (THREAD: the topic and the related topic, LINEAGE_CU:subject_cu_id,
-- EMERGING_FOCUS:subject_focus_id): a barred topic, unit, focus or conversation refuses the whole act (DISCARD_SUPPRESSED);
-- 0242's resurrection guard refuses an erased subject (COGNITION_ERASED_SUBJECT_CANNOT_RETURN); a SPLIT's identity dossier
-- is fenced per unit by 0236 (LINEAGE_CU:cu_id, SESSION). A MERGE of an unbarred topic that has a suppressed member, and the
-- REINSTATE of such a merge, apply: the member is carried by the projection (the survivor's), never named by a revision or
-- cited by a reference, and its suppression mark keeps barring it - carried, not revived. A REINSTATE of a retired topic that
-- was then suppressed is refused before any write (REVISION_REINSTATEMENT_NOT_IN_FORCE). verify-migration-0283.mjs N12
-- proves each path.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0283_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0283: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count',
        left(v_edit ->> 'from', 60);
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE STEWARDSHIP ACT'S MARK
-- ---------------------------------------------------------------------------------------------------------------------
-- The triggering episode of the STEWARDSHIP act this transaction is writing for the person, or NULL.
CREATE FUNCTION cognition_private.stewardship_act_episode_v1(p_user_id uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_mark text := coalesce(pg_catalog.current_setting('qandeel.stewardship_act', true), '');
BEGIN
  IF v_mark = '' OR p_user_id IS NULL
     OR v_mark !~ '^[0-9]+:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN NULL;
  END IF;
  IF split_part(v_mark, ':', 1) <> pg_catalog.txid_current()::text OR split_part(v_mark, ':', 2) <> p_user_id::text THEN
    RETURN NULL;
  END IF;
  RETURN split_part(v_mark, ':', 3)::uuid;
END$$;

-- Whether an evidence item of this responsibility, for this person, is a STEWARDSHIP act's (never NULL: the two WHEN
-- clauses below are exact complements).
CREATE FUNCTION cognition_private.stewardship_lineage_applies_v1(p_user_id uuid, p_responsibility text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(p_responsibility = 'STEWARDSHIP' AND cognition_private.stewardship_act_episode_v1(p_user_id) IS NOT NULL, false)
$$;

-- Whether a row hanging on an item (a reference, a statement) belongs to the STEWARDSHIP act's own item: a STEWARDSHIP item
-- of the person, recorded in this transaction, written under the act's mark.
CREATE FUNCTION cognition_private.stewardship_lineage_item_v1(p_user_id uuid, p_item_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(cognition_private.stewardship_act_episode_v1(p_user_id) IS NOT NULL
                  AND EXISTS (SELECT 1 FROM cognition_private.evidence_items i
                               WHERE i.id = p_item_id AND i.user_id = p_user_id AND i.responsibility = 'STEWARDSHIP'
                                 AND i.recorded_xact = pg_catalog.txid_current()), false)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE HISTORICAL LINEAGE FENCE
-- ---------------------------------------------------------------------------------------------------------------------
-- p_episode_id: the act's triggering episode (in flight: its last turn, or its call, is the SOURCE);
-- p_units:      every unit the evidence cites (LINEAGE: permitted when told, no withdrawal since, not barred);
-- p_subjects:   further subjects that must not be barred ([{"kind", "id"}]).
-- Under the person's lock (evidence_fence_v1 with p_lock). PROCEED | DISCARD_NOT_PERMITTED | DISCARD_CONSENT_CHANGED |
-- DISCARD_SUPPRESSED.
CREATE FUNCTION cognition_private.historical_lineage_fence_v1(p_user_id uuid, p_episode_id uuid, p_units uuid[], p_subjects jsonb)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_episode cognition_private.conversation_episodes;
  v_source uuid;
  v_lineage uuid[] := '{}'::uuid[];
  v_subjects jsonb := coalesce(p_subjects, '[]'::jsonb);
  v_unit record;
  v_foreign boolean := false;
  v_outcome text;
BEGIN
  IF p_user_id IS NULL THEN RETURN 'DISCARD_NOT_PERMITTED'; END IF;
  SELECT * INTO v_episode FROM cognition_private.conversation_episodes e WHERE e.id = p_episode_id AND e.user_id = p_user_id;
  IF FOUND THEN
    v_source := coalesce(v_episode.last_turn_id, v_episode.call_id);
    v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_episode.session_id);
  END IF;
  FOR v_unit IN SELECT x.id, u.user_id AS owner, u.source_turn_id AS turn, u.session_id AS session
                  FROM unnest(coalesce(p_units, '{}'::uuid[])) AS x(id) LEFT JOIN public.conversation_units u ON u.id = x.id
                 WHERE x.id IS NOT NULL LOOP
    IF v_unit.owner IS NOT NULL THEN
      v_foreign := v_foreign OR v_unit.owner <> p_user_id;
      v_lineage := v_lineage || v_unit.turn;
      v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_unit.session);
    END IF;
    v_subjects := v_subjects || jsonb_build_object('kind', 'UNIT', 'id', v_unit.id);
  END LOOP;
  -- The person's lock first, always (the same path as every fence), then the answer.
  v_outcome := cognition_private.evidence_fence_v1(p_user_id, CASE WHEN v_source IS NULL THEN '{}'::uuid[] ELSE ARRAY[v_source] END,
                                                   v_lineage, v_subjects, true);
  IF v_source IS NULL OR v_foreign THEN RETURN 'DISCARD_NOT_PERMITTED'; END IF;
  IF v_outcome <> 'PROCEED' THEN RETURN v_outcome; END IF;
  -- A unit told before a withdrawal stays excluded, a re-grant notwithstanding (the epoch it was told in: its stamp, or 1).
  IF EXISTS (SELECT 1 FROM unnest(v_lineage) AS t(id) LEFT JOIN cognition_private.evidence_epochs s ON s.evidence_id = t.id
              WHERE EXISTS (SELECT 1 FROM cognition_private.consent_events c
                             WHERE c.user_id = p_user_id AND c.act = 'WITHDRAW' AND c.epoch_after > coalesce(s.epoch, 1))) THEN
    RETURN 'DISCARD_NOT_PERMITTED';
  END IF;
  RETURN 'PROCEED';
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE STEWARDSHIP ACT'S EVIDENCE: three triggers
-- ---------------------------------------------------------------------------------------------------------------------
-- 3a. The item: rests on the episode (in flight); its source unit is lineage; its conversation and subject topic are subjects.
CREATE FUNCTION cognition_private.stewardship_item_fence_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_subjects jsonb := '[]'::jsonb;
  v_outcome text;
BEGIN
  IF NEW.session_id IS NOT NULL THEN v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', NEW.session_id); END IF;
  IF NEW.subject_id IS NOT NULL THEN v_subjects := v_subjects || jsonb_build_object('kind', 'THREAD', 'id', NEW.subject_id); END IF;
  v_outcome := cognition_private.historical_lineage_fence_v1(NEW.user_id, cognition_private.stewardship_act_episode_v1(NEW.user_id),
                                                             ARRAY[NEW.source_cu_id], v_subjects);
  IF v_outcome <> 'PROCEED' THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = v_outcome;
  END IF;
  RETURN NEW;
END$$;

-- 3b. Each reference of the act's item (in addition to 0238's unchanged LINEAGE_CU fence): the same rules for its unit.
CREATE FUNCTION cognition_private.stewardship_reference_fence_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_outcome text;
BEGIN
  v_outcome := cognition_private.historical_lineage_fence_v1(NEW.user_id, cognition_private.stewardship_act_episode_v1(NEW.user_id),
                                                             ARRAY[NEW.cu_id], '[]'::jsonb);
  IF v_outcome <> 'PROCEED' THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = v_outcome;
  END IF;
  RETURN NEW;
END$$;

-- 3c. The act item's statement: 0270's evidence_statement_fence_v1 with the episode in flight and every unit as lineage;
--     everything else as there (the item's responsibility ACTIVE under the lock, a reference required, the count and the
--     instant the database's).
CREATE FUNCTION cognition_private.stewardship_statement_fence_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item cognition_private.evidence_items;
  v_units uuid[] := '{}'::uuid[];
  v_subjects jsonb := '[]'::jsonb;
  v_count integer;
  v_outcome text;
BEGIN
  SELECT * INTO v_item FROM cognition_private.evidence_items i WHERE i.id = NEW.item_id;
  IF NOT FOUND OR v_item.user_id IS DISTINCT FROM NEW.user_id THEN
    PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_ITEM_NOT_THE_PERSONS');
  END IF;
  IF v_item.session_id IS NOT NULL THEN v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_item.session_id); END IF;
  IF v_item.subject_id IS NOT NULL THEN v_subjects := v_subjects || jsonb_build_object('kind', 'THREAD', 'id', v_item.subject_id); END IF;
  SELECT coalesce(array_agg(r.cu_id ORDER BY r.reference_ordinal), '{}'::uuid[]), count(*)::integer INTO v_units, v_count
    FROM cognition_private.evidence_references r WHERE r.item_id = NEW.item_id;
  IF v_item.source_cu_id IS NOT NULL THEN v_units := v_item.source_cu_id || v_units; END IF;
  v_outcome := cognition_private.historical_lineage_fence_v1(NEW.user_id, cognition_private.stewardship_act_episode_v1(NEW.user_id),
                                                             v_units, v_subjects);
  IF v_outcome <> 'PROCEED' THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = v_outcome;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cognition_private.activation_modes m
                  WHERE m.user_id = NEW.user_id AND m.responsibility = v_item.responsibility AND m.mode = 'ACTIVE') THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = 'DISCARD_RESPONSIBILITY_NOT_ACTIVE';
  END IF;
  IF v_count = 0 THEN PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_ITEM_WITHOUT_REFERENCE'); END IF;
  NEW.reference_count := v_count;
  NEW.recorded_at := clock_timestamp();
  RETURN NEW;
END$$;

-- The existing fences keep their names, functions and arguments; each gains the complement of its stewardship twin's WHEN.
DROP TRIGGER evidence_items_cognition_fence ON cognition_private.evidence_items;
CREATE TRIGGER evidence_items_cognition_fence BEFORE INSERT ON cognition_private.evidence_items
    FOR EACH ROW WHEN (NOT cognition_private.stewardship_lineage_applies_v1(NEW.user_id, NEW.responsibility))
    EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:source_cu_id', 'SESSION:session_id');
CREATE TRIGGER evidence_items_stewardship_lineage_fence BEFORE INSERT ON cognition_private.evidence_items
    FOR EACH ROW WHEN (cognition_private.stewardship_lineage_applies_v1(NEW.user_id, NEW.responsibility))
    EXECUTE FUNCTION cognition_private.stewardship_item_fence_v1();

DROP TRIGGER evidence_statements_cognition_fence ON cognition_private.evidence_statements;
CREATE TRIGGER evidence_statements_cognition_fence BEFORE INSERT ON cognition_private.evidence_statements
    FOR EACH ROW WHEN (NOT cognition_private.stewardship_lineage_item_v1(NEW.user_id, NEW.item_id))
    EXECUTE FUNCTION cognition_private.evidence_statement_fence_v1();
CREATE TRIGGER evidence_statements_stewardship_lineage_fence BEFORE INSERT ON cognition_private.evidence_statements
    FOR EACH ROW WHEN (cognition_private.stewardship_lineage_item_v1(NEW.user_id, NEW.item_id))
    EXECUTE FUNCTION cognition_private.stewardship_statement_fence_v1();

CREATE TRIGGER evidence_references_stewardship_lineage_fence BEFORE INSERT ON cognition_private.evidence_references
    FOR EACH ROW WHEN (cognition_private.stewardship_lineage_item_v1(NEW.user_id, NEW.item_id))
    EXECUTE FUNCTION cognition_private.stewardship_reference_fence_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE ACT WRITER (0281, with 0282's edit): a STEWARDSHIP act is an episode's, and marks its transaction while it writes
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0283_edit('public.server_record_understanding_act_v1(uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      -- PO proof B: the episode's act bound, counted under the episode's lock (what the world read counts as actsThisEpisode).$e$,
    'to', $e$      -- ISR-01 (0283, F-1): a STEWARDSHIP act is an episode's - the person's episode whose end began its run (fail closed).
      -- Its evidence is then fenced in flight by that episode and cites earlier units as historical lineage
      -- (cognition_private.historical_lineage_fence_v1), under this transaction's mark, until the act is applied.
      IF v_author = 'STEWARDSHIP' THEN
        IF v_episode IS NULL THEN PERFORM cognition_private.act_refuse_v1('STEWARDSHIP_ACT_WITHOUT_EPISODE'); END IF;
        IF NOT EXISTS (SELECT 1 FROM cognition_private.conversation_episodes ep WHERE ep.id = v_episode AND ep.user_id = p_user_id) THEN
          PERFORM cognition_private.act_refuse_v1('STEWARDSHIP_EPISODE_NOT_THE_PERSONS');
        END IF;
        PERFORM pg_catalog.set_config('qandeel.stewardship_act', pg_catalog.txid_current()::text || ':' || p_user_id::text || ':' || v_episode::text, true);
      END IF;
      -- PO proof B: the episode's act bound, counted under the episode's lock (what the world read counts as actsThisEpisode).$e$),
  jsonb_build_object('count', 1,
    'from', $e$
      v_outcome := 'APPLIED';
    EXCEPTION$e$,
    'to', $e$
      PERFORM pg_catalog.set_config('qandeel.stewardship_act', '', true); -- ISR-01 (0283): the mark ends with the act
      v_outcome := 'APPLIED';
    EXCEPTION$e$)));

DROP FUNCTION pg_temp.isr01_0283_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES (internals: no application role)
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p
             WHERE p.pronamespace = 'cognition_private'::regnamespace
               AND p.proname IN ('stewardship_act_episode_v1', 'stewardship_lineage_applies_v1', 'stewardship_lineage_item_v1',
                                 'historical_lineage_fence_v1', 'stewardship_item_fence_v1', 'stewardship_reference_fence_v1',
                                 'stewardship_statement_fence_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_record_understanding_act_v1(uuid,jsonb)'::regprocedure);
BEGIN
  IF v_src NOT LIKE '%STEWARDSHIP_ACT_WITHOUT_EPISODE%' OR v_src NOT LIKE '%ISR-01 (0283): the mark ends with the act%'
     OR v_src NOT LIKE '%ISR-01 (0282): the quiet note%' OR v_src NOT LIKE '%STEWARDSHIP_EPISODE_ACT_BOUND%' THEN
    RAISE EXCEPTION 'ISR-01 0283: the act writer lacks this migration''s edits or lost an earlier one';
  END IF;
  -- Exactly one fence of each pair fires for any row: the existing three keep function and arguments.
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgtype = 7 AND (
        (t.tgrelid = 'cognition_private.evidence_items'::regclass AND t.tgname = 'evidence_items_cognition_fence'
         AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure
         AND encode(t.tgargs, 'escape') = 'CU:source_cu_id\000SESSION:session_id\000')
     OR (t.tgrelid = 'cognition_private.evidence_items'::regclass AND t.tgname = 'evidence_items_stewardship_lineage_fence'
         AND t.tgfoid = 'cognition_private.stewardship_item_fence_v1()'::regprocedure)
     OR (t.tgrelid = 'cognition_private.evidence_statements'::regclass AND t.tgname = 'evidence_statements_cognition_fence'
         AND t.tgfoid = 'cognition_private.evidence_statement_fence_v1()'::regprocedure)
     OR (t.tgrelid = 'cognition_private.evidence_statements'::regclass AND t.tgname = 'evidence_statements_stewardship_lineage_fence'
         AND t.tgfoid = 'cognition_private.stewardship_statement_fence_v1()'::regprocedure)
     OR (t.tgrelid = 'cognition_private.evidence_references'::regclass AND t.tgname = 'evidence_references_cognition_fence'
         AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure AND t.tgqual IS NULL)
     OR (t.tgrelid = 'cognition_private.evidence_references'::regclass AND t.tgname = 'evidence_references_stewardship_lineage_fence'
         AND t.tgfoid = 'cognition_private.stewardship_reference_fence_v1()'::regprocedure))) <> 6 THEN
    RAISE EXCEPTION 'ISR-01 0283: the fences of the evidence tables are not exactly the declared six';
  END IF;
  -- 0252 / 0271's legacy-writer stop names no responsibility for the evidence tables, so the generic fence's tail after its
  -- evidence_fence_v1 answer is inert there and the stewardship twins need no copy of it.
  IF cognition_private.legacy_writer_responsibility_v1('cognition_private.evidence_items') IS NOT NULL
     OR cognition_private.legacy_writer_responsibility_v1('cognition_private.evidence_statements') IS NOT NULL
     OR cognition_private.legacy_writer_responsibility_v1('cognition_private.evidence_references') IS NOT NULL THEN
    RAISE EXCEPTION 'ISR-01 0283: an evidence table is now a legacy writer''s; the stewardship fences must take its stop';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p, pg_roles r
              WHERE p.pronamespace = 'cognition_private'::regnamespace AND r.rolname IN ('anon', 'authenticated', 'service_role')
                AND p.proname IN ('stewardship_act_episode_v1', 'stewardship_lineage_applies_v1', 'stewardship_lineage_item_v1',
                                  'historical_lineage_fence_v1', 'stewardship_item_fence_v1', 'stewardship_reference_fence_v1',
                                  'stewardship_statement_fence_v1')
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0283: an application role executes a stewardship lineage internal';
  END IF;
END$$;
